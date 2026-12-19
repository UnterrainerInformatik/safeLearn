## Context

Migration 043 stores lessons as `course_lesson (course_id, username, weekday, period, label)` with that whole tuple minus `label` as key: one row per teacher, the display name per row. Everything writes through `setCourseLessons(db, courseId, username, lessons, periods)` in `exam/classes.js`, which replaces one teacher's rows. It is called by `PUT /courses/:id/lessons` (always with the session's username) and by `update_course` (`exam/mcp-tools/school-year.js`).

The readers almost all go through `courseLessons(db, courseId, periods, people)`, which answers **one object per teacher row** `{ weekday, period, username, name, label, title }`: `plan.js` (`columnsOf`, held lessons, `nextLessonOf`), `calendar.js` (dated lessons), `routes-calendar.js`, `tests.js` (sitting forms with `withMine`), `routes-classes.js`/MCP via `getCourse`. Only three read the table directly: `lessonsAhead` in `home.js` (`l.username = ?`), `myPlanCourses` in `routes-plan.js` (join on course and period only), and `removableLessons`/`removeTeacher` in `classes.js` plus its undo `withoutTeacher` in `undo.js`.

The grid (`timetableSection` in `exam/client/classes.js`) sends the session's whole set on every change through one `saveOnChange` on the table; colleagues' entries are a read-only text.

## Goals / Non-Goals

**Goals:**

- A lesson per course, weekday and period, with its display name and 1..n teachers.
- Any teacher who sees the class edits any lesson of its courses; the choice is `class_teacher`.
- Keep the per-teacher reading shape so the plan, calendar, home page and sitting forms need no logic change.
- Per-cell saving with undo in the grid; whole-course replacement over MCP.

**Non-Goals:**

- Recording who entered a lesson, or an audit trail.
- Teachers outside the class (substitutes from the directory). The choice is `class_teacher`; an admin adds a teacher to the class first.
- Splitting a lesson into groups (Group A / Group B). Two teachers in one lesson are just two teachers.
- Changing `get_calendar`'s dated lessons: they stay one per teacher, as today two teachers of one cell already gave two rows.
- Fixing the three lessons on htl.dev in code: that is a manual step after deploy.

## Decisions

### D1 Schema: a lesson and its teachers

Migration `050-lesson-teachers.sql`, `-- foreign_keys: off` because it rebuilds `course_lesson` (as 040/048/049 do):

```sql
CREATE TABLE new_course_lesson (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 5),
  period INTEGER NOT NULL CHECK (period >= 0),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 40),
  PRIMARY KEY (course_id, weekday, period)
);
CREATE TABLE course_lesson_teacher (
  course_id INTEGER NOT NULL,
  weekday INTEGER NOT NULL,
  period INTEGER NOT NULL,
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  PRIMARY KEY (course_id, weekday, period, username),
  FOREIGN KEY (course_id, weekday, period) REFERENCES course_lesson (course_id, weekday, period) ON DELETE CASCADE
);
CREATE INDEX course_lesson_teacher_username ON course_lesson_teacher (username);
```

Copy: one `new_course_lesson` row per distinct `(course_id, weekday, period)` with the merged label (D2), one `course_lesson_teacher` row per old row. Then drop the old table, rename, and create the closed-year triggers of 043 for **both** tables **after** the copy — created before, the insert trigger would refuse the rows of closed years. The teacher table's year is reached through `course_id` like the lesson's; its delete trigger honours `purge_in_progress` like 043's.

*Alternative:* keep one table and repeat the label per teacher row, enforcing equality in code. Rejected: the label then has n copies that can drift, and "a lesson without a teacher" has no representation for the grid's state.

*Alternative:* a surrogate `id` on the lesson. Rejected: the natural key is what every caller addresses (weekday/period), and the undo restores by it.

A lesson without teacher rows is forbidden by the write path (D3), not by the schema; `removeTeacher` deletes such leftovers in the same transaction (D5).

### D2 Merging the label of existing rows

Distinct non-null labels of a cell ordered by username: none → NULL; one → it; several → joined by ` / ` if that fits 40 characters, else the first. Done in SQL with `group_concat` over an ordered subquery plus a `CASE` on the length. The scenario "Two names stored before" pins it. Rows are few (htl.dev: tens), so no performance concern.

### D3 Writing: `setCourseLessons(db, courseId, lessons, periods, { caller })` replaces the course's lessons; `setCourseLesson` sets one cell

`checkedLessons(lessons, periods, { course, caller, db })` validates the whole list first: weekday, period, label as today, plus `teachers`: an array of distinct lowercased usernames, non-empty, each in `class_teacher` of the course's class **or** already a teacher of that stored cell (so an admin's pre-change lessons in a class they are not entered in can be saved unchanged — spec "stays its teacher until somebody changes the lesson"). `teachers` omitted (MCP only): keep the stored cell's teachers, else `[caller]` if the caller is entered in the class, else refuse with `exam.errors.classes.lessonTeachers` naming weekday and period. A refusal throws before any write.

`setCourseLessons` (MCP) deletes the course's lessons in configured periods (a lesson in an unconfigured period stays, as today) and inserts the checked set, in one transaction. `setCourseLesson(db, courseId, weekday, period, { label, teachers } | null, periods)` (grid) does the same for one cell; `null` removes it. Both refuse a closed year with `ConflictError` as today.

*Alternative:* keep the grid on a whole-set PUT. Rejected: with everyone editing every lesson, two teachers on the same page would overwrite each other's cells; per cell, only a simultaneous edit of the same cell races, and the last one wins.

### D4 Reading keeps the per-teacher shape

`courseLessons` joins lesson and teacher and still answers one object per (lesson, teacher) with `label`/`title` from the lesson. `withMine` stays. Therefore `plan.js`, `calendar.js`, `routes-calendar.js` and `tests.js` change nothing. A new `courseLessonCells(db, courseId, periods, people)` groups them for the grid and MCP: `{ weekday, period, label, title, teachers: [{ username, name }] }`, and `withMineCells` adds `mine` (caller among teachers). `getCourse` returns `lessons` (flat, as today, for the internal readers) and the route/MCP return the cells.

`lessonsAhead` (`home.js`) reads `course_lesson_teacher` for `username = ?`; `myPlanCourses` keeps joining `course_lesson` (the cell table still has `course_id` and `period`).

### D5 Removing a class teacher

`removableLessons(db, classId, username)` answers the teacher rows of that username in the class's courses of an open year, each with its cell's `label` and whether the cell would be left empty. `removeTeacher` deletes those teacher rows, then the cells of the class's open-year courses that have no teacher left. `withoutTeacher`'s restore re-inserts the cell (`INSERT OR IGNORE` with the old label — a cell entered anew since keeps its own name, as today) and then the teacher row, skipping a course deleted since.

### D6 Routes

- `PUT /api/courses/:id/lessons/:weekday/:period` with `{ label, teachers }`, and `DELETE` on the same path; both through `seen(req, "course", id)` (class scope), both wrapped in `offerUndo` with a new `withLessonChange(db, courseId, weekday, period, change)` in `undo.js` that snapshots the cell and its teachers before and restores them (delete + re-insert) on undo; the undo is offered for every delete and every change of the teacher set (the client shows the notice only for those, see D7), kind `{ kind: "course", id }`. Answer: the course's cells with `mine`.
- `GET /api/courses/:id` adds `classTeachers: [{ username, name }]` (from `listClassTeachers` with the directory) and returns `lessons` as cells.
- The whole-set `PUT /api/courses/:id/lessons` is removed; it had no caller but the grid.

### D7 The grid cell

Each cell: the tick; when ticked, the display-name field (as today) and a disclosure button showing the chosen teachers' short names ("Schraml F., Schraml S.") that opens a list of checkboxes, one per entry of `classTeachers` plus any stored teacher not among them (marked "not in the class"). Ticking preselects the session's username if it is in `classTeachers`. With no teacher chosen the cell shows "Teacher missing" (`role="status"`, text not colour) and is not sent. Each cell saves on its own through `saveOnChange` scoped to the cell, reading `{ label, teachers }`; a refusal restores the cell from the last answer. Unticking and a changed teacher set show `undoNotice` with the token from the answer; undo re-reads the course and redraws the grid. Checkbox accessible name: "<Teacher> – <Weekday>, period <n>". The list closes on Escape and returns focus to its button. New i18n keys in `de.json`/`en.json` (BabelEdit format): `exam.timetable.teachers`, `exam.timetable.teacherFor`, `exam.timetable.teacherMissing`, `exam.timetable.notInClass`, `exam.timetable.removed`, `exam.timetable.teachersChanged`; the help text `exam.timetable.help` is rewritten for "you can enter lessons for colleagues".

### D8 MCP

`get_course` answers the cells with their start/end, `teachers`, `mine`, plus `classTeachers`. `update_course.lessons` items gain `teachers: z.array(z.string()).min(1).optional()`; the description becomes "All lessons of this course, whoever teaches them; a lesson left out is removed. `teachers`: usernames from `classTeachers` of get_course; without it a lesson keeps its teachers, a new one gets you." The pre-check before the binding (refused lessons change nothing) stays, now with the course and caller.

## Risks / Trade-offs

- [An LLM calls `update_course` with only "its" lessons as before and wipes the colleagues'] → The description says it plainly; the server instructions' line in `middlewares/mcp/ai-page.js` ("update_course replaces the teacher's own lessons in a course") is rewritten; `get_course` first is the documented flow. Undo is not available over MCP — accepted, like other MCP writes.
- [Two teachers edit the same cell at the same time] → Last write wins for that cell; the other cells are independent. Acceptable at this scale.
- [The migration's label merge produces a name nobody chose] → Only where teachers had different names for the same cell; the grid shows it and anyone can fix it.
- [Closed-year triggers refuse the migration copy] → Triggers are created after the copy (D1); the migration test runs on a database with a closed year.
- [Fixture churn: ~40 test calls use `setCourseLessons(db, course, username, …)`] → A test helper `enterLessons(db, courseId, username, lessons, periods)` in `test/exam-fixtures.js` maps to the new signature, so the calls change mechanically.

## Migration Plan

1. Deploy with migration 050; it runs on start, rows are merged (D1, D2).
2. On htl.dev, as admin, open `4ahif · WMC` and set Monday periods 1, 5 (`1POSEVS`) and 10 to the right colleagues (Franz/Stefan Schraml) — ask Gerald which period is whose; the display name stays.
3. Rollback: the old table is gone after 050; a rollback needs the pre-deploy backup (`exam-backups/` on babylon5 for secureLectures). The change is otherwise additive in behaviour.
