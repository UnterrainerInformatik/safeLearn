#!/usr/bin/env python3
"""Build the pupils' PDF of a Kurztest from its Markdown source.

Usage: build_shorttest_pdf.py [--var NAME=value ...] [--out FILE-OR-FOLDER] <group A>.md [<group B>.md ...]

For every file it checks the paper (5 tasks of 4 points, 4 statements per
multiple-choice task, @@@ blocks closed, only safeLearn's current view markers),
renders it as safeLearn renders an offline test's handout for a participant
(only '#variant-public' blocks, no '#variant-private', '#optional' or role
blocks, nesting respected), fills the handout variables and writes <same name>.pdf
next to the source, or where --out says (a folder for several papers): the title line, a
framed "Name ..... Punkte ...... / 20" row, the points of each task at the end of
its heading line, a 5 cm writing box under every free question, all on two A4
pages (the font shrinks from 10 pt in 0.5 pt steps until it fits).

The papers may have any name and lie in any folder. CLASS and DATE come from, in this
order: --var, the front matter (klasse, datum), the title line, the file name - the last
two when they contain '- <KLASSE> - <yyyy-mm-dd>'. Every other %%var NAME%% needs --var.

Needs md2html (md4c) and soffice (LibreOffice). The source file is never changed.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

START_PT = 10.0
MIN_PT = 8.0
MAX_PAGES = 2
BOX_HEIGHT_PX = 189  # 5 cm at 96 dpi
DOTS = "." * 105


def fail(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


# safeLearn's view markers (docs-permissions.md, renamed on 2026-11-22 without
# aliases). A retired or unknown marker hides its block from everyone.
VIEW_MARKERS = {"#variant-private", "#variant-public", "#optional"}
RETIRED = {"#exam": "#variant-private", "#practice": "#variant-public", "#answer": "#optional"}
FENCE = re.compile(r"^\s*(```|~~~)")
VAR = re.compile(r"%%\s*var\s+([A-Z][A-Z0-9_]*)\s*%%")
COMMENT = re.compile(r"%%.*?%%", re.S)
NAME = re.compile(r"(?:^| - )(\w+) - (\d{4})-(\d{2})-(\d{2})(?= |$)")
FRONT = re.compile(r"\A---[ \t]*\n(.*?)\n---[ \t]*\n", re.S)


def entries(opener):
    """Split '@@@ a, b[...], #m' into (roles, markers), windows stripped."""
    roles, markers = [], []
    for e in opener.strip()[3:].split(","):
        e = re.sub(r"\[[^\]]*\]\s*$", "", e.strip()).strip()
        if e:
            (markers if e.startswith("#") else roles).append(e)
    return roles, markers


def scan(text, file_level=True):
    """Read @@@ blocks the way safeLearn does: whole-line markers, nesting like
    brackets, nothing inside a code fence, the first-line directive (after any
    frontmatter) scopes the file and is no block. Returns (lines, per-line stack
    of open openers, errors); marker lines themselves get stack None."""
    lines = text.split("\n")
    errors, stacks, stack = [], [], []
    first = 0
    if lines and lines[0].strip() == "---":
        first = next((i + 1 for i in range(1, len(lines)) if lines[i].strip() == "---"), 0)
    fence = None
    for n, l in enumerate(lines):
        s = l.strip()
        m = FENCE.match(l)
        if fence:
            if m and m.group(1) == fence:
                fence = None
            stacks.append(list(stack))
            continue
        if m:
            fence = m.group(1)
            stacks.append(list(stack))
            continue
        if file_level and n == first and s.startswith("@@@") and s != "@@@":
            stacks.append(None)  # file-level directive
            continue
        if s == "@@@":
            if not stack:
                errors.append(f"line {n + 1}: '@@@' closes a block that was never opened")
            else:
                stack.pop()
            stacks.append(None)
            continue
        if s.startswith("@@@"):
            _, markers = entries(s)
            for mk in markers:
                if mk in RETIRED:
                    errors.append(f"line {n + 1}: '{mk}' is retired, write '{RETIRED[mk]}' - "
                                  "safeLearn hides the block from everyone")
                elif mk not in VIEW_MARKERS:
                    errors.append(f"line {n + 1}: unknown view marker '{mk}' (markers are "
                                  "separated by commas) - safeLearn hides the block from everyone")
            if {"#variant-private", "#variant-public"} <= set(markers):
                errors.append(f"line {n + 1}: '#variant-private' and '#variant-public' together "
                              "are shown to nobody")
            stack.append((n + 1, s))
            stacks.append(None)
            continue
        stacks.append(list(stack))
    for line_no, opener in stack:
        errors.append(f"line {line_no}: '{opener}' is never closed - everything after it "
                      "is hidden or leaks")
    return lines, stacks, errors


def on_handout(opener):
    """What a participant's handout shows: only '#variant-public' blocks.
    '#variant-private', '#optional' and role blocks (teacher, a class) are hidden."""
    roles, markers = entries(opener)
    return not roles and markers == ["#variant-public"]


def title_line(text):
    return next((l[5:].strip() for l in text.split("\n") if l.startswith("#### ")), "")


def variables(path, text, extra):
    """CLASS and DATE as the exam module fills them, from the front matter, the title
    line or the file name; --var NAME=value wins and gives every other value."""
    vals = dict(extra)
    front = FRONT.match(text)
    fields = dict(re.findall(r"^(\w+):[ \t]*[\"']?(.*?)[\"']?[ \t]*$", front.group(1), flags=re.M)) if front else {}
    if fields.get("klasse"):
        vals.setdefault("CLASS", fields["klasse"])
    if fields.get("datum"):
        vals.setdefault("DATE", re.sub(r"^(\d{4})-(\d{2})-(\d{2})$", r"\3.\2.\1", fields["datum"]))
    for where in (title_line(text), path.stem):
        m = NAME.search(where)
        if m:
            vals.setdefault("CLASS", m.group(1))
            vals.setdefault("DATE", f"{m.group(4)}.{m.group(3)}.{m.group(2)}")
    return vals


def check(path, text, vals):
    """Hard errors stop the build, warnings are printed."""
    _, _, errors = scan(text)
    warnings = []
    missing = sorted(set(VAR.findall(text)) - set(vals))
    if missing:
        errors.append(f"handout variables without a value: {', '.join(missing)} - pass "
                      "--var NAME=value (safeLearn refuses the print as well)")
    if "—" in text:
        errors.append("contains an em dash, use '-'")
    tasks = re.findall(r"^#### \((\d+) Punkte\) (Aufgabe \d+[^\n]*)$", text, flags=re.M)
    if len(tasks) != 5:
        errors.append(f"{len(tasks)} tasks found, a Kurztest has exactly 5")
    for p, title in tasks:
        if p != "4":
            errors.append(f"'{title}' is worth {p} points, every task is worth 4")
    # per-task checks
    for m in re.finditer(r"^#### \(\d+ Punkte\) (Aufgabe \d+[^\n]*)\n(.*?)(?=^#### |\Z)", text, flags=re.M | re.S):
        title, body = m.group(1), m.group(2)
        visible = pupil_text(body, file_level=False)
        if "Multiple Choice" in title:
            n_opts = len(re.findall(r"^- ☐ ", visible, flags=re.M))
            if n_opts != 4:
                errors.append(f"'{title}': {n_opts} answer options, need exactly 4")
            if not re.search(r"\d richtige Antworten?\)", title):
                errors.append(f"'{title}': the number of correct answers must be in the heading")
        elif "freie Frage" not in title:
            errors.append(f"'{title}': heading must say '(Multiple Choice, N richtige Antworten)' or '(freie Frage)'")
        if not re.search(r"^\s*@@@ #variant-private\s*$", body, flags=re.M):
            errors.append(f"'{title}': no '@@@ #variant-private' solution block")
    if not any("freie Frage" in t for _, t in tasks):
        warnings.append("no free question - a Kurztest normally has both kinds")
    if not re.search(r"^## Name:", text, flags=re.M):
        errors.append("no '## Name:' line")
    if not re.search(r"Gruppe [AB]", title_line(text) or path.stem):
        warnings.append("the title does not say '(Gruppe A)' / '(Gruppe B)' - the two sheets cannot be told apart")
    first = next((l.strip() for l in FRONT.sub("", text).split("\n") if l.strip()), "")
    if first != "@@@ teacher":
        warnings.append("first line is not '@@@ teacher' - the class could read the paper "
                        "under its own directive; the exam module shows it only during the sitting")
    for w in warnings:
        print(f"WARN {path.name}: {w}")
    if errors:
        for e in errors:
            print(f"ERROR {path.name}: {e}", file=sys.stderr)
        sys.exit(1)


def pupil_text(text, file_level=True):
    """The lines a participant's handout shows, markers and comments removed."""
    if file_level:
        text = FRONT.sub("", text)
    lines, stacks, _ = scan(text, file_level)
    res = [l for l, st in zip(lines, stacks)
           if st is not None and all(on_handout(o) for _, o in st)]
    return "\n".join(res)


def pupil_markdown(text, vals):
    """Strip the teacher view, fill the variables and turn the source into the sheet."""
    txt = VAR.sub(lambda m: vals[m.group(1)], pupil_text(text))
    txt = COMMENT.sub("", txt)  # every other Obsidian comment stays hidden

    if txt.count("```") % 2:  # a stray fence would swallow the rest of the sheet
        print("WARN: unbalanced ``` fence in the source, the last one is ignored", file=sys.stderr)
        k = txt.rfind("```")
        txt = txt[:k] + txt[k + 3:]
    txt = re.sub(r"\[\[([^\]]+)\]\]", r"\1", txt)  # wikilinks -> plain text
    txt = re.sub(r"^#### ", "## ", txt, flags=re.M)
    txt = re.sub(r"^---$", "", txt, flags=re.M)
    # title: 2026-10-19 -> 19.10.2026
    txt = re.sub(
        r"\A(\s*## [^\n]*?)(\d{4})-(\d{2})-(\d{2})",
        r"\1\4.\3.\2",
        txt,
        count=1,
    )
    box = (
        '\n<table width="100%" border="1" cellspacing="0" cellpadding="0"><tr>'
        f'<td height="{BOX_HEIGHT_PX}">&nbsp;</td></tr></table>\n'
    )
    parts = re.split(r"(?m)^(?=## )", txt)
    parts = [
        p.rstrip("\n") + "\n" + box + "\n"
        if p.startswith("## ") and "freie Frage" in p.split("\n")[0]
        else p
        for p in parts
    ]
    return "".join(parts)


def to_html(md_text, pt):
    proc = subprocess.run(["md2html", "--github"], input=md_text, capture_output=True, text=True)
    if proc.returncode != 0:
        fail(f"md2html failed: {proc.stderr}")
    h = proc.stdout
    row = (
        '<table width="100%" border="1" cellspacing="0" cellpadding="6"><tr>'
        f'<td width="75%"><b>Name:</b> {DOTS}</td>'
        '<td width="25%" align="right"><b>Punkte:</b> ...... / 20</td></tr></table>'
    )
    h, n = re.subn(r"<h2>Name:</h2>", row, h)
    if n != 1:
        fail("could not place the Name row")

    def task_row(m):
        return (
            '<table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top:8pt"><tr>'
            f'<td width="82%"><h2 style="margin:0">{m.group(2)}</h2></td>'
            f'<td width="18%" align="right"><h2 style="margin:0">({m.group(1)} Punkte)</h2></td></tr></table>'
        )

    h, n = re.subn(r"<h2[^>]*>\((\d+) Punkte\) (Aufgabe[^<]*)</h2>", task_row, h)
    if n != 5:
        fail(f"expected 5 task headings, converted {n}")
    css = (
        f'body{{font-family:"Noto Sans";font-size:{pt}pt}} '
        f"h2{{font-size:{pt + 2}pt;margin-top:8pt;margin-bottom:2pt}} "
        "p{margin:2pt 0} "
        f'pre{{font-family:"Noto Sans Mono";font-size:{pt - 1.5}pt;background:#f2f2f2;padding:3pt;margin:2pt 0}} '
        f'code{{font-family:"Noto Sans Mono";font-size:{pt - 1}pt}} '
        "li{margin:1pt 0}"
    )
    return f'<html><head><meta charset="utf-8"><style>{css}</style></head><body>{h}</body></html>'


def pages(pdf):
    out = subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout
    m = re.search(r"Pages:\s+(\d+)", out)
    return int(m.group(1)) if m else 0


def pdf_path(src, out):
    """Where the PDF of `src` goes: beside it, or to `out`, a .pdf file or a folder."""
    if not out:
        return src.with_suffix(".pdf")
    target = Path(out)
    if target.suffix.lower() != ".pdf":
        target = target / f"{src.stem}.pdf"
    if not target.parent.is_dir():
        fail(f"the folder {target.parent} does not exist")
    return target


def build(src, extra, out):
    target = pdf_path(src, out)
    text = src.read_text(encoding="utf-8")
    vals = variables(src, text, extra)
    check(src, text, vals)
    md = pupil_markdown(text, vals)
    pt = START_PT
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        while True:
            html = tmp / "sheet.html"
            html.write_text(to_html(md, pt), encoding="utf-8")
            r = subprocess.run(
                ["soffice", "--headless", "--convert-to", "pdf:writer_web_pdf_Export",
                 "--outdir", str(tmp), str(html)],
                capture_output=True, text=True)
            pdf = tmp / "sheet.pdf"
            if not pdf.exists():
                fail(f"soffice did not produce a PDF: {r.stderr}")
            n = pages(pdf)
            if n <= MAX_PAGES or pt <= MIN_PT:
                break
            pt -= 0.5
        target.write_bytes(pdf.read_bytes())
    note = "" if n <= MAX_PAGES else f"  WARNING: {n} pages, does not fit on {MAX_PAGES} - shorten the paper"
    print(f"{target.name}: {n} pages, {pt:g} pt{note}")


def main():
    if len(sys.argv) < 2:
        fail("usage: build_shorttest_pdf.py [--var NAME=value ...] [--out FILE-OR-FOLDER] <paper>.md [...]")
    for tool in ("md2html", "soffice", "pdfinfo"):
        if subprocess.run(["which", tool], capture_output=True).returncode != 0:
            fail(f"'{tool}' not found - install md4c, LibreOffice and poppler")
    extra, files, out = {}, [], None
    args = iter(sys.argv[1:])
    for a in args:
        if a == "--var":
            kv = next(args, "")
            if "=" not in kv:
                fail("--var needs NAME=value")
            k, v = kv.split("=", 1)
            extra[k] = v
        elif a == "--out":
            out = next(args, None) or fail("--out needs a file or a folder")
        else:
            files.append(a)
    if len(files) > 1 and out and out.lower().endswith(".pdf"):
        fail("several papers need a folder as --out")
    for a in files:
        p = Path(a)
        if not p.is_file():
            fail(f"no such file: {a}")
        build(p, extra, out)


if __name__ == "__main__":
    main()
