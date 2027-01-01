---
name: generate-test
description: Build a WMC test paper (Angabe) for an HTL class - three hours, 100 points, German, written on the pupils' own laptops and handed in via GitHub Classroom. Use this whenever the user asks for einen Test, eine Angabe, eine Schularbeit, eine Prüfung or a test paper about some topic, says things like "bau mir einen Test über X", "Test für die 4AHIF am <Datum>", "wir brauchen eine Angabe zu Y", or names a `Test - <KLASSE> - <Datum> - *.md` file. Also use it to revise, rebalance the points of, or check an existing Angabe. For marking finished submissions rather than writing the paper, this is the wrong skill - use grade-tests.
---

# Generate a WMC Test

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-test/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-test/<path>` of the safeLearn server.

Three hours, 100 points, written in German, code in English. The pupils sit with
their own laptops, the tools are already installed because they did the exercises
on the same machine, the internet is allowed but AI is not, and it is checked
live and by screen recording. Nothing is oral. At the end they push to GitHub
Classroom and the teacher marks the result afterwards.

That setting decides what a good paper looks like: everything a pupil needs has
to be on the paper, because there is nobody to ask and no AI to fill a gap.

In safeLearn the paper is the **handout of an offline test of the category test**:
the teacher creates it in the course with **New offline test**, names this file
as handout A, fills the variables on the test's page and presses **Start** in the
classroom. The module shows the file to the present pupils for the test's minutes,
as a student sees it, and hides it again afterwards. The authority for how the
file is read is `docs-permissions.md` and `docs-exam-module.md` ("Offline Tests")
in the safeLearn repository (`/mnt/data/source/HTL/safeLearn` on Gerald's
machine). When this file and safeLearn disagree, safeLearn wins.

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

## 1. Follow the instruction chain

The vault holds the authority, not this file. Read, in this order:

0. **Whose test is it?** The test material lives in the teacher's working folder -
   the units' files where the conventions say, the start file and intermediate files
   under Working files; the default for all of it is `<working folder>/generate-test/`. The working folder is where their material
   lives on their own computer; ask for it once if it is not clear, and never write
   outside it.
1. The start file, by default `<working folder>/generate-test/Baue-einen-Test-start.md` - the per-test constraints for
   the test currently being built, under "Besonderheiten für diesen Test". This is
   where the topic-specific exclusions live and it changes from test to test.
2. `<this skill's folder>/ANWEISUNGEN.md` - output rules
3. `<this skill's folder>/AUSGANGSLAGE.md` - the exam setting in full
4. `<this skill's folder>/test-template.md` - the template, holding a real, complete
   paper (Android/Compose, seven tasks, ASCII layout sketches). This is the shape to
   copy. `<this skill's folder>/Test - xAHIF - yyyy-mm-dd - content.md` is an
   older Quarkus example of the same structure.
5. `<this skill's folder>/Tools.md` - pick the tools this test needs and name them
   on the paper; `Stoffübersicht.md` for what the year covers at all

Everything under `<this skill's folder>/` is shared by all teachers and by the
`grade-tests` skill - read it, do not edit it for a single test. What is
test-specific belongs in the start file in the teacher's project folder.

`<this skill's folder>/Ablauf.md` is an old draft and is deliberately outdated in places -
it still says AI is allowed, which it is not. Anything newer overrides it. When
the two disagree, the newer instruction wins and it is worth saying so out loud
rather than silently picking one.

## 2. Settle the input before writing a single task

With numbered units the Stoff is the files of the units the test covers: ask which
units, read all their files, and look at the finished tests of the same topic. By
default the material sits directly in `<working folder>/generate-test/` as markdown,
next to the start file and the finished papers. Tell them apart by their names:

| Looks like                         | Is                                    |
| ---------------------------------- | ------------------------------------- |
| `Test - <KLASSE> - <Datum> - *.md` | a finished paper, yours or an earlier one |
| `*-start.md`                       | the teacher's brief for this test     |
| anything else                      | Stoff - material the class had        |

In that default folder the Stoff regularly still holds the previous test's topics, because nobody clears
the folder out. **Always ask which of those files apply to this test** - do not
assume the folder is current. Getting this wrong produces a paper about something
the class has not had.

Ask in one block:

- **Which Stoff files** are in scope (list the ones you found and let the user
  strike out what is stale)
- **Klasse and date** - the module fills them in the heading; a paper for one class also
  carries them in its file name. Before you propose a date, or when the teacher names a
  lesson instead ("the next WMC lesson"), read `get_calendar` for the course: it lists its
  dated lessons with clock times and whether each is cancelled, and the holidays, school
  holidays and days off. Never propose a cancelled lesson or a day off.
- **What must explicitly not appear** - usually already in
  `Baue-einen-Test-start.md`, but confirm it
- **Which exercises** the class did, so you can reference them as permitted
  look-up material

Where the course's curriculum holds competences (`get_course` names it, `get_curriculum` with the course's `classId` answers the `competences`
of the line (German Vorlage) its class follows, or of the class's own planning, named in `line`, with their descriptions and the ones each page carries), name those of the pages in scope
and ask which ones the test is to assess. Every one of them needs a task that lets a student show it, and the
report says which task covers which. Name a competence by its `label` (`1.2`); where it has a legal competence (`legalId`, see `legalCompetences`), that one's
`description` is the regulation's sentence and `subjectMatter` its Lehrstoff - the measure of what a task may ask.
Nothing is ticked on a legal competence. Once the page of the test stands in the curriculum, offer to tick them there
with `set_competence_ticks`. Ticks belong to that line: tick only with the teacher's agreement, in the line named by `lineId` when `line.may` says the teacher changes it - with `classId` instead the class is cut loose from its line and planned for itself from then on, so say that first. A competence can be ticked only where the page's block covers it (`covers`; `set_block_competences`).

Then read the Stoff files that are in scope before designing tasks. A task that
asks for something the material never showed is the single worst failure here,
and it is invisible until the class is already sitting there.

## 3. Shape of the paper

Follow the template. The parts that carry meaning:

**`@@@ teacher` in the first line, and nothing else.** A first-line directive
scopes the whole file and has no closing `@@@`. The class does not get a role or
a time window any more (`@@@ teacher, 4ahif[...]` is the old way): the exam
module shows the handout to the present participants of the started sitting and
to nobody else, so make-ups and a late start just work. A class role in the first
line would let the class read the paper on its own - safeLearn even warns when
such a file is chosen as a handout.

**The heading is `####` and names the test, with class and date as handout
variables**, whatever the file is called:
`#### Test - %%var CLASS%% - %%var DATE%% - Android Jetpack Compose & Navigation 3`.
The module fills `CLASS` (the course's class) and `DATE` (the sitting's day as
`20.04.2026`, a make-up gets its own day). By default the filename is the same string
with the class and date of the first use.
Then a pointer to the general instructions, then `## Name:` for the printed sheet.

**The Rahmenbedingungen block**: which tools and versions, Franklyn plus
`PIN: **%%var FRANKLYN_PIN%%**`, the hand-in line
`Abgabe auf Github Classroom: %%var SUBMISSION_LINK%%`, AI forbidden, internet allowed but no further
prompting, code and comments English, push regularly, duration.

**The tasks**, each `#### (N Punkte) Aufgabe X - Titel`, summing to exactly 100.

**`#### Hinweise & Spielregeln`** - and this is the part that is easy to skip and
should not be. State what is *not* required. The Android paper says state
hoisting, Flows and REST are deliberately out of scope. A pupil who does not read
that spends forty minutes building something nobody asked for.

**`#### Abschließend`** - push your final state, raise your hand when finished.

## 4. Designing the 100 points

Tasks build on each other, which is what makes a test feel like one piece of work
rather than seven riddles. But grading happens per task, so a pupil who botches
task 2 has to still be able to earn points in tasks 4 to 6. Design so that each
task's result is inspectable on its own.

A distribution that works, from the papers that exist:

- **Setup first, cheap** (about 10 points) - project created, dependencies in,
  runs once. It gets everybody moving and it is nearly free.
- **The scaffold next** (about 15) - the structure everything else hangs on.
- **The substance in the middle** (20 to 25 each) - two or three real tasks, the
  hardest one carrying the most.
- **Something small and satisfying near the end** (about 10).
- **Runs, navigates, pushed, last** (about 5) - this rewards finishing properly
  and it is the task that catches the pupil who built everything and pushed
  nothing.

**Describe a UI by drawing it.** For anything with a screen, an ASCII box sketch
says in ten lines what a paragraph says badly:

```
+----------------------------------+
|        [ Icon: Logo, 96dp ]      |
|          HabitTracker            |
|     +----------------------+     |
|     |    Open Tracker      |     |
|     +----------------------+     |
+----------------------------------+
```

Then name the concrete things below it: exact strings in quotes, the typography
role (`headlineLarge`), sizes in dp. "Im Wesentlichen folgendem Layout" gives the
pupils room without giving up what is being graded.

## 5. The solution, and the things you cannot know

Every task needs a solution, and it goes where the class cannot see it: inline in
a `@@@ #variant-private` block, or as a repository link inside `@@@ teacher`.
The handout hides both; the teacher's **Solution** page shows the
`#variant-private` blocks for the next lesson's discussion.

- `#variant-private` is the solution. **Never `#optional`** for a solution -
  every pupil can switch optional blocks on. `#variant-public` is the other side of
  an either-or: a block only the pupils see (a practice version of a task).
- The old markers `#exam`, `#practice`, `#answer` were retired on 2026-11-22
  without aliases. A block still marked `@@@ #exam` is shown to **nobody**, the
  teacher included.
- Several markers take commas: `@@@ #variant-private, #optional`. Without the
  comma it is one unknown marker and the block is gone for everyone.
- Blocks nest like brackets now, and a nested block only narrows. That is also
  the risk: a forgotten inner `@@@` lets the next one close the inner block and
  leaves the outer one open to the end of the file. Close every block; prefer
  flat blocks on a test paper.
- `@@@` lines inside a code fence are text.

**Never invent the Franklyn PIN, the Classroom link or the solution repository
URL.** The teacher creates them per test. PIN and Classroom link are handout
variables (`%%var FRANKLYN_PIN%%`, `%%var SUBMISSION_LINK%%`) the teacher fills
on the test's page in safeLearn - the sitting cannot be started while one is
empty, and a wrong PIN can be corrected during the test. Never put a variable in
backticks: inside code it is not filled and the pupils see nothing. The solution
repository goes in `@@@ teacher` as a placeholder (`<REPO>`) if it is not known.
A plausible-looking wrong link on an exam paper costs the first ten minutes of
the test. Other `%%...%%` comments are Obsidian comments and hidden everywhere -
fine for notes to yourself, never for something the pupils need.

## 6. Output and house rules

Folder and file name come from the conventions: a paper for one class and date is a class
issue, a reusable template belongs to its unit. The default is
`<working folder>/generate-test/Test - <KLASSE> - <yyyy-mm-dd> - <content> (MTST).md`. The Angabe
is German; code, comments and identifiers are English; cross-references are
wikilinks such as `[[EX - Android - Navigation 3]]`; never use `—`, always `-`.
See [[htl-schreibregeln]].

Note that tests use `---` separators and `####` headings freely - the SafeLearn
slide rules do **not** apply here. This is a printed paper, not a deck.

If an English version is ever wanted, the German original stays and the English
is added next to it, never in its place - exam questions have to remain available
in German. See [[htl-pruefungsfragen-zweisprachig]].

This repo is a staging area, not the whole vault. A wikilink such as
`[[General Instructions]]` or `[[EX - Android - Navigation 3]]` can resolve
perfectly well in the target vault while pointing at nothing here. Never "repair"
or drop a wikilink because it does not resolve locally - copy it as it is.

## 7. Check before handing over

```bash
python3 <this skill's folder>/scripts/check_test.py "<path to the Angabe>"
```

It prints the point distribution per task and the total and the handout
variables the teacher has to fill, then reports: points not summing to 100, a
first line other than `@@@ teacher`, `@@@` blocks left open or closed without an
opener, retired or unknown view markers, `#optional` used for a solution, a
variable inside inline code, a missing
`## Name:` or Franklyn, Classroom, push, duration, AI or English-code line, a
heading without class or date, concrete PINs and Classroom tokens
that need confirming, and em dashes.

Errors must be fixed - a paper summing to 95 shifts every grade in the class.

Then build the pupils' PDF, one or several papers at once:

```bash
python3 <this skill's folder>/scripts/build_test_pdf.py "<path to the Angabe>" ["<variant B>"] \
  --var FRANKLYN_PIN=<pin> --var SUBMISSION_LINK=<link> [--var CLASS=4AHIF --var DATE=20.04.2026] [--out "<folder>"]
```

Every handout variable needs a value; `CLASS` and `DATE` are read from a file name that
carries them (`... - 4AHIF - 2026-04-20 ...`), otherwise pass them. Ask the teacher for the
PIN and the link, never invent them. It writes `<same name>.pdf` next to the Markdown (or
to `--out`), cuts out the visibility line and
every `@@@ teacher` / `@@@ #exam` block, refuses to build while a `@@@` block is
left open, and checks the PDF text for leftover `@@@`, `Lösung:` and `[[`. Layout
lives in `<this skill's folder>/test-pdf-header.tex` and `test-pdf-defaults.yaml`
(title, framed Name / Punkte row, page x / y). The PDF is rebuilt from the
Markdown every time - fix the Markdown, never the PDF. Render a page with
`pdftoppm -r 60 -png` and look at it before handing over.

## 8. Report back

Give the point distribution as a table, say which Stoff files you drew on and
which you left out, name the exclusions you wrote into the Hinweise, and list
what the teacher still has to do in safeLearn: New offline test (category test,
180 minutes), this file as handout A, the variables `FRANKLYN_PIN` and
`SUBMISSION_LINK` filled, and the solution repository if it is a placeholder. Flag any task where you are unsure whether the material
actually covers it - that is the one thing that cannot be repaired during the
test.
