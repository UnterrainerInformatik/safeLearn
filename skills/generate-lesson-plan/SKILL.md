---
name: generate-lesson-plan
description: Derive the lesson plan (Stoffplanung) of a curriculum on a safeLearn instance - the expected course of a school year in lessons, from the curriculum, the length of a lesson and the pace of earlier years - show it to the teacher as a table and write it with set_lesson_plan. Use whenever the user says "erstelle eine Stoffplanung", "Stoffplanung für WMC 4", "leite den Jahresverlauf ab", "übertrage die Stoffplanung", "wie viele Stunden braucht das", or wants the lesson logs of parallel classes filled from one source.
---

# Generate Lesson Plan

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-lesson-plan/`).
> Used as an MCP prompt without installing, read a file of this skill as the resource
> `skill://core/generate-lesson-plan/<path>` of the safeLearn server.

Three planning records, by the names the teacher sees: a **curriculum** (Lehrplan), its **lesson plan**
(Stoffplanung) and a course's **lesson log** (Lehrstoff).

A **lesson plan** belongs to a curriculum (`get_curriculum`) and says, lesson by lesson, what a class is expected to
do in a school year: per semester an ordered row of lessons, each with entries - a page of the corpus with an
optional note (`up to Step 2`), or a text (`Test 1`) - or none, a lesson kept free as a buffer. It has no dates: the
server lays it onto the lesson log of each course that shows it, skips holidays and tests, and moves it along when a
class is slower. Deriving it is your work, not the server's: weigh what a lesson can hold against what a page asks.

Write nothing before the teacher has seen the whole lesson plan and agreed. `set_lesson_plan` replaces both
semesters. It takes a curriculum (`curriculumId`), never a course.

## 1. Conventions and the curriculum

1. Call `get_conventions` and read the answer fully. Where it speaks - how tests, buffers or units are named, which
   folders hold the material - it wins over the defaults below.
2. Ask which curriculum (`list_curricula`), then read it with `get_curriculum`: its blocks per semester, the pages
   in order with their kind (`materialKind`: PRES, TECH, EXE, HW, …) and notes, texts and dividers.
3. Read the lesson plan it may already have (`get_lesson_plan`). If it has one, ask whether to rework it or to start
   anew.

## 2. The pace: lessons and earlier years

1. Ask which course will use the lesson plan and read it with `get_course`: its `lessons` give the weekly lessons
   and, from `start` and `end`, the length of one (usually 50 minutes). The number of weekly lessons is the lesson
   plan's `lessonsPerWeek` (how it is laid out for reading; it changes no lesson).
2. Ask which earlier courses taught the same curriculum - last year's classes, or a parallel class ahead of this
   one. Read their lesson logs with `get_lesson_log` (closed years are readable): the lessons marked `held` and their
   `entries` show how many lessons a page really took, including continuations (`continued`).
3. Without an earlier lesson log, estimate per page and say that you did:
   - a presentation (PRES) by its length: read it with `read_file` and count its slides (headings of the slide level,
     or `---` separators); about 8 to 12 slides fill a lesson of 50 minutes, fewer with live coding;
   - an exercise (EXE) or a technique (TECH) by its steps: a short one one lesson, a project-like one two to four;
   - homework (HW) takes no lesson of its own unless it is discussed.
4. Count the lessons of the semester the course has: from `get_lesson_log` the dated lessons per semester that
   are not `cancelled`. The lesson plan of a semester should not be longer than that - leave about one lesson in ten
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
rounded up), entries with notes. Below it: how many lessons the semester has in the course and how many the lesson
plan uses, and which estimates came from earlier lesson logs and which from slide counts. Ask for changes and apply
them.

## 5. Write it

After the teacher agreed, call `set_lesson_plan` with `curriculumId`, `lessonsPerWeek`, `firstSemester` and
`secondSemester`, each a list of `{ entries: [{ path, note } | { text }] }`, an empty `entries` for a buffer. All or
nothing: a refusal names every refused part (usually a path that names no page - find the right one with
`search_corpus` and send again).

Then tell the teacher:

- the lesson plan is on the curriculum's page under "Lesson plan" (Stoffplanung) and can be edited there like a
  lesson log;
- each course shows it once it is switched on - on the course's page or its lesson log's, or with `update_course`
  (`showLessonPlan: true`) if they ask you to;
- `get_lesson_log` of such a course then shows the lesson plan in the lessons not yet planned (`lessonPlan`) and how
  far the class is ahead or behind.

Entries a course already took over from an older lesson plan stay as they are; "Back to the lesson plan from here" on
the lesson log's page brings the new lesson plan back into lessons not yet held.
