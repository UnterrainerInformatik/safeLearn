#!/usr/bin/env python3
"""Checker for a SafeLearn exercise: the deck plus the code that goes with it.

An exercise fails in ways a lecture cannot. The pupils type along, so the deck
has to have places where the teacher waits; they leave with a repository, so a
starter and a reference end state have to exist; and the code shown on a slide
has to be the code that ends up in final-code, or their result will not match
the reference.

Slide structure is checked by reusing the generate-presentation checker, so the
markup rules live in exactly one place.

The deck may have any name and lie in any folder. The code is looked for in --code and
--final-code, in a folder named like the deck beside it, or beside the deck itself; a deck
that links its repository needs no local copy.

Usage:   python3 check_exercise.py "path/to/deck.md" [--code DIR] [--final-code DIR]
Exit:    1 if the deck has structural ERRORs, 0 otherwise. Everything this script
         adds on its own is advisory - it cannot know your lesson.
"""

import argparse
import importlib.util
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SLIDE_CHECKER = os.path.normpath(
    os.path.join(HERE, "..", "..", "generate-presentation", "scripts", "check_slides.py"))

# Blocks in these languages are commands to run or output to read, not source the
# pupils type into a file, so they are not expected to appear in final-code.
NON_SOURCE = {"bash", "sh", "shell", "zsh", "console", "shellscript", "shellsession",
              "text", "plaintext", "txt", "plain", "http", "log", "diff", "csv",
              "mermaid", "plantuml", "ansi"}

SKIP_DIRS = {".git", "node_modules", "target", "build", "dist", ".gradle", ".idea",
             "__pycache__", ".venv", "venv", "bin", "obj"}

FENCE = re.compile(r"^```(\S*)")
REPO_URL = re.compile(r"(?:git clone\s+|https?://)(?:www\.)?(github\.com|gitlab\.com)[/:]\S+")
PLACEHOLDER = re.compile(r"[<{]|PLACEHOLDER|YOUR[-_]|TODO|example\.com|xxx", re.I)
CHECKPOINT = "⏰"  # the alarm-clock icon this skill uses to mark a sync point


def norm(text):
    return " ".join(text.split())


def read_text(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except (UnicodeDecodeError, OSError):
        return None


def corpus(root):
    """All readable text under root, normalized line by line, as one set."""
    seen = set()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            body = read_text(os.path.join(dirpath, name))
            if body:
                seen.update(norm(l) for l in body.split("\n") if l.strip())
    return seen


def fences(lines):
    """Yield (line_no, lang, [body lines]) for every fenced block."""
    open_at, lang, body = None, "", []
    for idx, raw in enumerate(lines, 1):
        m = FENCE.match(raw.strip())
        if not m:
            if open_at:
                body.append(raw)
            continue
        if open_at is None:
            open_at, lang, body = idx, m.group(1).lower(), []
        else:
            yield open_at, lang, body
            open_at = None
    if open_at:
        yield open_at, lang, body


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("deck")
    ap.add_argument("--code", default=None, help="starter code directory")
    ap.add_argument("--final-code", default=None, help="reference end-state directory")
    args = ap.parse_args(argv[1:])

    deck = args.deck
    if not os.path.isfile(deck):
        print("no such deck: {}".format(deck))
        return 2
    lines = read_text(deck).split("\n")
    stem = os.path.splitext(os.path.basename(deck))[0]
    home = os.path.dirname(os.path.abspath(deck))
    findings = []

    def warn(line, rule, msg):
        findings.append((line, rule, msg))

    # --- slide structure, delegated ---------------------------------------
    errors = 0
    if os.path.isfile(SLIDE_CHECKER):
        sys.dont_write_bytecode = True
        spec = importlib.util.spec_from_file_location("check_slides", SLIDE_CHECKER)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        rep = mod.check_file(deck)
        rep.dump()
        errors = len(rep.errors())
    else:
        print("{}:0: WARN slide-checker-missing: expected the generate-presentation "
              "checker at {} - slide structure was NOT verified".format(deck, SLIDE_CHECKER))

    # --- the three deliverables -------------------------------------------
    def find_dir(explicit, *candidates):
        if explicit:
            return explicit if os.path.isdir(explicit) else None
        for c in candidates:
            if os.path.isdir(c):
                return c
        return None

    asset_home = os.path.join(home, stem)
    code = find_dir(args.code, os.path.join(asset_home, "code"), os.path.join(home, "code"))
    final = find_dir(args.final_code, os.path.join(asset_home, "final-code"),
                     os.path.join(home, "final-code"))

    links = [m.group(0) for raw in lines for m in REPO_URL.finditer(raw)
             if not PLACEHOLDER.search(m.group(0))]
    if not code and not links:
        warn(0, "no-starter-code",
             "no 'code/' directory next to the deck - fine if the deck walks the class "
             "through creating the project from scratch, otherwise the pupils have "
             "nothing to clone")
    if not final and not any("final" in link for link in links):
        warn(0, "no-final-code",
             "no 'final-code/' directory - the pupils need a reference end state to "
             "check their own version against")

    # --- a repository link nobody remembered to replace --------------------
    in_fence = False
    for idx, raw in enumerate(lines, 1):
        if FENCE.match(raw.strip()):
            in_fence = not in_fence
            continue
        clone_context = in_fence or "git clone" in raw.lower()
        m = REPO_URL.search(raw)
        if m and clone_context and not PLACEHOLDER.search(raw):
            warn(idx, "concrete-repo-url",
                 "'{}' is handed to the class as something to clone - unless it was "
                 "verified, leave an obvious placeholder the teacher replaces"
                 .format(m.group(0)))

    # --- pacing: does the teacher ever wait? -------------------------------
    blocks = list(fences(lines))
    typed = [b for b in blocks if b[1] not in NON_SOURCE]
    stops = sum(1 for raw in lines if CHECKPOINT in raw)
    if len(typed) >= 4 and stops == 0:
        warn(0, "no-checkpoints",
             "{} code blocks to type and not a single '{}' checkpoint - the class will "
             "spread out and nobody notices".format(len(typed), CHECKPOINT))
    elif typed and stops and len(typed) / stops > 4:
        warn(0, "few-checkpoints",
             "{} code blocks against {} checkpoint(s) - that is a long stretch of typing "
             "without a moment to catch up".format(len(typed), stops))

    # --- does the slide code survive into final-code? ----------------------
    if final:
        known = corpus(final)
        for line_no, lang, body in typed:
            cand = [norm(l) for l in body
                    if len(l.strip()) >= 12 and "..." not in l and "…" not in l]
            if cand and not any(c in known for c in cand):
                warn(line_no, "code-not-in-final",
                     "no line of this {} block appears anywhere under final-code/ - either "
                     "the reference end state is behind the deck, or this snippet is "
                     "illustrative only".format(lang or "code"))

    for line_no, rule, msg in sorted(findings):
        print("{}:{}: WARN {}: {}".format(deck, line_no, rule, msg))
    print("{}: {} deck error(s), {} exercise warning(s)".format(deck, errors, len(findings)))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
