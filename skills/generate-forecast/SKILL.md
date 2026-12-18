---
name: generate-forecast
description: Derive the forecast of a curriculum on a safeLearn instance - the expected course of a school year in lessons, from the curriculum, the length of a lesson and the pace of earlier years - show it to the teacher as a table and write it with set_forecast. Use whenever the user says "erstelle eine Prognose", "Forecast für WMC 4", "leite den Jahresverlauf ab", "übertrage den Forecast", "wie viele Stunden braucht das", or wants the plans of parallel classes filled from one source.
---

# Generate Forecast

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-forecast/`).
> Used as an MCP prompt without installing, read a file of this skill as the resource
> `skill://core/generate-forecast/<path>` of the safeLearn server.

A **forecast** belongs to a curriculum (`get_curriculum`) and says, lesson by lesson, what a class is expected to
do in a school year: per semester an ordered row of lessons, each with entries - a page of the corpus with an
optional note (`up to Step 2`), or a text (`Test 1`) - or none, a lesson kept free as a buffer. It has no dates: the
server lays it onto each course that switches it on, skips holidays and tests, and moves it along when a class is
slower. Deriving it is your work, not the server's: weigh what a lesson can hold against what a page asks.

Write nothing before the teacher has seen the whole forecast and agreed. `set_forecast` replaces both semesters.

## 1. Conventions and the curriculum

1. Call `get_conventions` and read the answer fully. Where it speaks - how tests, buffers or units are named, which
   folders hold the material - it wins over the defaults below.
2. Ask which curriculum (`list_curricula`), then read it with `get_curriculum`: its blocks per semester, the pages
   in order with their kind (`materialKind`: PRES, TECH, EXE, HW, …) and notes, texts and dividers.
3. Read the forecast it may already have (`get_forecast`). If it has one, ask whether to rework it or to start anew.

## 2. The pace: lessons and earlier years

1. Ask which course will use the forecast and read it with `get_course`: its `lessons` give the weekly lessons and,
   from `start` and `end`, the length of one (usually 50 minutes). The number of weekly lessons is the forecast's
   `lessonsPerWeek` (how it is laid out for reading; it changes no lesson).
2. Ask which earlier courses taught the same curriculum - last year's classes, or a parallel class ahead of this
   one. Read their plans with `get_lesson_plan` (closed years are readable): the lessons marked `held` and their
   `entries` show how many lessons a page really took, including continuations (`continued`).
3. Without an earlier plan, estimate per page and say that you did:
   - a presentation (PRES) by its length: read it with `read_file` and count its slides (headings of the slide level,
     or `---` separators); about 8 to 12 slides fill a lesson of 50 minutes, fewer with live coding;
   - an exercise (EXE) or a technique (TECH) by its steps: a short one one lesson, a project-like one two to four;
   - homework (HW) takes no lesson of its own unless it is discussed.
4. Count the lessons of the semester the course has: from `get_lesson_plan` the dated lessons per semester that
   are not `cancelled`. The forecast of a semester should not be longer than that - leave about one lesson in ten
   as buffer.

## 3. Lay it out

Per semester, in the curriculum's order:

- each page in as many consecutive lessons as it needs, with a note that says how far each lesson goes when a page
  takes more than one (`Part 1`, `up to Step 3`);
- two tests per semester unless the conventions or the teacher say otherwise, each a text (`Test 1`) in a lesson of
  its own, with a revision lesson before it;
- buffer lessons without entries, spread so that a test is never the first thing after a buffer;
- texts for what is no page (`Project presentation`), at most 200 characters.

A curriculum item that is a divider ends a topic; it is no lesson.

## 4. Show it and ask

Show the teacher one table per semester: lesson number, teaching week (lesson number divided by the lessons a week,
rounded up), entries with notes. Below it: how many lessons the semester has in the course and how many the forecast
uses, and which estimates came from earlier plans and which from slide counts. Ask for changes and apply them.

## 5. Write it

After the teacher agreed, call `set_forecast` with `curriculumId`, `lessonsPerWeek`, `firstSemester` and
`secondSemester`, each a list of `{ entries: [{ path, note } | { text }] }`, an empty `entries` for a buffer. All or
nothing: a refusal names every refused part (usually a path that names no page - find the right one with
`search_corpus` and send again).

Then tell the teacher:

- the forecast is on the curriculum's page under "Forecast" and can be edited there like a plan;
- each course shows it once it is switched on - on the course's page or the plan's, or with
  `update_course` (`forecast: true`) if they ask you to;
- `get_lesson_plan` of such a course then shows the forecast in the lessons not yet planned and how far the class
  is ahead or behind.

Entries a course already took over from an older forecast stay as they are; "Back to the forecast from here" on the
plan's page brings the new forecast back into lessons not yet held.
