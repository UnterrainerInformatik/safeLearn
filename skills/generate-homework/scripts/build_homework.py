#!/usr/bin/env python3
"""Check a Hausübung sheet and build its PDF with pandoc + lualatex.

Checks (stops before building on any error):
  - class, number, Ausgabe and Abgabe are known, Ausgabe before Abgabe
  - the '# ' title is there and does not contradict them
  - at least two 'themen' in the frontmatter
  - task headings '## Aufgabe N - Titel (ca. X h)', hours sum to 5 .. 8
  - sections Rahmen, Themen, Abgabe, Bewertung; Abgabe names code, documentation
    and proof of execution; the Bewertung table sums to 'punkte' (default 100)
  - no em dash

The file may have any name and lie in any folder. Class, number and dates come from, in this
order: the options, the frontmatter (klasse, nummer, ausgabe, abgabe), the '# ' title, the
file name - the last two when they read 'Hausübung <N> - <KLASSE> - Ausgabe <yyyy-mm-dd> -
Abgabe <yyyy-mm-dd>' (English: 'Homework <N> - <CLASS> - Issued <date> - Due <date>').
safeLearn's handout variables are filled as the exam module fills them: %%var CLASS%%,
%%var DATE%% and %%var DUE_DATE%% from these values, any other from --var NAME=value.

Diagram rendering and code boxes are shared with generate-handout.

Usage: build_homework.py "<homework>.md" [--klasse 4AHIF] [--nummer 2] [--ausgabe yyyy-mm-dd]
         [--abgabe yyyy-mm-dd] [--var NAME=value ...] [--out FILE-OR-FOLDER] [--pandoc PATH] [--check]
"""
import argparse
import datetime as dt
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
    from build_handout import box_plain_fences, image_folders, pdf_path, render_diagrams, tex_escape
except ImportError:
    sys.exit(f"ERROR: the skill generate-handout is missing at {HANDOUT} - install it beside this one")
LOGO = HANDOUT / "htl-leonding-logo.png"

MIN_H, MAX_H = 5.0, 8.0

LANGS = {
    "de": {
        "name": re.compile(r"^Hausübung (\d+) - ([0-9][A-Z]{3,5}) - Ausgabe (\d{4}-\d{2}-\d{2}) - Abgabe (\d{4}-\d{2}-\d{2})$"),
        "task": re.compile(r"^## Aufgabe (\d+) - .+\(ca\. ([0-9]+(?:[.,][0-9]+)?) h\)\s*$", re.M),
        "sections": {"Rahmen": "Rahmen", "Themen": "Themen", "Abgabe": "Abgabe", "Bewertung": "Bewertung"},
        "deliverables": {"code": r"\bCode\b", "documentation": r"Dokumentation", "proof": r"Unit-Tests?|Bildschirmprotokoll|\bTests\b"},
        "labels": {"klasse": "Klasse", "fach": "Fach", "ausgabe": "Ausgabe", "abgabe": "Abgabe",
                   "aufwand": "Aufwand", "ki": "KI", "seite": "Seite"},
        "aufwand": "ca. {h} h (Rahmen 5 bis 8 h)",
        "ki": "erlaubt, alles muss erklärbar sein",
        "sum": ("summe", "gesamt"),
    },
    "en": {
        "name": re.compile(r"^Homework (\d+) - ([0-9][A-Z]{3,5}) - Issued (\d{4}-\d{2}-\d{2}) - Due (\d{4}-\d{2}-\d{2})$"),
        "task": re.compile(r"^## Task (\d+) - .+\(approx\. ([0-9]+(?:[.,][0-9]+)?) h\)\s*$", re.M),
        "sections": {"Rahmen": "Framework", "Themen": "Topics", "Abgabe": "Submission", "Bewertung": "Grading"},
        "deliverables": {"code": r"\bCode\b", "documentation": r"[Dd]ocumentation", "proof": r"[Uu]nit tests?|[Ss]creen protocol|\b[Tt]ests\b"},
        "labels": {"klasse": "Class", "fach": "Subject", "ausgabe": "Issued", "abgabe": "Due",
                   "aufwand": "Effort", "ki": "AI", "seite": "Page"},
        "aufwand": "approx. {h} h (range 5 to 8 h)",
        "ki": "allowed, everything must be explainable",
        "sum": ("sum", "total"),
    },
}

WIKILINK = re.compile(r"(!?)\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]+))?\]\]")
VAR = re.compile(r"%%\s*var\s+([A-Z][A-Z0-9_]*)\s*%%")
FACTS = ("nummer", "klasse", "ausgabe", "abgabe")
CODE = re.compile(r"^(```|~~~).*?^\1[ \t]*$|`[^`\n]*`", re.S | re.M)


def frontmatter(text):
    """Flat 'key: value' fields plus '  - item' lists. Returns (fields, body)."""
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        return {}, text
    fields, key = {}, None
    for line in m.group(1).splitlines():
        item = re.match(r"^\s+-\s+(.*)$", line)
        if item and key:
            if not isinstance(fields.get(key), list):
                fields[key] = []
            fields[key].append(item.group(1).strip().strip('"').strip("'"))
            continue
        k, sep, v = line.partition(":")
        if sep and not line.startswith((" ", "\t")):
            key = k.strip()
            v = v.split(" #")[0].strip().strip('"').strip("'")
            fields[key] = v
    return fields, text[m.end():]


def section(body, title):
    m = re.search(rf"^## {re.escape(title)}\b.*?$(.*?)(?=^## |\Z)", body, re.S | re.M)
    return m.group(1) if m else None


def table_sum(text, sum_words):
    """Sum of the last numeric column of a Markdown table, total rows excluded."""
    total, rows = 0, 0
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 2 or not line.lstrip().startswith("|"):
            continue
        if re.fullmatch(r"\**\d+\**", cells[-1]) and not any(w in cells[0].lower() for w in sum_words):
            total += int(cells[-1].strip("*"))
            rows += 1
    return total, rows


def german_date(iso):
    """2026-11-10 -> 10.11.2026, as the exam module writes a date; anything else unchanged."""
    try:
        return dt.date.fromisoformat(iso).strftime("%d.%m.%Y")
    except ValueError:
        return iso


def check(src, text, options=None, extra=None):
    """Returns (errors, meta, lang, hours, body): meta with the facts settled, body with
    the file's visibility line gone and its variables filled."""
    errors = []
    stem = re.sub(r" \([A-Z]{2,6}\)$", "", src.stem)  # the kind, as in "... (HW).md"
    meta, body = frontmatter(text)
    body = re.sub(r"\A\s*@@@[^\n]*\n", "", body)  # the directive that scopes the file is not for the sheet
    lang = "en" if meta.get("lang", "de").lower().startswith("en") else "de"
    L = LANGS[lang]

    title = re.search(r"^# (.+?)\s*$", body, re.M)
    in_title = L["name"].match(title.group(1)) if title else None
    in_name = L["name"].match(stem)
    for k, key in enumerate(FACTS, start=1):
        given = (options or {}).get(key)
        for value in (given, meta.get(key), in_title and in_title.group(k), in_name and in_name.group(k)):
            if value:
                meta[key] = value
                break
        else:
            errors.append(f"'{key}' is not known: write it into the frontmatter or pass --{key}")
        if in_title and meta.get(key) and in_title.group(k) != meta[key]:
            errors.append(f"the title says {key} '{in_title.group(k)}', but it is '{meta[key]}'")
        elif in_name and meta.get(key) and in_name.group(k) != meta[key]:
            print(f"  WARNING: the file name says {key} '{in_name.group(k)}', but it is '{meta[key]}'")
    for key in ("fach", "footer"):
        if not meta.get(key):
            errors.append(f"frontmatter field '{key}' is missing")
    ausgabe, abgabe = meta.get("ausgabe"), meta.get("abgabe")
    if ausgabe and abgabe:
        try:
            d_out, d_in = dt.date.fromisoformat(ausgabe), dt.date.fromisoformat(abgabe)
            if d_in <= d_out:
                errors.append(f"Abgabe {abgabe} is not after Ausgabe {ausgabe}")
            elif (d_in - d_out).days < 7:
                print(f"  WARNING: only {(d_in - d_out).days} days between Ausgabe and Abgabe for 5 to 8 h of work")
        except ValueError as e:
            errors.append(f"invalid date: {e}")

    values = {name: value for name, value in (("CLASS", meta.get("klasse")), ("DATE", ausgabe and german_date(ausgabe)),
                                              ("DUE_DATE", abgabe and german_date(abgabe))) if value}
    values.update(extra or {})
    unfilled = sorted(set(VAR.findall(body)) - set(values) - {"CLASS", "DATE", "DUE_DATE"})
    if unfilled:
        errors.append(f"handout variables without a value: {', '.join(unfilled)} - pass --var NAME=value")
    body = VAR.sub(lambda m: values.get(m.group(1), m.group(0)), body)

    themen = meta.get("themen")
    if not isinstance(themen, list) or len(themen) < 2:
        errors.append("frontmatter 'themen' must list at least two topics")

    if not title:
        errors.append("'# ' title line is missing")

    tasks = L["task"].findall(body)
    hours = sum(float(h.replace(",", ".")) for _, h in tasks)
    if len(tasks) < 3:
        errors.append(f"{len(tasks)} task heading(s) found, need 3 to 6 like "
                      + ("'## Aufgabe 1 - Titel (ca. 2 h)'" if lang == "de" else "'## Task 1 - Title (approx. 2 h)'"))
    elif len(tasks) > 6:
        errors.append(f"{len(tasks)} tasks, at most 6")
    if [int(n) for n, _ in tasks] != list(range(1, len(tasks) + 1)):
        errors.append(f"tasks are not numbered 1..{len(tasks)}: {[int(n) for n, _ in tasks]}")
    if tasks and not MIN_H <= hours <= MAX_H:
        errors.append(f"task hours sum to {hours:g} h, must be {MIN_H:g} to {MAX_H:g} h")

    for key, heading in L["sections"].items():
        if section(body, heading) is None:
            errors.append(f"section '## {heading}' is missing")
    abgabe_text = section(body, L["sections"]["Abgabe"]) or ""
    for what, pattern in L["deliverables"].items():
        if abgabe_text and not re.search(pattern, abgabe_text):
            errors.append(f"section '{L['sections']['Abgabe']}' does not name the {what} deliverable")
    bewertung = section(body, L["sections"]["Bewertung"])
    if bewertung is not None:
        total, rows = table_sum(bewertung, L["sum"])
        if rows == 0:
            errors.append("Bewertung has no points table")
        else:
            try:
                expected = int(meta.get("punkte") or 100)
            except ValueError:
                expected = None
                errors.append(f"frontmatter punkte: '{meta.get('punkte')}' is not a whole number")
            if expected is not None and total != expected:
                errors.append(f"Bewertung table sums to {total}, must be {expected} (frontmatter 'punkte')")

    if "—" in text:
        errors.append("em dash '—' found (house rule: always -)")
    return errors, meta, lang, hours, body


def unwikilink(body):
    """[[Name]] / [[Name|Alias]] in prose -> *Name* / *Alias*; ![[img]] -> ![](img). Code untouched."""
    def fix(m):
        if m.group(1):
            return f"![]({m.group(2).strip()})"
        return f"*{(m.group(3) or m.group(2)).strip()}*"

    out, last = [], 0
    for c in CODE.finditer(body):
        out.append(WIKILINK.sub(fix, body[last:c.start()]))
        out.append(c.group(0))
        last = c.end()
    out.append(WIKILINK.sub(fix, body[last:]))
    return "".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("homework")
    for key in FACTS:
        ap.add_argument(f"--{key}", help="wins over the frontmatter, the title and the file name")
    ap.add_argument("--var", action="append", default=[], metavar="NAME=value", help="a handout variable's value")
    ap.add_argument("--out", help="the PDF to write, or the folder for it (default: beside the source)")
    ap.add_argument("--pandoc", default=os.environ.get("PANDOC", "pandoc"))
    ap.add_argument("--check", action="store_true", help="only check, do not build")
    args = ap.parse_args()

    src = Path(args.homework).resolve()
    if src.suffix != ".md" or not src.is_file():
        sys.exit(f"ERROR: {src} is not a Markdown file")
    if any("=" not in v for v in args.var):
        sys.exit("ERROR: --var needs NAME=value")

    text = src.read_text(encoding="utf-8")
    errors, meta, lang, hours, body = check(
        src, text, {key: getattr(args, key) for key in FACTS}, dict(v.split("=", 1) for v in args.var))
    if errors:
        for e in errors:
            print(f"  ERROR: {e}")
        sys.exit(f"{len(errors)} error(s), nothing built - fix the Markdown")
    print(f"{src.name}: check ok, {hours:g} h")
    if args.check:
        return

    if not shutil.which(args.pandoc) and not Path(args.pandoc).exists():
        sys.exit("ERROR: pandoc not found. Install it (Arch: pacman -S pandoc-cli) or pass --pandoc PATH")

    L = LANGS[lang]
    title = re.search(r"^# (.+?)\s*$", body, re.M).group(1)
    h = f"{hours:g}".replace(".", ",") if lang == "de" else f"{hours:g}"
    # dates must not break at their hyphens
    title_tex = re.sub(r"(\d{4}-\d{2}-\d{2})", r"\\mbox{\1}", tex_escape(title))
    defs = [
        rf"\def\hwlogo{{{LOGO.as_posix()}}}",
        rf"\def\hwtitle{{{title_tex}}}",
        rf"\def\hwfooter{{{tex_escape(meta['footer'])}}}",
        rf"\def\hwklasse{{{tex_escape(meta['klasse'])}}}",
        rf"\def\hwfach{{{tex_escape(meta['fach'])}}}",
        rf"\def\hwausgabe{{{german_date(meta['ausgabe'])}}}",
        rf"\def\hwabgabe{{{german_date(meta['abgabe'])}}}",
        rf"\def\hwaufwand{{{L['aufwand'].format(h=h)}}}",
        rf"\def\hwki{{{L['ki']}}}",
    ] + [rf"\def\hwl{k}{{{v}}}" for k, v in L["labels"].items()]

    # the '# ' line becomes the title block (\maketitle), the rest is the body
    body = re.sub(r"^# .+\n", "", body, count=1, flags=re.M)
    body = unwikilink(body)
    out = pdf_path(src, args.out)
    resource_path = os.pathsep.join(str(p) for p in image_folders(src))
    with tempfile.TemporaryDirectory() as tmp:
        defs_file = Path(tmp) / "homework-defs.tex"
        defs_file.write_text("\n".join(defs) + "\n", encoding="utf-8")
        body, diagram_errors = render_diagrams(body, tmp)
        if diagram_errors:
            sys.exit("ERROR: " + "\n  ".join(diagram_errors))
        body = box_plain_fences(body, args.pandoc)
        rendered = Path(tmp) / "homework.md"
        rendered.write_text(body, encoding="utf-8")
        cmd = [args.pandoc, str(rendered),
               "--defaults", str(SKILL / "homework-defaults.yaml"),
               "--include-in-header", str(defs_file),
               "--resource-path", resource_path,
               "-M", f"title={title}",
               "-M", f"lang={'en' if lang == 'en' else 'de-AT'}",
               "-o", str(out)]
        run = subprocess.run(cmd, capture_output=True, text=True, cwd=src.parent)
    if run.returncode != 0:
        sys.exit(f"ERROR: pandoc failed\n{run.stderr.strip()}")

    problems = []
    log = [l for l in run.stderr.splitlines() if l.strip()]
    glyphs = sorted(set(re.findall(r"There is no (\S+ \(U\+[0-9A-F]+\))", run.stderr)))
    problems += [f"glyph missing in font, remove it from the source: {g}" for g in glyphs]
    problems += [f"image missing: {l}" for l in log if "Could not fetch resource" in l]
    pdf_text = subprocess.run(["pdftotext", str(out), "-"], capture_output=True, text=True).stdout
    if "@@@" in pdf_text:
        problems.append("'@@@' found in the PDF - a block only the teacher may see reached the sheet")
    if "[[" in pdf_text and "]]" in pdf_text:
        problems.append("'[[' ... ']]' survived into the PDF - check for a wikilink inside a table or link")
    pages = re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(out)], capture_output=True, text=True).stdout)
    print(f"{out.name}: {pages.group(1) if pages else '?'} page(s)")
    for l in log:
        if "Missing character" not in l:
            print(f"  pandoc: {l}")
    for p in problems:
        print(f"  ERROR: {p}")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
