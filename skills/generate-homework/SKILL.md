---
name: generate-homework
description: Build a Hausübung - a programming assignment the pupils do at home, 5 to 8 hours of effort, AI allowed, covering several topics the teacher names - as Markdown and PDF, German unless told otherwise, titled "Hausübung <N> - <KLASSE> - Ausgabe <date> - Abgabe <date>". The pupils hand in code, a technical documentation and proof of execution (unit tests or a screen protocol). Use this whenever the user asks for eine Hausübung, Hausaufgabe, ein Homework, eine Projektaufgabe für zu Hause, "was zum Programmieren über die Ferien / für zwei Wochen", or names a `Hausübung ... .md` file, or wants such a file as PDF again. Not for the three-hour test in class (generate-test), the 20-minute paper test (generate-shorttest) or the live-coding lesson (generate-exercise).
---

# Generate a Hausübung

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-homework/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-homework/<path>` of the safeLearn server.

Two weeks, at home, alone, with AI at hand. The pupil gets one sheet and builds
one project from it, and hands in three things: the code, a technical
documentation, and proof that it runs. The deliverable here is the sheet, as
Markdown (the teacher's editable source) and PDF (what the pupils get).

The hard part is the effort. With AI allowed, a task that used to take eight
hours can take one. The sheet has to stay 5 to 8 hours of real work *with* AI:
design decisions, integration of several topics, tests that prove acceptance
criteria, a documentation that explains why. Typing code is the cheap part.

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
- `<this skill's folder>/Hausübung 1 - 3AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24.md`
  - a complete sheet. Copy its shape, tone and density.
- `<skills folder>/generate-test/Tools.md` - what the pupils have installed;
  `<skills folder>/generate-test/Stoffübersicht.md` - what a year covers at all.

## 2. Whose homework, and what is missing

The teacher's **working folder** is where their material lives on their own computer - for an
instance such as secureLectures the local copy of its Nextcloud share, otherwise wherever they keep
their lessons. Ask for it once if the conversation does not make it clear, and keep using it. Inside it
every skill has by default one project folder, `<working folder>/<skill name>/`; create it when you need it.
Never write outside the working folder.

Look at the class's older Hausübungen - where the conventions put a homework for one
class (Class issues), by default `<working folder>/generate-homework/`. They give the next
running number per class and the teacher's `fach`/`footer` pattern. Look at material
dropped there too. Then ask **in one block**, only what is not already known:

- **Themen** - at least two. Find the matching decks, exercises and handouts - with
  conventions the files of the units, by default in `<working folder>/generate-presentation/`,
  `generate-exercise/`, `generate-handout/` - and name them back, so the teacher confirms what the homework rests on
- **Klasse**, **Nummer** (propose the next one), **Ausgabe** (default today) and
  **Abgabe** (default two weeks later)
- **Fach** line for the info box (e.g. `POSE - Programmieren und Software Engineering`)
- **Ausführungsnachweis**: unit tests, screen protocol or both (propose one
  from the topics)
- **Abgabeweg** (GitHub Classroom, Moodle, ...) - stays a placeholder in the text
- **Sprache** only if the teacher hinted at something other than German;
  **Besonderheiten**: what is explicitly not taught (check the memory, e.g. what
  a class has not seen). The sheet allows only the listed topics, so name the
  obvious out-of-scope features the AI will suggest (lambdas, streams, ...)
  as not allowed, and never require one in a task

Where the course's curriculum holds competences (`get_course` names it, `get_curriculum` with the course's `classId` answers the `competences`
of the line (German Vorlage) its class follows, or of the class's own planning, named in `line`, with their descriptions and the ones each page carries), name those of the pages the
homework rests on and ask which ones it is to assess; each of them needs a task. Name a competence by its `label` (`1.2`); where it has a legal competence (`legalId`, see `legalCompetences`), that one's
`description` is the regulation's sentence and `subjectMatter` its Lehrstoff - the measure of what a task may ask.
Nothing is ticked on a legal competence. Offer to tick them at its page
with `set_competence_ticks` once it stands in the curriculum. Ticks belong to that line: tick only with the teacher's agreement, in the line named by `lineId` when `line.may` says the teacher changes it - with `classId` instead the class is cut loose from its line and planned for itself from then on, so say that first. A competence can be ticked only where the page's block covers it (`covers`; `set_block_competences`).

Do not generate before this is answered.

## 3. Design before writing

Read the material of every topic. Then, in your head or the scratchpad:

1. **One scenario** that needs all topics naturally - a small domain the pupils
   understand without explanation (library, sports club, cinema, garden ...),
   different from the scenarios in the exercises they already did.
2. **Tasks** (3 to 6) that grow the project step by step, the last one is
   documentation and proof of execution. Each topic lands in at least one task.
3. **Effort per task**: estimate for an average pupil of that class *using AI
   sensibly*. Count: understanding the requirement, designing, coding with AI,
   reading and fixing what the AI produced, tests, debugging. The sum must be
   5 to 8 h. If it is under 5, add a requirement that needs a decision
   (validation rules, an edge case, a second view, persistence), not more of the
   same. If it is over 8, cut scope.
4. **Feasibility**: sketch the solution's classes and the critical code paths.
   If a toolchain for the topic is installed, build a throwaway solution in the
   scratchpad for the part you are least sure of. Every acceptance criterion
   must be checkable by a unit test or a screenshot.

## 4. Write the Markdown

Follow the README's layout exactly. Folder and file name come from the conventions: a
homework for one class is a class issue, a reusable one belongs to its unit. By default
the output is, in `<working folder>/generate-homework/`:

```
Hausübung <N> - <KLASSE> - Ausgabe <yyyy-mm-dd> - Abgabe <yyyy-mm-dd> (HW).md
```

- Frontmatter with `lang`, `klasse`, `nummer`, `ausgabe`, `abgabe`, `fach`,
  `footer`, `themen` - the build script reads them, whatever the
  file is called.
- `# ` title: the default name above without `(HW)`, whatever the file is called. For a sheet that
  will be used again, write `%%var CLASS%%`, `%%var DATE%%` and `%%var DUE_DATE%%` instead of
  class and dates; safeLearn and the build script fill them.
- Task headings `## Aufgabe N - Titel (ca. X h)`, each with **Anforderungen**
  and **Akzeptanzkriterien** as `- [ ]` checklist.
- Stoff references as wikilinks `[[<deck name>]]`; never repair one that does
  not resolve here.
- Bewertung table sums to `punkte` from the frontmatter (default 100; scale
  every row and the late penalty when the teacher wants another total).
- House rules: never `—`, German text, English code/comments/identifiers.

English homework (only on request): `lang: en`, title
`Homework <N> - <CLASS> - Issued <date> - Due <date>`, headings `## Task N - Title (approx. X h)`,
`## Framework`, `## Topics`, `## Scenario`, `## Submission`, `## Grading`. A
German sheet is never replaced by an English one; the English one sits next to it.

## 5. Build the PDF

```bash
python3 <this skill's folder>/scripts/build_homework.py "<path to the sheet>" [--out "<file.pdf or folder>"]
```

The script checks the sheet first - class, number, Ausgabe and Abgabe known (from
`--klasse`, `--nummer`, `--ausgabe`, `--abgabe`, else the frontmatter, the title or the
default file name) and not contradicted by the title, Ausgabe before Abgabe, at least two `themen`, the task hours sum to 5 to 8, the
sections Rahmen/Themen/Abgabe/Bewertung exist, the Abgabe section names code,
documentation and proof of execution, the Bewertung table sums to `punkte` (default 100), no `—` -
and stops on errors. Fix the Markdown, never the PDF. It then writes the `.pdf`
next to the source.

Look at the result: `pdftoppm -r 60 -png -f 1 -l 2 "<...>.pdf" <scratchpad>/hue`
and check the info box on page 1, the topic matrix, a code block, the
Bewertung table.

When the teacher edits the Markdown and asks for the PDF again, just rerun the
script.

## 6. Musterlösung, on request

Only when the teacher asks. Follow the README's section "Musterlösung": the
complete project where the conventions (Code) say, by default in
`<working folder>/generate-homework/Hausübung <N> - <KLASSE> - Musterlösung/`,
nothing outside the topics (grep the decks and exercises for every API you are
unsure of), README and `docs/` as a pupil would hand them in. Build and run it
the way the sheet prescribes (or the closest command-line equivalent) and
paste the real output into the proof of execution; never invent output.

Starter code, also only on request: README section "Startcode". Derive it from
the Musterlösung (signatures and Javadoc kept, bodies replaced by `// TODO` and a
placeholder return), compile and run it, then update the sheet: mention the
starter code, take out what it already does, lower the hours accordingly.

## 7. Report back

In a few lines: path of `.md` and `.pdf`, page count, the scenario in one
sentence, the tasks with their hours and the topics each covers, the chosen
proof of execution, and where you are unsure the class has seen the material.
Remind the teacher to replace `<ABGABE-LINK>`.
