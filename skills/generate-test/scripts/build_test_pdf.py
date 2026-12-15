#!/usr/bin/env python3
"""Build the pupils' PDF of a WMC test (Angabe) with pandoc + lualatex.

The PDF carries no solutions: the opening visibility line, every '@@@ teacher'
block and every '@@@ #exam' block are cut out. Wikilinks become plain text,
mermaid/plantuml fences become images, code sits in grey boxes (shared with
generate-handout). Task headings '#### (N Punkte) Aufgabe X - Titel' are shown
as 'Aufgabe X - Titel (N Punkte)'.

Stops before building when a '@@@' block is left open, because then a solution
could reach the pupils.

The papers may have any name and lie in any folder. safeLearn's handout variables are filled:
%%var CLASS%% and %%var DATE%% from --var, else from a file name with '- <KLASSE> - <yyyy-mm-dd>'
in it; every other %%var NAME%% (FRANKLYN_PIN, SUBMISSION_LINK) from --var.

Usage: build_test_pdf.py "<paper>.md" [more files] [--var NAME=value ...] [--out FILE-OR-FOLDER] [--pandoc PATH]
Writes '<same name>.pdf' next to each source, or where --out says (a folder for several papers).
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]  # this skill's folder, wherever it is installed
HANDOUT = SKILL.parent / "generate-handout"  # the sibling skill this one shares its rendering with
sys.dont_write_bytecode = True  # keep the shared scripts folder clean
sys.path.insert(0, str(HANDOUT / "scripts"))
try:
    from build_handout import box_plain_fences, pdf_path, render_diagrams, tex_escape
except ImportError:
    sys.exit(f"ERROR: the skill generate-handout is missing at {HANDOUT} - install it beside this one")

FENCE = re.compile(r"^(```|~~~)")
VAR = re.compile(r"%%\s*var\s+([A-Z][A-Z0-9_]*)\s*%%")
NAME = re.compile(r"(?:^| - )(\w+) - (\d{4})-(\d{2})-(\d{2})(?= |$)")
TASK = re.compile(r"^#{3,6}\s*\((\d+)\s*Punkte?\)\s*(.*)$")
WIKILINK = re.compile(r"(!?)\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]+))?\]\]")


def strip_teacher(text):
    """Remove the visibility line and all '@@@ teacher' / '@@@ #exam' blocks. Returns (lines, errors)."""
    lines = text.splitlines()
    errors = []
    if lines and lines[0].startswith("@@@"):
        lines = lines[1:]  # the scope line stays open to the end of the file by design
    out, inside, in_code, start = [], False, False, 0
    for no, line in enumerate(lines, start=2):
        if FENCE.match(line) and not inside:
            in_code = not in_code
        if not in_code and line.startswith("@@@"):
            if line.strip() == "@@@":
                if not inside:
                    errors.append(f"line {no}: '@@@' closes a block that was never opened")
                inside = False
            else:
                if inside:
                    errors.append(f"line {no}: '@@@' block opened inside the block from line {start}")
                inside, start = True, no
            continue
        if not inside:
            out.append(line)
    if inside:
        errors.append(f"line {start}: '@@@' block is never closed - a solution would reach the pupils")
    return out, errors


def needs_gap(out):
    """Obsidian renders a fence or table right after a text line, pandoc needs a blank line."""
    return bool(out) and out[-1].strip() != "" and not out[-1].lstrip().startswith("|")


SEP = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$")


def cells(row):
    return [c.strip() for c in row.strip().strip("|").split("|")]


def size_tables(text):
    """pandoc sizes wide pipe tables by the dashes of the separator row. Set them from the
    content instead, code counted wider (monospace), so long package names keep their column."""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        if i + 1 < len(lines) and lines[i].lstrip().startswith("|") and SEP.match(lines[i + 1]):
            end = i + 2
            while end < len(lines) and lines[end].lstrip().startswith("|"):
                end += 1
            rows = [cells(lines[i])] + [cells(l) for l in lines[i + 2:end]]
            width = [0] * len(rows[0])
            for r in rows:
                for k, c in enumerate(r[:len(width)]):
                    code = sum(len(x) for x in re.findall(r"`([^`]*)`", c))
                    width[k] = max(width[k], int(len(c.replace("`", "")) + 0.3 * code))
            lines[i + 1] = "|" + "|".join("-" * max(3, w) for w in width) + "|"
            i = end
        else:
            i += 1
    return "\n".join(lines) + "\n"


def transform(lines):
    """Headings, separators and wikilinks for the printed sheet. Code fences untouched."""
    out, in_code, title = [], False, None
    for line in lines:
        if FENCE.match(line):
            if not in_code and needs_gap(out):
                out.append("")
            in_code = not in_code
            out.append(line)
            continue
        if line.lstrip().startswith("|") and needs_gap(out):
            out.append("")
        if in_code:
            out.append(line)
            continue
        if title is None and line.startswith("#### "):
            title = line[5:].strip()
            continue
        if line.strip() in ("---", "## Name:") or line.startswith("Es gelten die [[General Instructions]]"):
            continue
        m = TASK.match(line)
        if m:
            out.append(f"# {m.group(2).strip()} ({m.group(1)} Punkte)")
            continue
        if re.match(r"^#{3,6} ", line):
            out.append("# " + line.lstrip("#").strip())
            continue
        # a label like **Anforderungen** keeps its own line, as in Obsidian
        if re.fullmatch(r"\*\*[^*]+\*\*", line.strip()):
            line = line.rstrip() + "\\"
        # `a`/`b`: two code spans glued by a slash cannot break, give the line a break point
        line = line.replace("`/`", "` / `")
        out.append(WIKILINK.sub(lambda w: w.group(3) or w.group(2), line))
    return title, size_tables("\n".join(out))


def fill_variables(lines, stem, extra):
    """The lines with every handout variable filled, as the exam module fills them. Returns (lines, errors)."""
    values = {}
    m = NAME.search(stem)
    if m:
        values = {"CLASS": m.group(1), "DATE": f"{m.group(4)}.{m.group(3)}.{m.group(2)}"}
    values.update(extra)
    missing = sorted(set(VAR.findall("\n".join(lines))) - set(values))
    errors = [f"handout variables without a value: {', '.join(missing)} - pass --var NAME=value"] if missing else []
    return [VAR.sub(lambda v: values.get(v.group(1), v.group(0)), line) for line in lines], errors


def build(src, pandoc, extra, out_arg):
    text = src.read_text(encoding="utf-8")
    lines, errors = strip_teacher(text)
    if "—" in text:
        errors.append("em dash found, use '-'")
    lines, unfilled = fill_variables(lines, src.stem, extra)
    errors += unfilled
    title, body = transform(lines)
    if not title:
        errors.append("no '#### Test ...' title line found")
    if errors:
        for e in errors:
            print(f"  ERROR: {e}")
        return False

    body = "```{=latex}\n\\tsheader\n```\n\n" + body
    out = pdf_path(src, out_arg)
    title_tex = re.sub(r"(\d{4}-\d{2}-\d{2})", r"\\mbox{\1}", tex_escape(title))
    with tempfile.TemporaryDirectory() as tmp:
        defs = Path(tmp) / "test-defs.tex"
        defs.write_text(rf"\def\tstitle{{{title_tex}}}" + "\n", encoding="utf-8")
        body, diagram_errors = render_diagrams(body, tmp)
        if diagram_errors:
            print("  ERROR: " + "\n  ERROR: ".join(diagram_errors))
            return False
        body = box_plain_fences(body, pandoc)
        rendered = Path(tmp) / "test.md"
        rendered.write_text(body, encoding="utf-8")
        cmd = [pandoc, str(rendered),
               "--defaults", str(SKILL / "test-pdf-defaults.yaml"),
               "--include-in-header", str(defs),
               "--resource-path", os.pathsep.join([str(src.parent), tmp]),
               "-M", f"pagetitle={title}", "-M", "lang=de-AT",
               "-o", str(out)]
        run = subprocess.run(cmd, capture_output=True, text=True, cwd=src.parent)
    if run.returncode != 0:
        print(f"  ERROR: pandoc failed\n{run.stderr.strip()}")
        return False

    problems = []
    glyphs = sorted(set(re.findall(r"There is no (\S+ \(U\+[0-9A-F]+\))", run.stderr)))
    problems += [f"glyph missing in font, remove it from the source: {g}" for g in glyphs]
    pdf_text = subprocess.run(["pdftotext", str(out), "-"], capture_output=True, text=True).stdout
    for leak in ("@@@", "Lösung:", "#exam", "[["):
        if leak in pdf_text:
            problems.append(f"'{leak}' found in the PDF - check the @@@ blocks and wikilinks")
    pages = re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(out)], capture_output=True, text=True).stdout)
    print(f"{out.name}: {pages.group(1) if pages else '?'} page(s)")
    for p in problems:
        print(f"  ERROR: {p}")
    return not problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("tests", nargs="+")
    ap.add_argument("--var", action="append", default=[], metavar="NAME=value", help="a handout variable's value")
    ap.add_argument("--out", help="the PDF to write, or the folder for it (default: beside each source)")
    ap.add_argument("--pandoc", default=os.environ.get("PANDOC", "pandoc"))
    args = ap.parse_args()
    if not shutil.which(args.pandoc) and not Path(args.pandoc).exists():
        sys.exit("ERROR: pandoc not found. Install it (Arch: pacman -S pandoc-cli) or pass --pandoc PATH")
    if any("=" not in v for v in args.var):
        sys.exit("ERROR: --var needs NAME=value")
    if len(args.tests) > 1 and args.out and args.out.lower().endswith(".pdf"):
        sys.exit("ERROR: several papers need a folder as --out")
    extra = dict(v.split("=", 1) for v in args.var)
    ok = True
    for t in args.tests:
        src = Path(t).resolve()
        if src.suffix != ".md" or not src.is_file():
            print(f"ERROR: {src} is not a Markdown file")
            ok = False
            continue
        ok = build(src, args.pandoc, extra, args.out) and ok
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
