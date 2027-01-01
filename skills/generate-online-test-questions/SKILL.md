---
name: generate-online-test-questions
description: Write multiple-choice questions for the safeLearn question pool - the short online tests (about 4 questions in 10 minutes) - as one importable Markdown file, every question in German and English, preferably with several correct answers and the number of correct answers stated at the end of the question. Use this whenever the user asks for Testfragen, Online-Testfragen, Quizfragen, Multiple-Choice-Fragen, Fragen für den Fragenpool, safeLearn-Fragen, a Quickie or Online-Test, says things like "mach mir 15 Fragen zu X", "Fragen zum Stoff von heute", or drops material into a `<working folder>/generate-online-test-questions/` folder. Not for the three-hour WMC paper - that is generate-test - and not for the Moodle-XML pool in `moodle-quiz-questions/`.
---

# Generate Online Test Questions

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-online-test-questions/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-online-test-questions/<path>` of the safeLearn server.

The teacher imports the file into safeLearn, and the import is strict: one broken
question refuses the **whole** file, and the teacher has to come back with the
error list. The second risk is quieter: a question that imports fine but is
wrong, ambiguous or guessable costs the pupils a point all-or-nothing. Both are
the job of this skill to prevent.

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

## 1. Load the definition from the server

Call the safeLearn server's tool `get_question_format` at the start of every run and
read the result fully - the pool changes with every import. It is the **source of
truth** for the format, the three types, the hint rule, the writing rules and what
the import refuses, and it ends with the section "Existing categories", the pool's
categories as they are right now (`- <German path> — <English path>`). Where it
contradicts this file, it wins. Save it as `question-import-format.md` where the
conventions keep working files, by default in
`<working folder>/generate-online-test-questions/`, so the local check below can read the
categories.

If the safeLearn server is not connected, say so and ask the teacher to connect it
(or to name a format file they downloaded from the pool's import page). Do not
guess the format.

## 2. Find the material

The teacher's **working folder** is where their material lives on their own computer - for an
instance such as secureLectures the local copy of its Nextcloud share, otherwise wherever they keep
their lessons. Ask for it once if the conversation does not make it clear, and keep using it.
Never write outside the working folder.

Question files are working files: they are imported, not shown to anybody. Where the
conventions name no place for them, the project folder is
`<working folder>/generate-online-test-questions/`, flat. Create it if it does not exist yet.

- **For a unit** the material is the unit, see "Questions for a unit" below.
- **Otherwise material** is whatever lies in the folder (Markdown, decks, PDFs, code) or
  what was pasted into the prompt. Decks and exercises in their places (by
  default the project folders `generate-presentation/` and `generate-exercise/`) are fair
  material when the teacher names the topic - read them, do not copy them. The
  server's corpus is material too: `search_corpus` and `read_file` find and read
  the decks the teacher may see.
- **Earlier output** `Fragen - *.md` in the folder is not material. Read it to
  avoid writing the same questions again on the same topic.
- **Existing categories** come from the format description of step 1. Use them
  whenever one fits, spelled exactly.

### Questions for a unit

Where the conventions lay the question pool out by teaching unit, "Fragen zu JPA (04)",
"Fragen zu allen Quarkus-Einheiten" or a named deck of a unit mean this case. For each
unit asked for - a whole topic means every unit of it that has a category - do the
following, one set of questions per unit:

1. **Category**: take it from the server's list ("Existing categories", or
   `list_categories`) by year, topic and the number `(NN)`, spelled exactly as there in both
   languages. Never invent one for a unit that has one, not even when its title differs
   from the deck's. A unit without a category: say so, propose the path the conventions
   give, and write it only after the teacher agrees.
2. **What is there already**: `list_questions` with the category's id, and `get_question`
   for each, so you know what they ask. The set size is **4 per unit** unless the
   conventions or the teacher say otherwise; write only as many as are missing, on points
   the existing ones do not cover. A full unit gets none - report it, do not add.
3. **Material**: all files of the unit that teach something - presentations, technology
   sheets, exercises - read fully, from the local copy or with `read_file`. Homework,
   projects and tests show what was practised; they are no source of new facts. Spread the
   questions over the files, do not write four about the first deck.
4. **Type**: `multichoiceset` for all of them.
5. **Competences**: where a curriculum holds them, its presentations and technology sheets of the unit name those they carry
   (`get_curriculum`, in the line - German Vorlage - the class follows: pass the course's `classId`), and every online test of the unit assesses them. Ask at least one question on each, by its description;
   where it has a legal competence (`legalId`), that one's `description` and `subjectMatter` say how far the regulation goes.

Several units go into **one** file, one `#` category after the other.

### Questions for a planned online test

"Der Online-Test wartet", "Fragen für den geplanten Test" or an online test with `questions-missing` in
`get_lesson_log` mean this case: the test is planned in a lesson and waits, because its units have no usable question.

1. **Which test**: `get_lesson_log` shows it among the lesson's `entries` or `lessonPlan` with `planned`: its `title` and its `units`,
   each with the category (`categoryId`, `name`) and its number of usable `questions`. With `units-missing` it has no
   units yet: propose them from the presentations before it and set them with `set_planned_setup` after the teacher agrees.
2. **Ask for the scope first**, before you write a single question: which units or parts of them the class really got to
   (the lesson log's `held` and `reachedTo` say how far), what to leave out, and how many questions. As a guide a question takes
   1.5 minutes; the test's duration is in `get_curriculum` (`setup.durationMinutes`, 10 when null).
3. Write them as for a unit, into exactly the categories of the test's units: only questions there reach the test.
4. After the import the test can be created: tell the teacher that "Create now" at the entry in the lesson log does it. An
   entry still shown from the lesson plan is taken over with `set_lesson_log` and its `lessonPlanEntryId`, after the teacher agrees.

## 3. Ask, then generate

One short question block, only for what is missing. Typical gaps:

- **Topic / Stoff** - if neither the folder nor the prompt gives it.
- **Number of questions** - 4 per unit (see above); without units 12, as the pool
  needs several questions per topic for the tests to vary.
- **Schwerpunkte** - focus areas or things to leave out, if the prompt has none.
- **Category** - an existing one from the list, or the new path in both
  languages.
- **Level** - class or year (e.g. 3AHIF), when the material does not make it
  obvious how deep to go.

If the prompt already gives material, topic, count and focus, skip the block and
generate. For units you need none of it: topic, count and category are given.

## 4. Write the questions

Follow the definition. What matters most in practice:

- **Type mix**: mostly `multichoiceset` (roughly three quarters), with 4 to 6
  answers and usually 2 or 3 correct. Vary the number of correct answers across
  the file - 1, 2, 3 and occasionally 4 - so the count itself gives nothing away.
  A question with exactly one correct answer is also a `multichoiceset` with
  the hint `(1 richtige Antwort)` / `(1 correct answer)` - never `multichoice`.
  The definition allows `multichoice` for questions with one answer by nature;
  this repo does not use it (house rule, see `<this skill's folder>/README.md`), so every
  question in the pool has the same type and states its count.
  `truefalse` sparingly for crisp statements.
- **The hint** ends the last paragraph of every `multichoiceset` question text:
  `(2 richtige Antworten)` / `(2 correct answers)`, singular
  `(1 richtige Antwort)` / `(1 correct answer)`. After a closing code block it is
  its own paragraph. Count the `[x]` again after every change.
- **Facts only from the material** or from certain knowledge of the topic. If a
  statement is not certainly true or certainly false, drop it - an ambiguous
  answer is worse than a missing question.
- **Distractors** are typical misconceptions, near misses, confused terms. Same
  length and form as the correct answers; the correct one is not the longest.
  No "alle oben genannten", "keine der Antworten", "beide" - answers are shuffled.
- **One thing per question**, answerable in under a minute. Short code snippets
  in fenced blocks with a language are good questions ("Was gibt dieses Programm
  aus?"); code in answers is inline code.
- **German is the original**, Austrian usage, impersonal ("Welche Aussagen sind
  korrekt?"), never "du" or "Sie". English is a faithful translation with the
  same answers in the same order and the same marks. Code stays identical; only
  comments and prose are translated.
- **Short titles** (`##`): 3 to 8 words, they tell the teacher what the question
  tests.
- No images, links, tables, HTML or headings inside a text. Never `—`, always
  `-` (the only `—` allowed is the separator inside the server's category list,
  which is not part of the output).

## 5. Write the file

Where the conventions keep working files, by default into the project folder. The default
name is `Fragen - <yyyy-mm-dd> - <Thema>.md`, date of generation; for units the topic names
them, e.g. `Fragen - 2026-12-15 - JPA (04), (05).md`. This file has **no**
`#` title of its own - the format requires the front matter in line 1, and its
`#` lines are categories. That is the one exception to "file name and `#` title
are the same string".

The file contains exactly the import format: front matter, categories,
questions. No intro, no notes, no solutions section - everything else breaks
the import. Notes for the teacher go into the chat.

If a file with that name exists (same topic, same day), extend or replace it
only after asking - an imported file must not be re-imported unchanged, and a
changed one would import the old questions twice unless the teacher takes the
first import back.

## 6. Check

```bash
python3 <this skill's folder>/scripts/check_questions.py \
  "<path to the Fragen file>" [--categories "<path to question-import-format.md>"]
```

It checks every refusal rule of the import (front matter, header lines, answer
counts, matching marks, the hint and its number, images, size) and warns about
the writing rules it can see (links, HTML, `—`, "all of the above", "du",
titles too long or short, unknown categories). Fix every ERROR and rerun until
it is clean. Look at every WARN - most are real.

Let the server check the file too: call `check_questions` with the file's text
and its name. It runs the import's own check and preview, stores nothing and
imports nothing, and names the categories it would create. For existing units it must
name **none**: a new category there means a misspelled path.

The import itself stays with the teacher. Call `import_questions` only when the
teacher explicitly asks for it, and only once per file - an imported file must
not be imported again unless that import was taken back (Exams → Question pool →
Import in the browser). The imported questions are marked as not reviewed.

Then reread the file once yourself as a pupil would: is every `[x]` certainly
correct, every `[ ]` certainly wrong, and is any answer guessable from its form
alone?

## 7. Report back

In chat, only: the path, the number of questions per type and per category, any
new category you created, and the statements you left out because you were not
sure. The questions themselves live in the file.
