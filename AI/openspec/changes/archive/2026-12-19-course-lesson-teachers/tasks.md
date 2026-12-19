## 0. Precondition

- [x] 0.1 `git fetch` and check the state against origin (the backlog entry in `AI/open-proposals.md` goes at archive, as usual)

## 1. Schema

- [x] 1.1 `exam/migrations/050-lesson-teachers.sql` with `-- foreign_keys: off` (D1): `course_lesson` rebuilt as one row per course, weekday and period with `label`; new `course_lesson_teacher` with the composite foreign key and the username index; rows copied with the merged label (D2); closed-year triggers for both tables created after the copy; header comment in the style of 043/049
- [x] 1.2 Migration check: a database at 049 with a cell of two teachers and two labels (`POSE`, `SYP`), a cell of two teachers with labels too long to join, a single-teacher cell, and a lesson in a closed year migrates to one lesson per cell with all teachers, labels `POSE / SYP` and the first by username, and the closed year's rows intact

## 2. Server

- [x] 2.1 `exam/classes.js` (D3, D4): `courseLessons` over the join, same per-teacher shape; `courseLessonCells` and `withMineCells`; `checkedLessons` with `teachers` (non-empty, distinct, lowercased, in `class_teacher` or already on the stored cell; omitted → stored teachers, else the caller if entered, else refused naming weekday and period) and the new i18n errors; `setCourseLessons(db, courseId, lessons, periods, { caller })` replaces the course's lessons in configured periods; `setCourseLesson(db, courseId, weekday, period, value | null, periods)` for one cell; closed year refused
- [x] 2.2 `exam/classes.js` (D5): `removableLessons` answers the teacher rows with label and whether the cell empties; `removeTeacher` deletes the teacher rows and the cells left empty in open years
- [x] 2.3 `exam/undo.js`: `withoutTeacher` restores cell (`INSERT OR IGNORE` with the old label) and teacher row, skipping a course deleted since; new `withLessonChange` snapshots and restores one cell with its teachers
- [x] 2.4 `exam/home.js`: `lessonsAhead` reads `course_lesson_teacher` for the username; check `myPlanCourses` in `exam/routes-plan.js` still joins correctly
- [x] 2.5 `exam/routes-classes.js` (D6): `PUT` and `DELETE /api/courses/:id/lessons/:weekday/:period` with `offerUndo`; `GET /api/courses/:id` returns `lessons` as cells with `mine` and `classTeachers`; the whole-set `PUT /api/courses/:id/lessons` removed
- [x] 2.6 i18n (`i18n/de.json`, `i18n/en.json`, BabelEdit format): errors `exam.errors.classes.lessonTeachers` / `lessonTeacherNotInClass`; UI keys of D7; rewritten `exam.timetable.help`

## 3. MCP

- [x] 3.1 `exam/mcp-tools/school-year.js` (D8): `courseWithLessons` answers cells with start/end, `teachers`, `mine`, plus `classTeachers`; `update_course.lessons` items with optional `teachers`; description says the list is the course's; pre-check with course and caller before the binding
- [x] 3.2 `middlewares/mcp/ai-page.js`: the server-instructions line on `update_course` says it replaces the course's lessons, each with its teachers

## 4. Course page

- [x] 4.1 `exam/client/classes.js` `timetableSection` (D7): cell with tick, label field and teacher disclosure (checkboxes from `classTeachers` plus stored teachers not in the class, marked); preselect the session when entered; "Teacher missing" status and no save without a teacher; per-cell `saveOnChange`; refusal restores the cell; `undoNotice` on untick and changed teacher set, undo redraws from a fresh GET; keyboard: Escape closes the list and returns focus; accessible names with teacher, weekday and period
- [x] 4.2 CSS for the cell (chosen names, disclosure list, missing-teacher note) in the exam stylesheet, readable in both themes; check in Firefox headless as well (layout change)

## 5. Tests

- [x] 5.1 `test/exam-fixtures.js`: helper `enterLessons(db, courseId, username, lessons, periods)`; move every `setCourseLessons(db, course, username, …)` call in `test/*.test.js` to it (classes, undo, home, plan, forecast, calendar, lesson-log-tasks, exam.test.js)
- [x] 5.2 `test/exam-classes.test.js`: two teachers in one lesson count as each one's own; one label per lesson; a colleague's lesson set by another teacher; an admin not entered sets lessons for class teachers but not for themselves; refusal of a teacher outside the class, of an empty teacher list, and keeping a stored teacher no longer in the class; `setCourseLessons` replaces the whole course and keeps unconfigured periods; closed year refused
- [x] 5.3 `test/exam-classes.test.js` / `test/exam-undo.test.js`: removing a class teacher drops them from shared lessons and drops lessons left empty; undo restores both; closed year untouched; `withLessonChange` undo of delete and of a teacher change
- [x] 5.4 `test/exam-home.test.js`: a lesson entered by an admin for `amaier` appears in `amaier`'s next lessons with its warning and not in the admin's
- [x] 5.5 `test/mcp-tools.test.js`: `get_course` cells with teachers and `classTeachers`; `update_course` with and without `teachers` (kept, caller, refused for an admin outside the class), removal of a lesson left out, refusals change nothing
- [x] 5.6 `test/exam.test.js` "a course's timetable" (browser): tick preselects the teacher and saves; add a colleague and undo it; untick and undo; an admin not entered sees no preselection, "Teacher missing", and saves after choosing; label per lesson; keyboard path through the teacher list
- [x] 5.7 Unit tests and the affected browser groups pass; ask Gerald before the full `npm test` (with the number of changes since the last full run)

## 6. Docs and rollout

- [x] 6.1 `AI/architecture.md`: lessons as cell + teachers, the per-cell route, who may set them
- [x] 6.2 Commit, push, merge into secureLectures and push
- [x] 6.3 After deploy on htl.dev: with Gerald, set Monday periods 1, 5 (`1POSEVS`) and 10 of `4ahif · WMC` to the right teachers through the grid; the display name stays
