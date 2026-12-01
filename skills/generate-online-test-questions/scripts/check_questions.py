#!/usr/bin/env python3
"""Checker for a safeLearn question import file.

The safeLearn import refuses the whole file when one question breaks one rule,
and the teacher has to come back with the error list. This script runs the same
rules first, so the file that reaches the teacher imports on the first try.
ERROR is what the import refuses; WARN is a writing rule from
the server's format description (get_question_format) that the import
does not enforce but a pupil would notice.

Usage:   python3 check_questions.py "Fragen - 2026-10-17 - Topic.md"
                 [--categories question-import-format.md]
Exit:    1 on ERROR, 0 otherwise.
"""

import os
import re
import sys

FRONT_MATTER = ["---", "format: safelearn-questions/1", "---"]
MAX_QUESTIONS = 200
MAX_BYTES = 1024 * 1024
TYPES = ("multichoiceset", "multichoice", "truefalse")
# type -> (min, max) number of answers the definition asks for
ANSWER_RANGE = {"multichoiceset": (4, 6), "multichoice": (3, 5)}

FENCE = re.compile(r"^\s*(`{3,}|~{3,})")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*$")
ANSWER = re.compile(r"^- \[([ xX])\] (.*)$")
HINT = {
    "de": re.compile(r"\((\d+) richtige (Antwort|Antworten)\)$"),
    "en": re.compile(r"\((\d+) correct (answer|answers)\)$"),
}
SINGULAR = {"de": "Antwort", "en": "answer"}
IMAGE = re.compile(r"!\[")
LINK = re.compile(r"\[[^\]]*\]\([^)]*\)|https?://")
HTML = re.compile(r"</?[a-zA-Z][a-zA-Z0-9-]*(\s[^>]*)?/?>")
INLINE_CODE = re.compile(r"`+[^`]*`+")
FILENAME = re.compile(r"^Fragen - \d{4}-\d{2}-\d{2} - .+\.md$")
# answers are shuffled per pupil - nothing may refer to another answer
REFERS = re.compile(
    r"\b(alle (oben )?genannten|keine der|keine (dieser|davon)|beide|"
    r"all of the above|none of the above|both|[A-F] (und|and) [A-F])\b", re.I)
DU = re.compile(r"\b(du|dir|dich|dein\w*)\b", re.I)


class Report:
    def __init__(self):
        self.errors = 0
        self.warnings = 0

    def error(self, line, msg):
        self.errors += 1
        print("ERROR line {}: {}".format(line, msg))

    def warn(self, line, msg):
        self.warnings += 1
        print("WARN  line {}: {}".format(line, msg))


def segments(path):
    return [s.strip() for s in path.split(" / ")]


def load_categories(path):
    """German path -> English path from the server's 'Existing categories'."""
    cats = {}
    inside = False
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            # the server fills the list in between <!-- categories --> and
            # <!-- /categories --> inside the section "Existing categories"
            if line.startswith("## "):
                inside = line.strip() == "## Existing categories"
                continue
            if line.strip() in ("<!-- categories -->", "<!-- /categories -->"):
                continue
            m = re.match(r"^(?:- )?(.+?) — (.+?)\s*$", line) if inside else None
            if m and "e.g." not in line:
                cats[m.group(1).strip()] = m.group(2).strip()
    return cats


def prose(text):
    return INLINE_CODE.sub("", text)


def check_section(rep, q, lang):
    sec = q["sections"].get(lang)
    if sec is None:
        rep.error(q["line"], "question '{}' has no '### {}' section".format(
            q["title"], lang))
        return None
    text = [(n, l, code) for n, l, code in sec["text"]]
    while text and not text[-1][1].strip():
        text.pop()
    while text and not text[0][1].strip():
        text.pop(0)
    if not text:
        rep.error(sec["line"], "'### {}' has no question text".format(lang))

    for n, l, code in sec["text"]:
        if code:
            continue
        if IMAGE.search(l):
            rep.error(n, "image in text - the teacher adds images in the editor")
        if LINK.search(prose(l)):
            rep.warn(n, "link in text - not allowed")
        if HTML.search(prose(l)):
            rep.warn(n, "HTML in text - not allowed")
        if l.lstrip().startswith("|"):
            rep.warn(n, "table in text - not allowed")
        if lang == "de" and DU.search(prose(l)):
            rep.warn(n, "German text addresses the reader with 'du'")
    for n, mark, a in sec["answers"]:
        if IMAGE.search(a):
            rep.error(n, "image in answer")
        if not a.strip():
            rep.error(n, "empty answer")
        if LINK.search(prose(a)) or HTML.search(prose(a)):
            rep.warn(n, "link or HTML in answer - not allowed")
        if REFERS.search(prose(a)):
            rep.warn(n, "answer refers to other answers, but answers are "
                        "shuffled: '{}'".format(a.strip()))
    for n, l in sec["after"]:
        rep.error(n, "text after the answers - an answer is a single list item")

    if q["type"] in ("multichoiceset", "multichoice") and text:
        n, last, code = text[-1]
        m = HINT[lang].search(last.rstrip())
        correct = sum(1 for _, mark, _ in sec["answers"] if mark)
        # the import refuses a missing hint only for multichoiceset; for
        # multichoice the definition asks for it, the import checks the number
        missing = rep.error if q["type"] == "multichoiceset" else rep.warn
        if code:
            missing(n, "text ends with a code block - put the hint in its "
                       "own paragraph after the block")
        elif not m:
            missing(n, "{} text does not end with the hint '({} {})'".format(
                q["type"], correct,
                ("richtige Antwort" if correct == 1 else "richtige Antworten")
                if lang == "de" else
                ("correct answer" if correct == 1 else "correct answers")))
        else:
            if int(m.group(1)) != correct:
                rep.error(n, "hint says {} but {} answers are marked [x]".format(
                    m.group(1), correct))
            if (int(m.group(1)) == 1) != (m.group(2) == SINGULAR[lang]):
                rep.warn(n, "hint has the wrong singular/plural: '{}'".format(
                    m.group(0)))
    if q["type"] == "truefalse" and text and (
            HINT["de"].search(text[-1][1]) or HINT["en"].search(text[-1][1])):
        rep.warn(text[-1][0], "truefalse question carries a hint - it has none")
    return sec


def check_question(rep, q):
    if q["type"] not in TYPES:
        return
    de = check_section(rep, q, "de")
    en = check_section(rep, q, "en")
    if de is None or en is None:
        return
    if q["order"] != ["de", "en"]:
        rep.error(q["line"], "sections must be '### de' then '### en'")

    marks_de = [m for _, m, _ in de["answers"]]
    marks_en = [m for _, m, _ in en["answers"]]
    if q["type"] == "truefalse":
        if marks_de or marks_en:
            rep.error(de["line"], "truefalse question has answers - it has none")
        return
    if len(marks_de) != len(marks_en):
        rep.error(en["line"], "{} German but {} English answers".format(
            len(marks_de), len(marks_en)))
    elif marks_de != marks_en:
        rep.error(en["line"], "[x] marks differ between German and English")

    count, correct = len(marks_de), sum(marks_de)
    if count < 2:
        rep.error(de["line"], "fewer than two answers")
    if q["type"] == "multichoice" and correct != 1:
        rep.error(de["line"], "multichoice needs exactly 1 correct answer, "
                              "has {}".format(correct))
    if q["type"] == "multichoiceset" and correct == 0:
        rep.error(de["line"], "multichoiceset has no correct answer")
    lo, hi = ANSWER_RANGE[q["type"]]
    if count >= 2 and not lo <= count <= hi:
        rep.warn(de["line"], "{} answers - {} asks for {} to {}".format(
            count, q["type"], lo, hi))


def parse(rep, lines):
    """Walk the file once; return the list of questions."""
    for i, want in enumerate(FRONT_MATTER):
        if i >= len(lines) or lines[i].rstrip() != want:
            rep.error(i + 1, "front matter must be exactly: " +
                      " / ".join(FRONT_MATTER))
            return []

    questions = []
    category = None
    q = None
    sec = None
    in_code = False
    fence = None
    i = len(FRONT_MATTER)

    def header(idx, key):
        if idx < len(lines) and lines[idx].startswith(key + ": "):
            return lines[idx][len(key) + 2:].strip()
        return None

    while i < len(lines):
        n, line = i + 1, lines[i].rstrip("\n")
        f = FENCE.match(line)
        if in_code:
            if f and f.group(1)[0] == fence[0] and len(f.group(1)) >= len(fence):
                in_code = False
            if sec is not None:
                sec["text"].append((n, line, True))
            i += 1
            continue
        if f and sec is not None:
            in_code, fence = True, f.group(1)
            if sec["answers"]:
                sec["after"].append((n, line))
            else:
                sec["text"].append((n, line, True))
            i += 1
            continue

        h = HEADING.match(line)
        if h and len(h.group(1)) == 1:
            de = h.group(2)
            en = header(i + 1, "en")
            if en is None:
                rep.error(n + 1, "category '{}' needs an 'en:' line directly "
                                 "below".format(de))
                en = ""
            elif len(segments(de)) != len(segments(en)):
                rep.error(n, "category paths differ in segments: '{}' vs "
                             "'{}'".format(de, en))
            category = {"de": de, "en": en, "line": n}
            q, sec = None, None
            i += 2
            continue
        if h and len(h.group(1)) == 2:
            q = {"title": h.group(2), "line": n, "category": category,
                 "sections": {}, "order": [], "type": None}
            sec = None
            questions.append(q)
            if category is None:
                rep.error(n, "question '{}' has no category above it".format(
                    q["title"]))
            q["en"] = header(i + 1, "en")
            q["type"] = header(i + 2, "type")
            skip = 3
            if q["en"] is None:
                rep.error(n + 1, "missing 'en:' line below the title")
                skip = 1
            elif q["type"] is None:
                rep.error(n + 2, "missing 'type:' line below 'en:'")
                skip = 2
            elif q["type"] not in TYPES:
                rep.error(n + 2, "unknown type '{}'".format(q["type"]))
            elif q["type"] == "multichoice":
                rep.warn(n + 2, "house rule: no multichoice, write a "
                                "multichoiceset with '(1 richtige Antwort)'")
            elif q["type"] == "truefalse":
                sol = header(i + 3, "solution")
                if sol not in ("true", "false"):
                    rep.error(n + 3, "truefalse needs 'solution: true' or "
                                     "'solution: false' as the fourth line")
                else:
                    skip = 4
            for t, ln in ((q["title"], n), (q["en"] or "", n + 1)):
                words = len(t.split())
                if len(t) > 200:
                    rep.error(ln, "short title longer than 200 characters")
                elif t and not 3 <= words <= 8:
                    rep.warn(ln, "short title has {} words, should be 3 to "
                                 "8: '{}'".format(words, t))
            i += skip
            continue
        if h and len(h.group(1)) == 3 and h.group(2) in ("de", "en"):
            if q is None:
                rep.error(n, "'### {}' outside a question".format(h.group(2)))
            else:
                if h.group(2) in q["sections"]:
                    rep.error(n, "second '### {}' in one question".format(
                        h.group(2)))
                sec = {"line": n, "text": [], "answers": [], "after": []}
                q["sections"][h.group(2)] = sec
                q["order"].append(h.group(2))
            i += 1
            continue
        if h:
            rep.error(n, "heading inside a text: '{}'".format(line))
            i += 1
            continue

        if sec is None:
            if line.strip():
                rep.error(n, "text outside a '### de' / '### en' section")
            i += 1
            continue
        a = ANSWER.match(line)
        if a:
            sec["answers"].append((n, a.group(1).lower() == "x", a.group(2)))
        elif re.match(r"^\s*- \[.?\]", line):
            rep.error(n, "malformed answer - use '- [x] ' or '- [ ] '")
        elif sec["answers"] and line.strip():
            sec["after"].append((n, line))
        elif not sec["answers"]:
            sec["text"].append((n, line, False))
        i += 1
    return questions


def main(argv):
    args = argv[1:]
    cats_path = None
    if "--categories" in args:
        k = args.index("--categories")
        cats_path = args[k + 1] if k + 1 < len(args) else None
        args = args[:k] + args[k + 2:]
    if len(args) != 1:
        print(__doc__)
        return 2
    path = args[0]
    if not os.path.isfile(path):
        print("no such file: {}".format(path))
        return 2

    rep = Report()
    if os.path.getsize(path) > MAX_BYTES:
        rep.error(0, "file larger than 1 MB")
    if not FILENAME.match(os.path.basename(path)):
        rep.warn(0, "file name should be 'Fragen - yyyy-mm-dd - <Thema>.md'")
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().split("\n")
    for n, l in enumerate(lines, 1):
        if "—" in l:
            rep.warn(n, "em dash - always '-'")

    questions = parse(rep, lines)
    if len(questions) > MAX_QUESTIONS:
        rep.error(0, "{} questions - at most {}".format(len(questions),
                                                         MAX_QUESTIONS))
    seen = {}
    for q in questions:
        check_question(rep, q)
        de = q["sections"].get("de")
        if de:
            key = " ".join(l.strip() for _, l, _ in de["text"]).strip()
            if key in seen:
                rep.warn(q["line"], "same German text as the question in "
                                    "line {}".format(seen[key]))
            seen.setdefault(key, q["line"])

    if cats_path:
        known = load_categories(cats_path)
        reported = set()
        for q in questions:
            c = q["category"]
            if not c or c["line"] in reported:
                continue
            reported.add(c["line"])
            if c["de"] not in known:
                rep.warn(c["line"], "new category '{}' - not in the pool "
                                    "yet".format(c["de"]))
            elif known[c["de"]] != c["en"]:
                rep.warn(c["line"], "category's English path is '{}' in the "
                                    "pool".format(known[c["de"]]))

    types = {}
    for q in questions:
        types[q["type"]] = types.get(q["type"], 0) + 1
    print("{} questions ({}) - {} errors, {} warnings".format(
        len(questions),
        ", ".join("{} {}".format(v, k) for k, v in sorted(
            types.items(), key=lambda kv: str(kv[0]))),
        rep.errors, rep.warnings))
    return 1 if rep.errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
