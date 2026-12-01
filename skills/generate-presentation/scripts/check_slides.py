#!/usr/bin/env python3
"""Structure checker for SafeLearn presentation markdown.

Checks the invariants from skills/generate-presentation/presentation.md that are easy to get
wrong while writing and hard to spot by reading: side-by-side blocks that never
close on their slide, quotes that swallow the paragraph behind them, headings at
a level the renderer does not slice on, forbidden characters.

It does not judge didactics - it only guards the structure that decides whether
the deck renders at all.

Usage:   python3 check_slides.py "path/to/Deck.md" [more.md ...]
Exit:    1 if any ERROR was found, 0 otherwise (WARNINGs never fail the run).
"""

import os
import re
import sys

SHIKI = set("""abap actionscript-3 ada angular-html angular-ts apache apex apl
applescript ara asciidoc asm astro awk ballerina bat beancount berry bibtex
bicep bird2 blade bsl c c3 cadence cairo clarity clojure cmake cobol codeowners
codeql coffee common-lisp coq cpp crystal csharp css csv cue cypher d dart dax
desktop diff docker dotenv dream-maker edge elixir elm emacs-lisp erb erlang
fennel fish fluent fortran-fixed-form fortran-free-form fsharp gdresource
gdscript gdshader genie gherkin git-commit git-rebase gleam glimmer-js
glimmer-ts glsl gn gnuplot go graphql groovy hack haml handlebars haskell haxe
hcl hjson hlsl html html-derivative http hurl hxml hy imba ini java javascript
jinja jison json json5 jsonc jsonl jsonnet jssm jsx julia just kdl kotlin kusto
latex lean less liquid llvm log logo lua luau make markdown marko matlab mdc mdx
mermaid mipsasm mojo moonbit move narrat nextflow nextflow-groovy nginx nim nix
nushell objective-c objective-cpp ocaml odin openscad pascal perl php pkl plsql
po polar postcss powerquery powershell prisma prolog proto pug puppet purescript
python qml qmldir qss r racket raku razor reg regexp rel riscv ron rosmsg rst
ruby rust sas sass scala scheme scss sdbl shaderlab shellscript shellsession
smalltalk solidity soy sparql splunk sql ssh-config stata stylus surrealql
svelte swift system-verilog systemd talonscript tasl tcl templ terraform tex
toml ts-tags tsv tsx turtle twig typescript typespec typst v vala vb verilog
vhdl viml vue vue-html vue-vine vyper wasm wenyan wgsl wikitext wit wolfram xml
xsl yaml zenscript zig ansi plantuml""".split())

# Shiki resolves these aliases to the ids above; presentation.md itself asks for
# `bash`, which is an alias of `shellscript`, so aliases have to be accepted.
SHIKI |= set("""bash sh shell zsh console dockerfile text plaintext txt plain
js cjs mjs ts py py3 rb yml md markdown-derivative adoc htm xhtml kt kts cs
c++ h hpp objc objcpp ps ps1 psm1 rs erl f90 jl styl tf uml wl properties
gradle jsp vue-ts""".split())

HEADING = re.compile(r"^(#{1,6})[ \t]+(\S.*?)[ \t]*$")
EMBED = re.compile(r"!\[\[[^\]]+\]\]")
DIRECTIVES = ("##side-by-side-start", "##side-by-side-end", "##separator")


class Report:
    def __init__(self, path):
        self.path = path
        self.items = []

    def add(self, line, level, rule, msg):
        self.items.append((line, level, rule, msg))

    def error(self, line, rule, msg):
        self.add(line, "ERROR", rule, msg)

    def warn(self, line, rule, msg):
        self.add(line, "WARN", rule, msg)

    def errors(self):
        return [i for i in self.items if i[1] == "ERROR"]

    def dump(self):
        for line, level, rule, msg in sorted(self.items, key=lambda i: (i[0], i[1])):
            print("{}:{}: {} {}: {}".format(self.path, line, level, rule, msg))


def next_content_line(lines, start):
    """Index (0-based) of the next non-blank line at or after start, or None."""
    for j in range(start, len(lines)):
        if lines[j].strip():
            return j
    return None


def check_file(path):
    rep = Report(path)
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().split("\n")

    # Skip YAML frontmatter if present - its --- fences are not slide separators.
    body_start = 0
    if lines and lines[0].strip() == "---":
        for j in range(1, len(lines)):
            if lines[j].strip() == "---":
                body_start = j + 1
                break

    in_fence = False
    fence_line = 0
    sbs_open = None          # line number of the open ##side-by-side-start
    sbs_seps = 0
    slide_line = 0           # line number of the heading that opened this slide
    quote_start = None
    quote_len = 0
    slide_is_questions = False
    first_heading_seen = False
    seen_questions = False
    seen_references = False

    def close_slide(at_line):
        nonlocal sbs_open, sbs_seps
        if sbs_open is not None:
            rep.error(sbs_open, "side-by-side-unclosed",
                      "opened here but no ##side-by-side-end before the slide ends "
                      "at line {} - a heading is a page break, so the layout breaks"
                      .format(at_line))
            sbs_open, sbs_seps = None, 0

    def close_quote(at_index):
        nonlocal quote_start, quote_len
        if quote_start is None:
            return
        if quote_len > 7:
            rep.warn(quote_start, "quote-too-long",
                     "quote block is {} lines; keep it at 7 or fewer so the box "
                     "stays readable on a projector".format(quote_len))
        if at_index is not None and at_index < len(lines) and lines[at_index].strip():
            rep.error(at_index + 1, "quote-needs-blank-line",
                      "a quote block must be followed by an empty line, otherwise "
                      "this line is pulled into the quote box")
        quote_start, quote_len = None, 0

    for idx in range(body_start, len(lines)):
        raw = lines[idx]
        line_no = idx + 1
        stripped = raw.strip()

        # --- fenced code -------------------------------------------------
        if stripped.startswith("```"):
            if not in_fence:
                in_fence, fence_line = True, line_no
                lang = stripped[3:].strip().split()[0] if stripped[3:].strip() else ""
                if not lang:
                    rep.warn(line_no, "fence-no-language",
                             "code fence without a language - Shiki cannot highlight it")
                elif lang.lower() not in SHIKI:
                    rep.warn(line_no, "fence-unknown-language",
                              "'{}' is not a Shiki language; the block will render "
                              "unhighlighted".format(lang))
            else:
                in_fence = False
            continue
        if in_fence:
            continue

        # --- characters that must not appear ------------------------------
        if "\u2014" in raw:
            rep.error(line_no, "em-dash", "em dash found - use a plain '-' instead")
        if raw.rstrip("\n").endswith(" \\") or stripped == "\\":
            rep.error(line_no, "backslash-newline",
                      "trailing backslash used as a line break - start a new line instead")
        if stripped == "---":
            rep.error(line_no, "horizontal-rule",
                      "horizontal rules are not slide separators here and render as "
                      "a stray line - use a heading to break the slide")

        # --- quote runs ---------------------------------------------------
        if stripped.startswith(">"):
            if quote_start is None:
                quote_start, quote_len = line_no, 0
            quote_len += 1
        else:
            close_quote(idx)

        # --- headings -------------------------------------------------------
        m = HEADING.match(raw)
        if m:
            level, text = len(m.group(1)), m.group(2)
            if level <= 3:
                close_slide(line_no)
                slide_line = line_no
            if level >= 5:
                rep.error(line_no, "heading-too-deep",
                          "'{}' headings are not styled; inside a slide only '####' "
                          "is allowed".format(m.group(1)))
            if level == 1:
                if first_heading_seen:
                    rep.error(line_no, "second-title-slide",
                              "a deck has exactly one '#' title slide")
                else:
                    stem = os.path.splitext(os.path.basename(path))[0]
                    if text.strip().lower() != stem.lower():
                        rep.warn(line_no, "title-filename-mismatch",
                                 "title '{}' differs from the filename '{}' - they are "
                                 "meant to match".format(text.strip(), stem))
                    nxt = next_content_line(lines, idx + 1)
                    if nxt is None or lines[nxt].strip() != "##fragment":
                        rep.warn(line_no, "title-needs-fragment",
                                 "put a '##fragment' between the title and the teaser "
                                 "so the teaser lands as its own beat")
            first_heading_seen = first_heading_seen or level == 1
            low = text.lower()
            slide_is_questions = "question" in low or "fragen" in low
            if slide_is_questions:
                seen_questions = True
            if "reference" in low or "quellen" in low or "links" in low:
                seen_references = True
            continue

        # --- side-by-side ----------------------------------------------------
        hit = next((d for d in DIRECTIVES if d in raw), None)
        if hit and stripped != hit:
            rep.error(line_no, "directive-not-alone",
                      "'{}' must sit alone on its own line".format(hit))
        if stripped == "##side-by-side-start":
            if sbs_open is not None:
                rep.error(line_no, "side-by-side-nested",
                          "already inside the block opened at line {} - nesting is not "
                          "supported".format(sbs_open))
            else:
                sbs_open, sbs_seps = line_no, 0
        elif stripped == "##separator":
            if sbs_open is None:
                rep.error(line_no, "separator-outside",
                          "'##separator' only means anything between "
                          "##side-by-side-start and ##side-by-side-end")
            else:
                sbs_seps += 1
                nxt = next_content_line(lines, idx + 1)
                if nxt is None or lines[nxt].strip() != "##fragment":
                    rep.warn(line_no, "separator-needs-fragment",
                             "follow a '##separator' with '##fragment' so the next "
                             "column is revealed as its own step")
        elif stripped == "##side-by-side-end":
            if sbs_open is None:
                rep.error(line_no, "side-by-side-unopened",
                          "'##side-by-side-end' without a matching "
                          "##side-by-side-start on this slide")
            else:
                if sbs_seps == 0:
                    rep.error(sbs_open, "side-by-side-no-separator",
                              "block has no '##separator', so it has a single column "
                              "and the layout is broken")
                sbs_open, sbs_seps = None, 0

        # --- explanation after visuals -----------------------------------
        if EMBED.search(raw) and not slide_is_questions:
            nxt = next_content_line(lines, idx + 1)
            follow = lines[nxt].strip() if nxt is not None else ""
            if follow != "##fragment" and follow not in DIRECTIVES:
                rep.warn(line_no, "image-needs-explanation",
                         "follow an image with a blank line, '##fragment' and a bullet "
                         "that says what to look at - otherwise it is decoration")

    close_quote(None)
    close_slide(len(lines))
    if in_fence:
        rep.error(fence_line, "fence-unclosed", "code fence is never closed")
    if not seen_questions:
        rep.warn(0, "no-questions-slide",
                 "no 'Questions ?' slide found - the standard flow ends with "
                 "Questions, then References")
    if not seen_references:
        rep.warn(0, "no-references-slide",
                 "no 'References' slide found - list the sources you used plus a few "
                 "for the pupils to read on")
    return rep


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    failed = False
    for path in argv[1:]:
        rep = check_file(path)
        rep.dump()
        n_err = len(rep.errors())
        n_warn = len(rep.items) - n_err
        print("{}: {} error(s), {} warning(s)".format(path, n_err, n_warn))
        failed = failed or n_err > 0
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
