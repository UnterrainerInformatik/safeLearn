---
name: generate-handout
description: Turn a topic's SafeLearn presentation (theory) and its matching exercise (practice) into a PDF handout in the layout of unit02_essentials.pdf - title page, table of contents, one chapter per deck section, every slide bullet written out as prose, every diagram reused and explained, references after each chapter. Built with pandoc + lualatex. Use this whenever the user asks for ein Handout, ein Skriptum, eine Lernunterlage, ein PDF zum Nachlesen, "das Ganze als PDF", "zum Durchlesen für die Schüler", or names a `Handout - *.md` / `Handout - *.pdf` file. Not for building the slides themselves (generate-presentation) or the live-coding lesson (generate-exercise).
---

# Generate a Handout

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-handout/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-handout/<path>` of the safeLearn server.

A handout is what a pupil reads the evening before the test, alone, with nobody
talking. The deck was built to be *spoken over*; its bullets are cues for the
teacher. The handout has to carry what the teacher would have said. That is the
whole job: turn cues into sentences, keep the structure the class already knows,
and make every picture explain itself.

## Where files go

The instance decides where teaching material lies and what it is called, not this skill. Before you look for or
write any file, call the safeLearn server's tool `get_conventions` and read the answer fully.

- **Where the conventions speak, they win** over every folder and file name in this skill and its other files - for
  what you read (earlier decks, the matching exercise, the material of a test) as well as for what you write. They
  speak under the headings Material, Class issues, Code, Question pool and Working files; for a part they leave out,
  the default here applies.
- **No conventions** (`null`), or no safeLearn server connected: use the defaults. Every folder like
  `<working folder>/<skill name>/` and every file name pattern in this skill is such a **default**, also in examples.
- **Teaching units**: where the conventions number units, a unit's material is every file with its topic and number -
  read all of it. A new file of an existing unit takes that unit's number; for a new unit propose the next free
  number and ask.
- **Names and links**: the default name of a page is `(<position>) <Title> (<KIND>).md`. Before you write a page, follow
  `<skills folder>/generate-presentation/names-and-links.md` (or the resource of that name): it states the kinds, and what
  to do with the existing links when the file name is already taken in another folder.
- **Before you write, show the teacher the full target path.** Never write outside the teacher's working folder.

## 1. Load the definitions

- `<this skill's folder>/README.md` - the rules. **Source of truth**: where it
  says something different from this file, the README wins.
- `<this skill's folder>/unit02_essentials.pdf` - the look to reproduce. The
  layout is already translated into `handout-header.tex` and
  `handout-defaults.yaml` next to it; change those, not this file, when the look
  has to change.
- `<skills folder>/generate-presentation/presentation.md` - the SafeLearn markup, so you
  know what to strip.

## 2. Check the input before anything else

Establish the teacher's working folder as usual. Then the topic.

**With numbered units** (conventions, Material): the input is the unit. Theory is every
presentation of that topic and number, practice every exercise of it, with the final code
where the section Code says. Several presentations become one handout in the order the
conventions or the class's plan give them; say which files you take and let the teacher
strike some out. A unit without an exercise gives a handout without a practice part, if
the teacher agrees.

**By default**:

- Theory: `<working folder>/generate-presentation/(<position>) <Thema> (PRES).md`
- Practice: `<working folder>/generate-exercise/(<position>) <Thema> (EXE).md` and its `final-code/`
  (older files: `<Thema>.md` and `Ex - <Thema>.md`)

Here the two topics must be **the same string**. The user may name either file, or
just the topic; derive the other one from it.

Stop with an error message, and generate nothing, when:

- the named file is not a presentation or an exercise deck - a
  `slide-set - *.md` outline, a `Test - ...`, a `Beurteilung - ...`, a thesis, any
  other file. Say what it is and that only presentations with their exercise
  can become handouts;
- (default layout) the counterpart does not exist. List the files in the other folder whose name
  is *close* (e.g. `(01) Java Basics (PRES).md` vs `(01) Java Foundations (EXE).md`) so the user
  can rename one, but do **not** pair them yourself - a near-match is exactly the
  case the rule is there to catch.

Then ask, in one block, only what is not already known:

- **subject** - the subject line on the cover, e.g.
  `IF.05.11 Object Oriented Programming and Software Development`
- **footer** - the course line on every page, e.g. `POSE-OO-3 - Java Stream API`
- **cover image** - optional; a file beside the handout's source

If earlier handouts exist (default name `* (HAND).md`, older ones `Handout - *.md`), take subject and footer
pattern from their frontmatter and only confirm.

## 3. Structure

```
Title page        title = <Thema>, cover image, subject
Table of contents chapters only
Theory            one chapter (#) per ## section of the presentation, same order,
                  same titles (emoji removed)
Practice          one chapter (#) per ## step of the exercise, same order
```

- **The outline is the deck's.** The pupil has to find slide 14 in chapter 3
  where they expect it. Do not merge, split or reorder sections. Slides (`###`)
  inside a section become `##` sections inside the chapter.
- **Leave out what only works in a room:** the `Questions ?` slide and its
  image, the deck's closing `References` slide (its links are distributed per
  chapter, see below), agenda slides that the TOC replaces, `⏰` checkpoints,
  "help your neighbour" instructions, timing budgets.
- **Practice chapters** describe what is built and why, with the code from
  the exercise deck. The expected output blocks stay: a pupil reading at home
  checks their own run against them. Where the deck says "type this", the
  handout says what the code does; `<STARTER-REPO-URL>` stays as it is.

## 4. Writing the text

- **Every bullet becomes prose.** A bullet like "`sorted`: stateful" becomes a
  sentence that says what stateful means here and why it matters. Keep the
  deck's facts, add the explanation the teacher would have given; do not add new
  topics.
- **Every diagram and image stays and gets explained.** Keep PlantUML and
  Mermaid as fenced blocks with a caption after the language:
  ` ```plantuml Aufbau einer Stream-Pipeline `. The build script renders them.
  Obsidian embeds `![[file.png]]` become `![Caption](file.png)`; the build
  looks them up beside the source and in every `assets/` folder above it. After each
  figure, a paragraph walks through it: what the boxes are, what the arrows
  mean, what the reader should take away.
- **Code blocks stay as in the deck**, always with a language tag (`java`,
  `text`, `bash`, ...) - untagged blocks lose the grey box.
- **References after every chapter**, as a `## References` (or
  `## Referenzen`) section. Take the links from the deck and the exercise and
  attach each to the chapter it belongs to. Do not invent URLs.
- **Language** is the deck's language; code, comments and identifiers stay
  English. House rules apply: never `—`, always `-`.
- **No emoji anywhere** - the PDF fonts have no glyphs for them and the build
  fails on them. Drop them from headings, turn 👉 bullets into sentences.
- **Wikilinks** do not work in a PDF. `[[Ex - Java Foundations]]` becomes the
  plain title in italics: *Ex - Java Foundations*.

## 5. Build

Write the source where the conventions say; by default as
`<working folder>/generate-handout/(<position>) <Thema> (HAND).md`. It has this frontmatter:

```yaml
---
title: "<Thema>"
subject: "IF.05.11 Object Oriented Programming and Software Development"
lang: en            # de-AT for a German deck
footer: "POSE-OO-3 - <Thema>"
cover-image: java.png   # optional
---
```

`lang` switches the fixed words: *Chapter/Kapitel*, *Page/Seite*, *Table of
Contents/Inhaltsverzeichnis*, *Figure/Abbildung*. Do not use pandoc's
`subtitle`; pandoc glues it onto the title.

Then build:

```bash
python3 <this skill's folder>/scripts/build_handout.py "<path to the source>" [--out "<file.pdf or folder>"]
```

It renders the diagrams into a temporary folder, runs pandoc with
`<this skill's folder>/handout-defaults.yaml`, writes the PDF under
the source's name next to it (or to `--out`) and checks the PDF text for leftover SafeLearn markers,
em dashes, `⏰`, `👉`, glyphs the font does not have and images it
could not find, and the prose (not the code) for leftover wikilinks - so `[[`
in code such as `[[Ljava.lang.String;` or a printed nested list is fine and
needs no workaround. Every error must be fixed in the `.md` and the build rerun.

Requirements: `pandoc`, `lualatex`, the Noto Serif and Noto Sans Mono fonts
(plus Noto Sans Symbols 1/2, Noto Sans CJK JP and DejaVu Sans Mono as fallbacks for
symbols and CJK text),
`pdftotext`/`pdfinfo`. For diagrams: PlantUML (`plantuml` on the PATH or
`PLANTUML_JAR=/path/plantuml.jar`; without Graphviz it uses PlantUML's built-in
layout) and for Mermaid `mmdc` (`@mermaid-js/mermaid-cli`, or `MMDC=/path`). A
missing tool is an error the script names; tell the user how to install it
rather than dropping the diagrams.

## 6. Look at it

Render a few pages and actually look at them:

```bash
pdftoppm -r 50 -png -f 1 -l 4 "<the PDF>" <scratchpad>/page
```

Check: cover, TOC matches the deck's sections, a chapter with a diagram (sized
sensibly, caption, explanation after it), a long code block breaking cleanly.

## 7. Report back

Say where the source (`.md`) and the PDF landed, the page count, how the
chapters map to the deck and the exercise, and anything you left out or could
not render. The `.md` stays next to the PDF: it is the editable source, and a
teacher who fixes a sentence reruns the build instead of asking for a new
handout.
