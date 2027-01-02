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

A **lesson plan** belongs to a curriculum (`get_curriculum`), which can hold any number of them under names unique
within it (`WMC 4`, `WMC 4 – Maier`). Each course chooses one of its curriculum's lesson plans, or none. A lesson
plan says, lesson by lesson, what a class is expected to do in a school year: per semester an ordered row of lessons, each with entries - a page of the corpus with an
optional note (`up to Step 2`), or a text (`Test 1`) - or none, a lesson kept free as a buffer. It has no dates: the
server lays it onto the lesson log of each course that chose it, skips holidays and tests, and moves it along when a
class is slower. Deriving it is your work, not the server's: weigh what a lesson can hold against what a page asks.

Write nothing before the teacher has seen the whole lesson plan and agreed. `set_lesson_plan` either creates a new
lesson plan (`curriculumId` and `name`) or overwrites one (`lessonPlanId`), replacing both semesters. It never takes
a course.

## 1. Conventions and the curriculum

1. Call `get_conventions` and read the answer fully. Where it speaks - how tests, buffers or units are named, which
   folders hold the material - it wins over the defaults below.
2. Ask which curriculum (`list_curricula`), then read it with `get_curriculum`: its blocks per semester, the pages
   in order with their kind (`materialKind`: PRES, TECH, EXE, HW, …) and notes, texts, dividers and online tests.
   **Graded work** - a page of kind HW, STST, MTST or PROJ, or an online test - carries `graded`, its settings
   (`setup`) and what is still missing (`readiness`).
   A page and an online test stand in their block as part of the standard or as an **offer** (`offered: true`, German
   Angebot - e.g. a colleague's own slides beside the school's), and `used` says whether the line shown counts it; when
   not, `reason` says why (`notTaken`: an offer the line does not take, `left`: a page of the standard it leaves out).
   Plan what is `used`. An item with `used: false` is not planned matter: do not lay it out and do not tell it as
   missing or not planned, unless the teacher asks for it - it then stands in the plan as any page, and creates no
   graded work in a class whose line does not use it.
   Competences belong to a line (German Vorlage) of the curriculum, not to the curriculum: the answer shows those of its default line and names it in `line`; ask the teacher whether the plan is for another line (`list_lines`, then `lineId`) or for one class (`classId`).
   Where that line holds `competences`, each block names those it covers (`covers`) and each item those it carries. Keep the pages of one competence ahead of the graded
   work that assesses it, and tell the teacher of a competence of the semester that no graded work carries.
   Competences stand under the curriculum's `legalCompetences` (the regulation's own, a reference without ticks): name a
   competence by its `label` (`1.2`), and tell the teacher of a legal competence of the semester that has no competence yet.
3. List the curriculum's lesson plans (`list_lesson_plans` with its `curriculumId`): each with its name, its
   lessons per semester and the courses that chose it. Ask the teacher: **a new lesson plan** - under which name? -
   or **overwrite** one of them - which? Overwriting changes what every course that chose it shows; name those
   courses. To rework an existing one, read it with `get_lesson_plan` and its `lessonPlanId`.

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
- two tests per semester unless the conventions or the teacher say otherwise, each in as many lessons in a row as its
  duration (`setup.durationMinutes`) needs, with a revision lesson before it. A test is its page (MTST, STST) from the curriculum; only
  a test the curriculum has no page for is a text (`Test 1`);
- graded work as its curriculum item, never as a text: a homework (HW) in the lesson it is handed out in, a project
  (PROJ) in the lesson it starts in, an online test as `{ itemId }` in the lesson after the last of its units. A class
  that takes such a lesson over gets the homework, test or project created. Each stands in the plan once as graded
  work; a later entry of the same page is only its discussion;
- an online test for a topic the curriculum has none for: propose it with its units - the question categories of the
  topic's presentations (`list_categories`) - and add it to the curriculum with `set_curriculum` only after the teacher agrees.
  `set_curriculum` writes the whole curriculum: send every item with the `offered` it was read with. A page or online
  test you add is part of the standard, and so counts for every course of the block, unless you send `offered: true`:
  ask the teacher which it is - as an offer it counts for a course only once its class's line takes it (`set_line_pages`);
- buffer lessons without entries, spread so that a test is never the first thing after a buffer;
- texts for what is no page (`Project presentation`), at most 200 characters.

A curriculum item that is a divider ends a topic; it is no lesson.

## 4. Show it and ask

Show the teacher one table per semester: lesson number, teaching week (lesson number divided by the lessons a week,
rounded up), entries with notes, graded work marked with its type. Below it: the graded work whose `readiness` is not
`ready` with what is missing (an empty file, no duration, an online test without units or questions) - offer to settle
settings with `set_planned_setup`, which holds for every class of the curriculum; how many lessons the semester has in the course and how many the lesson
plan uses, and which estimates came from earlier lesson logs and which from slide counts. Ask for changes and apply
them.

## 5. Write it

After the teacher agreed, call `set_lesson_plan` with `curriculumId` and `name` for a new lesson plan, or with
`lessonPlanId` to overwrite the one the teacher named - never both - and `lessonsPerWeek`, `firstSemester` and
`secondSemester`, each a list of `{ entries: [{ path, note } | { text } | { itemId }] }`, an empty `entries` for a buffer. All or
nothing: a refusal names every refused part (usually a path that names no page - find the right one with
`search_corpus` and send again).

Then tell the teacher:

- the lesson plan is listed on the curriculum's page under "Lesson plans" (Stoffplanungen) and can be edited, copied,
  renamed and deleted on its own page;
- a course shows it once it is chosen for the course - on the course's page or its lesson log's. Offer to choose a
  new lesson plan for the teacher's course right away with `update_course` (`lessonPlanId`: the id the answer of
  `set_lesson_plan` carries), and do it if they agree;
- `get_lesson_log` of such a course then shows the lesson plan in the lessons not yet planned (`lessonPlan`) and how
  far the class is ahead or behind.

Entries a course already took over from an older lesson plan stay as they are; "Back to the lesson plan from here" on
the lesson log's page brings the new lesson plan back into lessons not yet held.
