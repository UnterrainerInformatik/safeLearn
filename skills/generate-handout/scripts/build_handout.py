#!/usr/bin/env python3
"""Build a handout's PDF from its Markdown source with pandoc + lualatex, then check the PDF for SafeLearn markup and characters that must not survive.

The source may have any name and lie in any folder: what the PDF shows comes from its
front matter (title, subject, lang, footer). The PDF lands beside it, or where --out says.

Diagram fences are rendered to PNG in a temporary folder, so the teacher's folder
stays flat: ```plantuml <caption> needs PLANTUML_JAR or `plantuml` on the PATH,
```mermaid <caption> needs MMDC or `mmdc` (@mermaid-js/mermaid-cli) on the PATH.

Usage: build_handout.py "<handout>.md" [--out FILE-OR-FOLDER] [--pandoc PATH]
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

DEFS = Path(__file__).resolve().parents[1]  # this skill's folder, wherever it is installed


def pdf_path(src, out):
    """Where the PDF of `src` goes: beside it, or to `out`, a .pdf file or a folder."""
    if not out:
        return src.with_suffix(".pdf")
    target = Path(out).resolve()
    if target.suffix.lower() != ".pdf":
        target = target / f"{src.stem}.pdf"
    if not target.parent.is_dir():
        sys.exit(f"ERROR: the folder {target.parent} does not exist")
    return target


def image_folders(src):
    """Where pandoc looks for images: the source's folder, then every `assets/` above it
    (the vault keeps its pictures there, however deep the source lies)."""
    return [src.parent] + [p / "assets" for p in src.parents if (p / "assets").is_dir()]

FORBIDDEN = {
    "##fragment": "SafeLearn fragment marker",
    "##side-by-side": "SafeLearn side-by-side marker",
    "##separator": "SafeLearn separator marker",
    "—": "em dash (house rule: always -)",
    "⏰": "checkpoint clock from the exercise deck",
    "\U0001f449": "pointing hand from the deck",
}


def frontmatter(text):
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        return {}
    fields = {}
    for line in m.group(1).splitlines():
        k, sep, v = line.partition(":")
        if sep and not line.startswith((" ", "\t", "-")):
            fields[k.strip()] = v.strip().strip('"').strip("'")
    return fields


DIAGRAM = re.compile(r"^```(plantuml|mermaid)[ \t]*([^\n]*)\n(.*?)^```[ \t]*$", re.S | re.M)


PLANTUML_DPI = 200          # -Sdpi: pixels / 200 = the size PlantUML meant, in inches
MERMAID_SCALE = 3           # mmdc renders at 96 dpi times this scale
MERMAID_PRINT = 0.8         # mermaid's 16px text at 80 % is about the body text size
TEXT_WIDTH_IN = 17 / 2.54   # A4 minus 2 x 2 cm
MAX_HEIGHT_IN = 18 / 2.54   # leaves room for heading, caption and footer on the page

# Without this, mermaid shrinks every diagram into the 800px default page width,
# so a wide diagram arrives with tiny text. Render at natural size instead.
MERMAID_CONFIG = """{
  "flowchart": {"useMaxWidth": false}, "sequence": {"useMaxWidth": false},
  "class": {"useMaxWidth": false}, "state": {"useMaxWidth": false},
  "er": {"useMaxWidth": false}, "gantt": {"useMaxWidth": false},
  "timeline": {"useMaxWidth": false}, "journey": {"useMaxWidth": false},
  "pie": {"useMaxWidth": false}, "mindmap": {"useMaxWidth": false},
  "gitGraph": {"useMaxWidth": false}, "requirement": {"useMaxWidth": false},
  "quadrantChart": {"useMaxWidth": false}, "xyChart": {"useMaxWidth": false},
  "block": {"useMaxWidth": false}, "architecture": {"useMaxWidth": false}
}"""


def png_size_inches(png, dpi):
    """Size the diagram had at 1:1, read from the PNG header, so it is not blown up."""
    header = png.read_bytes()[16:24]
    return int.from_bytes(header[:4], "big") / dpi, int.from_bytes(header[4:], "big") / dpi


def fit_width(png, dpi):
    """Natural width, shrunk until the diagram fits both the text width and the page height."""
    width, height = png_size_inches(png, dpi)
    factor = min(1.0, TEXT_WIDTH_IN / width, MAX_HEIGHT_IN / height)
    return width * factor


def system_chrome():
    """An installed Chrome or Chromium for mermaid-cli, or None to let puppeteer use its own."""
    if os.environ.get("MMDC_CHROME"):
        return os.environ["MMDC_CHROME"]
    for name in ("google-chrome-stable", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    return None


def plantuml_cmd():
    jar = os.environ.get("PLANTUML_JAR")
    if jar:
        return ["java", "-jar", jar]
    if shutil.which("plantuml"):
        return ["plantuml"]
    return None


def render_diagrams(text, tmp):
    """Replace plantuml/mermaid fences by images rendered into tmp. Returns (text, errors)."""
    errors = []
    count = 0

    def render(m):
        nonlocal count
        count += 1
        kind, caption, body = m.group(1), m.group(2).strip(), m.group(3)
        png = Path(tmp) / f"diagram-{count}.png"
        if kind == "plantuml":
            cmd = plantuml_cmd()
            if not cmd:
                errors.append("plantuml not found: set PLANTUML_JAR or install plantuml")
                return m.group(0)
            if "@start" not in body:
                body = f"@startuml\n{body}@enduml\n"
            puml = png.with_suffix(".puml")
            puml.write_text(body, encoding="utf-8")
            layout = [] if shutil.which("dot") else ["-Playout=smetana"]
            run = subprocess.run(cmd + layout + ["-tpng", f"-Sdpi={PLANTUML_DPI}", str(puml)],
                                 capture_output=True, text=True)
        else:
            mmdc = os.environ.get("MMDC") or shutil.which("mmdc")
            if not mmdc:
                errors.append("mmdc not found: set MMDC or npm install -g @mermaid-js/mermaid-cli")
                return m.group(0)
            mmd = png.with_suffix(".mmd")
            mmd.write_text(body, encoding="utf-8")
            config = Path(tmp) / "mermaid-config.json"
            config.write_text(MERMAID_CONFIG, encoding="utf-8")
            base = [mmdc, "-i", str(mmd), "-o", str(png), "-c", str(config),
                    "-s", str(MERMAID_SCALE), "-b", "white"]
            chrome = system_chrome()
            if chrome:
                # puppeteer's own browser download is often missing; an installed Chrome works too
                puppeteer = Path(tmp) / "puppeteer-config.json"
                puppeteer.write_text(json.dumps({"executablePath": chrome, "args": ["--no-sandbox"]}),
                                     encoding="utf-8")
                base += ["-p", str(puppeteer)]
            run = subprocess.run(base + ["-w", "2400"], capture_output=True, text=True)
            if run.returncode != 0 and "unknown option '-w'" in (run.stderr + run.stdout):
                # mermaid-cli 12 dropped -w; the page width no longer limits the diagram there
                run = subprocess.run(base, capture_output=True, text=True)
        if run.returncode != 0 or not png.exists():
            errors.append(f"{kind} diagram {count} failed to render: {(run.stderr or run.stdout).strip()[:300]}")
            return m.group(0)
        dpi = PLANTUML_DPI if kind == "plantuml" else 96 * MERMAID_SCALE / MERMAID_PRINT
        return f"![{caption}]({png.as_posix()}){{width={fit_width(png, dpi):.2f}in}}"

    return DIAGRAM.sub(render, text), errors


LANG_ALIASES = {"csharp": "cs", "c#": "cs", "sh": "bash", "shell": "bash", "zsh": "bash", "ps1": "powershell"}


def map_fences(text, fix):
    """Call fix(info, body) for every top-level ``` fence and splice in what it returns.
    Walks line by line, so a closing ``` is never mistaken for an opening one."""
    out, lines, i = [], text.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("```"):
            end = next((j for j in range(i + 1, len(lines)) if lines[j].rstrip() == "```"), None)
            if end is not None:
                info, body = line[3:].strip(), "".join(l + "\n" for l in lines[i + 1:end])
                out.append(fix(info, body))
                i = end + 1
                continue
        out.append(line)
        i += 1
    return "\n".join(out)


def box_plain_fences(text, pandoc):
    """pandoc only boxes code in languages it can highlight. Map aliases, and turn
    fences in unknown languages (text, console output) into the same grey box."""
    known = set(subprocess.run([pandoc, "--list-highlight-languages"],
                               capture_output=True, text=True).stdout.split())

    def fix(info, body):
        if info.startswith("{"):  # ```{=latex} and other attribute fences are pandoc's
            return f"```{info}\n{body}```"
        lang = LANG_ALIASES.get(info.lower(), info)
        if lang.lower() in known:
            return f"```{lang}\n{body}```"
        escaped = (body.replace("\\", "\x00").replace("{", "\\{").replace("}", "\\}")
                       .replace("\x00", "\\textbackslash{}"))
        return ("```{=latex}\n\\begin{Shaded}\n\\begin{Highlighting}[]\n"
                f"{escaped}\\end{{Highlighting}}\n\\end{{Shaded}}\n```")

    return map_fences(text, fix)


CODE = re.compile(r"^(```|~~~).*?^\1[ \t]*$|`[^`\n]*`", re.S | re.M)
WIKILINK = re.compile(r"!?\[\[[^\[\]\n]+\]\]")


def leftover_wikilinks(text):
    """Wikilinks in the prose. Code may contain [[ legitimately (nested lists, JVM array names)."""
    return sorted(set(WIKILINK.findall(CODE.sub("", text))))


def tex_escape(s):
    return re.sub(r"([&%$#_{}])", r"\\\1", s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("handout")
    ap.add_argument("--out", help="the PDF to write, or the folder for it (default: beside the source)")
    ap.add_argument("--pandoc", default=os.environ.get("PANDOC", "pandoc"))
    args = ap.parse_args()

    src = Path(args.handout).resolve()
    errors = []
    if src.suffix != ".md" or not src.is_file():
        sys.exit(f"ERROR: {src} is not a Markdown file")
    if not shutil.which(args.pandoc) and not Path(args.pandoc).exists():
        sys.exit("ERROR: pandoc not found. Install it (Arch: pacman -S pandoc-cli) or pass --pandoc PATH")

    text = src.read_text(encoding="utf-8")
    meta = frontmatter(text)
    for key in ("title", "subject", "lang", "footer"):
        if not meta.get(key):
            errors.append(f"frontmatter field '{key}' is missing")
    if errors:
        sys.exit("ERROR: " + "; ".join(errors))
    errors += [f"unresolved wikilink, write the plain title in italics: {w}" for w in leftover_wikilinks(text)]

    defs = [
        rf"\def\handoutlogo{{{(DEFS / 'htl-leonding-logo.png').as_posix()}}}",
        rf"\def\handoutfootertext{{{tex_escape(meta['footer'])}}}",
        rf"\def\handoutsubject{{{tex_escape(meta['subject'])}}}",
    ]
    if meta.get("cover-image"):
        cover = (src.parent / meta["cover-image"]).resolve()
        if not cover.exists():
            sys.exit(f"ERROR: cover-image {cover} does not exist")
        defs.append(rf"\def\handoutcover{{{cover.as_posix()}}}")

    out = pdf_path(src, args.out)
    resource_path = os.pathsep.join(str(p) for p in image_folders(src))
    with tempfile.TemporaryDirectory() as tmp:
        defs_file = Path(tmp) / "handout-defs.tex"
        defs_file.write_text("\n".join(defs) + "\n", encoding="utf-8")
        body, diagram_errors = render_diagrams(text, tmp)
        if diagram_errors:
            sys.exit("ERROR: " + "\n  ".join(diagram_errors))
        body = box_plain_fences(body, args.pandoc)
        rendered = Path(tmp) / src.name
        rendered.write_text(body, encoding="utf-8")
        cmd = [
            args.pandoc, str(rendered),
            "--defaults", str(DEFS / "handout-defaults.yaml"),
            "--include-in-header", str(defs_file),
            "--resource-path", resource_path,
            "-o", str(out),
        ]
        run = subprocess.run(cmd, capture_output=True, text=True, cwd=src.parent)
    log = run.stderr.strip()
    if run.returncode != 0:
        sys.exit(f"ERROR: pandoc failed\n{log}")

    warnings = [l for l in log.splitlines() if l.strip()]
    missing_glyphs = [l for l in warnings if "Missing character" in l]
    glyphs = sorted(set(re.findall(r"There is no (\S+ \(U\+[0-9A-F]+\))", "\n".join(missing_glyphs))))
    missing_images = [l for l in warnings if "Could not fetch resource" in l or "not found" in l]

    pdf_text = subprocess.run(["pdftotext", str(out), "-"], capture_output=True, text=True).stdout
    for needle, what in FORBIDDEN.items():
        if needle in pdf_text:
            errors.append(f"{what}: '{needle}' appears in the PDF")
    errors += [f"glyph missing in font, remove it from the source: {g}" for g in glyphs]
    errors += [f"image missing: {l}" for l in missing_images]

    pages = re.search(r"Pages:\s+(\d+)", subprocess.run(
        ["pdfinfo", str(out)], capture_output=True, text=True).stdout)
    print(f"{out.name}: {pages.group(1) if pages else '?'} page(s)")
    for w in warnings:
        if w not in missing_glyphs and w not in missing_images:
            print(f"  pandoc: {w}")
    for e in errors:
        print(f"  ERROR: {e}")
    print(f"{len(errors)} error(s)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
