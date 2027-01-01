---
name: generate-shorttest
description: Build a Kurztest - a 20-minute paper test, two groups (A and B), always 5 tasks of 4 points (20 points), a mix of multiple choice and free questions - as Markdown with solutions, and from it the pupils' PDF (two A4 pages per group, Name and Punkte row, 5 cm writing boxes under free questions). Use this whenever the user asks for einen Kurztest, Quickie, kurzen Test, Mini-Test, Stundenwiederholung auf Papier, "Test für 20 Minuten", "zwei Gruppen", or names a `Kurztest ... (Gruppe A).md` file, or wants such a file as PDF again. Not for the three-hour WMC paper (generate-test) and not for safeLearn online questions (generate-online-test-questions).
---

# Generate a Kurztest

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-shorttest/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-shorttest/<path>` of the safeLearn server.

Twenty minutes, handwritten, two groups so that nobody copies. Five tasks worth
four points each. The deliverable is a pair of Markdown files with solutions (the
teacher's source) and a pair of PDFs (the pupils' sheets).

In safeLearn this is an **offline test of the category short test**: the two
Markdown files are its handouts A and B, exactly as they are. That is why the
files follow safeLearn's block grammar to the letter - see README, "Blöcke" and
"In safeLearn einsetzen". The authority for that grammar is `docs-permissions.md`
and `docs-exam-module.md` ("Offline Tests") in the safeLearn repository
(`/mnt/data/source/HTL/safeLearn` on Gerald's machine); when they and the README
disagree, safeLearn wins and the README gets fixed.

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
- `<this skill's folder>/Kurztest - Beispiel (Gruppe A).md` and `... (Gruppe B).md`
  - a complete pair. Copy its shape, tone and density.
- `<skills folder>/generate-test/Stoffübersicht.md` - what a year covers at all.

## 2. Whose test, and what is missing

The teacher's **working folder** is where their material lives on their own computer - for an
instance such as secureLectures the local copy of its Nextcloud share, otherwise wherever they keep
their lessons. Ask for it once if the conversation does not make it clear, and keep using it. Inside it
every skill has by default one project folder, `<working folder>/<skill name>/`; create it when you need it.
Never write outside the working folder.

Look at the older Kurztests - where the conventions put short tests, by default
`<working folder>/generate-shorttest/` - and at material the teacher dropped there (Stoff, Folien, a start file). Then ask **in one block**, only what is
not already known:

- **Klasse** (e.g. `3BHIF`) and **Datum** - before you propose a date, or when the teacher
  names a lesson instead of a date, read `get_calendar` for the course: its dated lessons say
  which are cancelled, and its entries name the holidays and days off. Never propose either.
- **Nummer** of the Kurztest and the **Fach** string for the title (e.g. `POSE3-OO`)
- **Stoff**: which decks, exercises or chapters. When the teacher names a topic or a
  unit, take the real material - with conventions all files of the unit, by default from
  `<working folder>/generate-presentation/` and `<working folder>/generate-exercise/` - and read it - questions have to rest on what was taught
- **Mix**: default 3 Multiple Choice + 2 free questions; only ask if the teacher
  hinted at something else
- **Besonderheiten**: what is explicitly not covered

Where the course's curriculum holds competences (`get_course` names it, `get_curriculum` with the course's `classId` answers the `competences`
of the line (German Vorlage) its class follows, or of the class's own planning, named in `line`, with their descriptions and the ones each page carries), name those of the pages in scope
and ask which one or two the Kurztest is to assess - five questions do not cover more. Name a competence by its `label` (`1.2`); where it has a legal competence (`legalId`, see `legalCompetences`), that one's
`description` is the regulation's sentence and `subjectMatter` its Lehrstoff - the measure of what a task may ask.
Nothing is ticked on a legal competence. Offer to tick them at its
page with `set_competence_ticks` once it stands in the curriculum. Ticks belong to that line: tick only with the teacher's agreement, in the line named by `lineId` when `line.may` says the teacher changes it - with `classId` instead the class is cut loose from its line and planned for itself from then on, so say that first. A competence can be ticked only where the page's block covers it (`covers`; `set_block_competences`).

Do not generate before this is answered.

## 3. Write the two Markdown files

Follow README.md exactly. Folder and file names come from the conventions: a pair for one
class and date is a class issue, a reusable pair belongs to its unit. The names keep
`(Gruppe A)` / `(Gruppe B)` in front of the kind. The default, both in `<working folder>/generate-shorttest/`:

```
Kurztest <N> aus <Fach> - <KLASSE> - <yyyy-mm-dd> (Gruppe A) (STST).md
Kurztest <N> aus <Fach> - <KLASSE> - <yyyy-mm-dd> (Gruppe B) (STST).md
```

Design Group A first, then B as its twin: same topic, order and kind per task
number, different statements, values, names and code. Two groups have to be equally
hard; do not give B the easy version of the hard topic. Solve every task yourself
before you write the solution: run the code of every output question (Java etc.) if
a toolchain is there, otherwise trace it by hand twice. A wrong key on a printed
test costs more than any other error here.

Solutions go in `@@@ #variant-private` blocks - never `#optional`, which every
pupil can switch on, and never the retired `#exam`, which safeLearn now hides from
everyone. The first line is `@@@ teacher`, nothing else, so the class cannot read
the file before the sitting. Class and date in the `####` title are
`%%var CLASS%%` and `%%var DATE%%`; the module fills them.

Rules from CLAUDE.md apply: never `—`, German for the paper, English for code and
comments, wikilinks as `[[Name]]`, never repair a wikilink that does not resolve
here.

## 4. Build the PDFs

```bash
python3 <this skill's folder>/scripts/build_shorttest_pdf.py \
  "<path to group A>.md" "<path to group B>.md" \
  [--var CLASS=3BHIF --var DATE=19.10.2026] [--out "<folder>"]
```

The script checks the paper first (5 tasks of 4 points, exactly 4 statements per
multiple-choice task with the number of correct answers in the heading, a
`#variant-private` solution block per task, every `@@@` closed, no retired or
unknown view marker, every `%%var%%` with a value, no `—`) and stops on errors.
It renders what safeLearn's handout shows a participant, so the PDF and the
screen never differ. `CLASS` and `DATE` come from the front matter
(`klasse`, `datum`), the title or a file name carrying `- <KLASSE> - <yyyy-mm-dd>`; where
none has them, pass `--var CLASS=... --var DATE=dd.mm.yyyy`. Any other variable the teacher put in needs
`--var NAME=value`. Fix the Markdown,
never the PDF. It then writes `<same name>.pdf` next to the source (or to `--out`), in the fixed
layout (see README), and prints pages and font size. If it reports more than two
pages, shorten the paper (shorter code, fewer words) rather than accepting 3 pages.

The PDF is rebuilt from the Markdown every time. When the teacher edits the
Markdown and asks "mach das PDF neu", just run the script again.

Look at the result: render page 1 and 2 (`pdftoppm -r 60 -png`) and check that
the Name row is framed, points sit at the line ends, the boxes are under the free
questions and nothing is cut off.

## 5. Report back

Say in a few lines: both files and both PDFs with paths, the topics of the five
tasks and which are multiple choice, and any task where you are unsure that the
material really covers it. Remind the teacher that the PDFs carry no solutions and
the Markdown files do, and in one line how to set it up in safeLearn: New offline
test, short test, 20 minutes, handout A and B, every second pupil on B.
