#!/usr/bin/env python3
"""Checker for a WMC test paper (Angabe).

Two things about a test are unforgiving. The points have to add up to 100,
because the Notenspiegel is defined against 100 and a paper that sums to 95
silently shifts every grade in the class. And the '@@@' visibility blocks decide
who sees what - an unclosed '@@@ #variant-private' block hides the rest of the
paper, a retired '@@@ #exam' block hides its content from everyone, the teacher
included.

The paper is the handout of a safeLearn offline test (docs-exam-module.md,
"Offline Tests"). Its blocks are read as safeLearn reads them
(docs-permissions.md): whole-line markers, nesting like brackets, nothing inside
a code fence, the first-line directive scopes the file and is no block. The
Franklyn PIN and the Classroom link are handout variables (%%var FRANKLYN_PIN%%,
%%var SUBMISSION_LINK%%) the teacher fills on the test's page; CLASS and DATE are
filled by the module.

The file may have any name and lie in any folder: class and date have to stand in the
heading, as %%var CLASS%% / %%var DATE%% or in plain text. Only a name that itself says
'Test - <KLASSE> - <yyyy-mm-dd> - <content>' is compared with the heading.

Usage:   python3 check_test.py "path/to/paper.md"
Exit:    1 on ERROR, 0 otherwise.
"""

import os
import re
import sys

TOTAL = 100
TASK = re.compile(r"^#{3,6}\s*\((\d+)\s*Punkte?\)\s*(.*)$")
HEADING = re.compile(r"^#{1,6}\s+(\S.*?)\s*$")
FILENAME = re.compile(r"^Test(?: \d+[a-z]?)? - (\w+) - (\d{4}-\d{2}-\d{2}) - (.+)$")
CLASS_IN_HEADING = re.compile(r"%%\s*var\s+CLASS\s*%%|\b\d[A-Z]{3,5}\b")
DATE_IN_HEADING = re.compile(r"%%\s*var\s+DATE\s*%%|\b\d{4}-\d{2}-\d{2}\b|\b\d{2}\.\d{2}\.\d{4}\b")
CLASSROOM = re.compile(r"classroom\.github\.com/a/(\S+)")
PIN = re.compile(r"PIN:?\s*`?(\d{3,6})`?")
PLACEHOLDER = re.compile(r"[<{]|%%\s*var|PLACEHOLDER|TODO|xxx|yyyy|nnn", re.I)
VAR = re.compile(r"%%\s*var\s+([A-Z][A-Z0-9_]*)\s*%%")
FENCE = re.compile(r"^\s*(```|~~~)")
VIEW_MARKERS = {"#variant-private", "#variant-public", "#optional"}
RETIRED = {"#exam": "#variant-private", "#practice": "#variant-public", "#answer": "#optional"}
MODULE_VARS = {"CLASS", "DATE"}

# Boilerplate every paper carries - (regex, what it is, why it matters)
REQUIRED = [
    (re.compile(r"^##\s+Name:", re.M), "'## Name:' line",
     "the pupils write their name on the printed paper"),
    (re.compile(r"franklyn", re.I), "Franklyn link",
     "the recording has to be started before the test"),
    (re.compile(r"classroom\.github\.com|%%\s*var\s+SUBMISSION_LINK", re.I), "GitHub Classroom link",
     "without it there is nowhere to hand in"),
    (re.compile(r"\bpush", re.I), "push reminder",
     "unpushed work is ungradeable"),
    (re.compile(r"(3\s*Stunden|3\s*h\b|Test-Dauer)", re.I), "duration",
     "the pupils have to be able to budget the three hours"),
    (re.compile(r"(KI|AI).{0,30}(nicht|NICHT|verboten)", re.I), "AI rule",
     "AI is forbidden and that is checked live - it has to be stated"),
    (re.compile(r"Englisch", re.I), "English-code rule",
     "code and comments are English even though the paper is German"),
    (re.compile(r"^#{1,6}\s*Abschlie", re.M), "closing section",
     "push reminder plus how to signal being finished"),
]


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    path = argv[1]
    if not os.path.isfile(path):
        print("no such file: {}".format(path))
        return 2
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    lines = text.split("\n")
    stem = os.path.splitext(os.path.basename(path))[0]
    stem = re.sub(r" \([A-Z]{2,6}\)$", "", stem)  # the kind, as in '... (MTST).md'
    findings = []

    def add(line, level, rule, msg):
        findings.append((line, level, rule, msg))

    # --- points ---------------------------------------------------------
    tasks = []
    for idx, raw in enumerate(lines, 1):
        m = TASK.match(raw)
        if m:
            tasks.append((idx, int(m.group(1)), m.group(2).strip()))
    if not tasks:
        add(0, "ERROR", "no-tasks",
            "no '#### (N Punkte) ...' task headings found - every task carries its "
            "points in the heading so the pupils can budget their time")
    else:
        total = sum(t[1] for t in tasks)
        print("Punkteverteilung:")
        for line_no, pts, title in tasks:
            print("  {:>4} P  line {:<5} {}".format(pts, line_no, title or "(ohne Titel)"))
        print("  {:>4} P  gesamt".format(total))
        if total != TOTAL:
            add(0, "ERROR", "points-not-100",
                "the tasks sum to {} instead of {} - the Notenspiegel is defined "
                "against {}, so every grade would shift".format(total, TOTAL, TOTAL))

    # --- @@@ visibility blocks -------------------------------------------
    first = 0
    if lines and lines[0].strip() == "---":
        first = next((i + 1 for i in range(1, len(lines)) if lines[i].strip() == "---"), 0)
    head = lines[first].strip() if first < len(lines) else ""
    if not head.startswith("@@@") or head == "@@@":
        add(first + 1, "WARN", "no-file-scope",
            "the first line should be '@@@ teacher' - the paper is a handout, the "
            "class must not read it under its own directive")
    elif head != "@@@ teacher":
        add(first + 1, "WARN", "file-scope",
            "'{}' - an offline test's handout needs only '@@@ teacher'; the module "
            "shows it to the present participants during the sitting, a class role "
            "or time window would let the class read it on its own".format(head))
    stack, fence, markers_seen = [], None, set()
    for idx, raw in enumerate(lines, 1):
        s = raw.strip()
        m = FENCE.match(raw)
        if fence:
            if m and m.group(1) == fence:
                fence = None
            continue
        if m:
            fence = m.group(1)
            continue
        if idx == first + 1 or not s.startswith("@@@"):
            continue
        if s == "@@@":
            if stack:
                stack.pop()
            else:
                add(idx, "WARN", "stray-close",
                    "'@@@' closes a block that was never opened - safeLearn ignores it, "
                    "but it usually means an opener is missing")
            continue
        stack.append((idx, s))
        marks = [re.sub(r"\[[^\]]*\]\s*$", "", e.strip()).strip()
                 for e in s[3:].split(",") if e.strip().startswith("#")]
        markers_seen.update(marks)
        for mk in marks:
            if mk in RETIRED:
                add(idx, "ERROR", "retired-marker",
                    "'{}' was retired on 2026-11-22 - write '{}'; safeLearn hides the "
                    "block from everyone".format(mk, RETIRED[mk]))
            elif mk not in VIEW_MARKERS:
                add(idx, "ERROR", "unknown-marker",
                    "unknown view marker '{}' (several markers are separated by commas) - "
                    "safeLearn hides the block from everyone".format(mk))
        if "#variant-private" in marks and "#variant-public" in marks:
            add(idx, "ERROR", "contradictory-markers",
                "'#variant-private' and '#variant-public' together are shown to nobody")
        if "#optional" in marks and "#variant-private" not in marks:
            add(idx, "WARN", "optional-block",
                "'#optional' can be switched on by every pupil - a solution belongs in "
                "'#variant-private'")
    for line_no, opener in stack:
        add(line_no, "ERROR", "unclosed-block",
            "'{}' is never closed with '@@@' - safeLearn hides everything after it "
            "from everyone the block does not address".format(opener))
    if not re.search(r"^\s*@@@\s*(teacher\s*$|#variant-private)", "\n".join(lines[first + 1:]), re.M):
        add(0, "WARN", "no-solution-scope",
            "no '@@@ teacher' or '@@@ #variant-private' block - the solution or its "
            "repository link has to live somewhere the pupils cannot see")

    # --- handout variables -----------------------------------------------
    names = list(dict.fromkeys(VAR.findall(text)))
    to_fill = [n for n in names if n not in MODULE_VARS]
    if names:
        print("Handout-Variablen: {}".format(", ".join(names)))
        if to_fill:
            print("  auf der Testseite in safeLearn auszufüllen: {}".format(", ".join(to_fill)))
    for idx, raw in enumerate(lines, 1):
        for m in re.finditer(r"`[^`]*%%\s*var[^`]*`", raw):
            add(idx, "ERROR", "var-in-code",
                "'{}' - a variable inside inline code is not filled, the pupils would "
                "see nothing; drop the backticks".format(m.group(0)))

    # --- name, heading, date ---------------------------------------------
    fm = FILENAME.match(stem)
    title = next((HEADING.match(l).group(1) for l in lines if HEADING.match(l)), None)
    for pattern, what in ((CLASS_IN_HEADING, "class"), (DATE_IN_HEADING, "date")):
        if not title or not pattern.search(title):
            add(0, "WARN", "heading-without-" + what,
                "the heading '{}' names no {} - write %%var {}%%, the module fills it"
                .format(title or "", what, what.upper()))
    if title and fm:
        y, mo, d = fm.group(2).split("-")
        title = title.replace("%%var CLASS%%", fm.group(1)).replace("%%var DATE%%", fm.group(2))
        title = title.replace("{}.{}.{}".format(d, mo, y), fm.group(2))
    if title and fm and title != stem:
        add(0, "WARN", "title-filename-mismatch",
            "heading '{}' differs from the filename '{}'".format(title, stem))

    # --- boilerplate -------------------------------------------------------
    for pattern, what, why in REQUIRED:
        if not pattern.search(text):
            add(0, "WARN", "missing-boilerplate",
                "no {} found - {}".format(what, why))

    # --- values only the teacher knows -------------------------------------
    for idx, raw in enumerate(lines, 1):
        for pattern, what in ((CLASSROOM, "Classroom link"), (PIN, "Franklyn PIN")):
            m = pattern.search(raw)
            if m and not PLACEHOLDER.search(raw):
                add(idx, "WARN", "unverifiable-value",
                    "'{}' is a concrete {} - it is created per test by the teacher, so "
                    "confirm it or leave a placeholder".format(m.group(1), what))

    # --- house rule ---------------------------------------------------------
    for idx, raw in enumerate(lines, 1):
        if "\u2014" in raw:
            add(idx, "ERROR", "em-dash", "em dash found - use a plain '-' instead")

    errors = sum(1 for f in findings if f[1] == "ERROR")
    for line_no, level, rule, msg in sorted(findings, key=lambda f: (f[0], f[1])):
        print("{}:{}: {} {}: {}".format(path, line_no, level, rule, msg))
    print("{}: {} error(s), {} warning(s)".format(path, errors, len(findings) - errors))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
