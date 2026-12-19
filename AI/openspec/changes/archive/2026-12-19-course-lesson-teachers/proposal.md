Source: AI/open-proposals.md — **Stunden eines Kurses für Kolleginnen und Kollegen eintragen** (category "Planung")

## Why

Today a teacher can enter only their **own** lessons of a course: `PUT /courses/:id/lessons` always sets the caller's, and so does `update_course`. Whoever fills in the timetable for colleagues — most often an admin who sees every class — enters the lessons under their own name. On 2026-12-18 on htl.dev, Gerald ticked Monday periods 1, 5 (`1POSEVS`) and 10 in `4ahif · WMC`, a course taught by two colleagues: the lessons stand under his name, he gets their "not prepared" warnings on the start page and the course's page, and the colleagues have no lessons at all.

## What Changes

- **A lesson is a cell with teachers.** A lesson is a course, a weekday and a period, with an optional display name and **one or more teachers** (usually 1, often 2, rarely 3). The display name belongs to the lesson, no longer to one teacher's entry. **BREAKING** for stored data: `course_lesson` (one row per teacher, weekday, period, name) is rebuilt into a lesson and its teachers; existing rows are merged per cell.
- **Every teacher who sees the class sets the teachers of every lesson of its courses**, like curricula ("every teacher may do everything"). The choice is the teachers entered in the class (`class-teachers`); ticking a new lesson preselects oneself. An admin who is not entered in the class may tick and set lessons but cannot choose themselves — exactly the 4ahif case.
- **The grid** shows in every ticked cell the display name field and a multiple choice of the class's teachers; a cell is no longer split into "mine" and "colleagues'". Each change is saved per cell; removing a lesson or changing its teachers offers undo, as elsewhere.
- **Removing a teacher from a class** takes them off its lessons; a lesson left without a teacher goes. Undo brings both back.
- **MCP:** `get_course` returns each lesson once with its teachers; `update_course` takes the course's whole set of lessons, each with optional `teachers` (**BREAKING**: the list is no longer "the caller's lessons" but the course's).
- **Unchanged:** the start page, the course's next lesson and the sitting forms' strong mark count only lessons whose teacher one is; the plan, the calendar and the student's plan name all teachers of a lesson.
- **After deploy (data, not code):** reassign Gerald's three lessons in `4ahif · WMC` to the right teachers through the new grid; the display name `1POSEVS` stays.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `course-timetable`: a lesson has a display name of its own and one or more teachers, set by any teacher who sees the class from the class's teachers; the grid edits a cell's teachers; removing a class teacher removes them from lessons and drops lessons left without a teacher.
- `mcp-school-year-tools`: "A course's lessons over MCP" returns each lesson with its teachers and replaces the course's lessons as a whole, each with its teachers.

## Impact

- `exam/migrations/050-lesson-teachers.sql` (new): `course_lesson` rebuilt as one row per course, weekday and period with `label`; new `course_lesson_teacher`; closed-year triggers for both; existing rows merged.
- `exam/classes.js`: `courseLessons` (still answers one row per teacher for its readers), `checkedLessons`, `setCourseLessons` → per course and per cell, `removeTeacher`/`removableLessons`, `getCourse`.
- `exam/undo.js`: `withoutTeacher` restores lessons and their teacher rows; new `withLessonChange` for a cell.
- `exam/routes-classes.js`: `PUT /courses/:id/lessons/:weekday/:period` (new, with undo); `GET /courses/:id` adds the class's teachers for the choice; the old whole-set `PUT /courses/:id/lessons` goes.
- `exam/home.js`, `exam/routes-plan.js`, `exam/plan.js`, `exam/calendar.js`, `exam/routes-calendar.js`, `exam/tests.js`: read the teachers through the new table (most go through `courseLessons` unchanged).
- `exam/mcp-tools/school-year.js`: `get_course`/`update_course` lesson shape and description.
- `exam/client/classes.js` + CSS + i18n (`de.json`, `en.json`): the grid cell with the teacher choice.
- Tests: `test/exam-classes.test.js`, `test/exam-undo.test.js`, `test/mcp-tools.test.js`, the migration test, the browser group of the course page; fixtures calling `setCourseLessons(db, course, username, …)` move to a helper.
