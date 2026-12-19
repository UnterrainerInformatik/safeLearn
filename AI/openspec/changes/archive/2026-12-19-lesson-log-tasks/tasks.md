## 1. Data

- [x] 1.1 Migration `049-plan-task-entries.sql`: `plan_entry.task_id`, `task_role` (`handout`|`due`), `task_anchor`; relax the content CHECK for task rows (period required); unique index `(task_id, task_role)`; keep/re-create the closed-year triggers (D1, Migration Plan)
- [x] 1.2 Reading the task sources per course: homework (`held_on`, `homework_handout.visible_from`), project (`held_on`, Vienna day of `first_started_at`, else `planned_start`) (D2)

## 2. Placing and following

- [x] 2.1 `reconcileTasks(db, course, today)`: computed lesson per role (first taking place on/after hand-out day, last taking place on/before due date, within the school year, cancelled passed over, held allowed), anchor comparison, delete orphans and lost hand-out days, no write when nothing differs, skipped in closed years (D2)
- [x] 2.2 Call it at the start of every plan read (teacher page, students' page, MCP read, course page's next lesson) and after the writers of task dates: gradebook column create/update/delete (sheet, dialog, MCP), homework handout set/remove/visible-from, project start/planned start/copy
- [x] 2.3 Unit tests: placement cases of the spec (day without lesson, cancelled, held, beyond the year → Info), follow on date change after a hand move, other role untouched, deletion, handout removed, lesson added later places a missing brick, closed year untouched

## 3. Layout and payload

- [x] 3.1 Lesson entries carry task bricks `{ kind: 'task', role, taskKind, name, dueDate, href }` with the live due date; teacher href to the gradebook column / project page; students' href to the served handout / running group handout, due bricks unlinked (D4)
- [x] 3.2 Info: drop `homework.handedOut/due`, list tasks without a placed row as handed out / due with date; events stay first
- [x] 3.3 Tasks are not material: forecast open-lesson test, unprepared-lesson warning, "holds an entry" checks ignore task rows (D3)
- [x] 3.4 Moves: drag, rotate, push, pull and Undo carry task rows; refuse removing, noting and "Not finished" for task rows on the server; the client offers none of them
- [x] 3.5 Unit tests for 3.1–3.4 (forecast shows through beside a hand-out brick, warning with only a due brick, push carries a task brick, refusals)

## 4. Moving a test

- [x] 4.1 `movable` per sitting in the payload (start window not opened, offline not started, no attempt, teacher may change the course's tests)
- [x] 4.2 Route to move a sitting onto a lesson: offset from the first overlapped lesson's start, window length and duration kept, through `updateSitting`'s rules; exact-times variant for Undo; `409` with reason (D5)
- [x] 4.3 Client: sitting bricks picked up only when movable; slots only on lessons taking place where the moved window closes in the future; in-page confirmation naming test, weekday, date, time; Undo toast; refusal message
- [x] 4.4 Unit tests: offset kept (10:05 in period 4 → 08:05 in period 1), duration and window length kept, gradebook date follows the earliest sitting, refused for open/over/attempts, Undo restores

## 5. Looks

- [x] 5.1 Task brick colour tokens (light/dark), contrast checked over past/now/future/chosen with the planning-bricks validator; tag words for homework, project, due (D7)
- [x] 5.2 Week row boundary in the lesson log (teacher and students, bands, date and Info columns, phone blocks) and in the lesson plan's rows, light and dark (D6)
- [x] 5.3 Measure the boundaries and bricks headless in Firefox against Chromium (static page with the real CSS)
- [x] 5.4 i18n keys in every language file (BabelEdit format): homework, project, handed out, due, due on, move test confirmation, refusals

## 6a. Next lessons and preparedness

- [x] 6a.1 `unprepared`: a lesson showing forecast entries is prepared; remove the `forecast-only` reason (server, client strings, i18n, checks); task rows do not prepare (D8)
- [x] 6a.2 Course page and start page: forecast entries with "Take over" without a warning; heading counts only unprepared lessons
- [x] 6a.3 "Your next lessons" as fluid tiles per day (grid auto-fill, equal width, top-aligned, one per line at 390 px), measured in Chromium and Firefox (D9)
- [x] 6a.4 Unit and browser checks: forecast-only not counted, nothing planned counted, tiles side by side at 1440 and stacked at 390

## 6b. School year dates

- [x] 6b.1 `updateYearDates` with order check, closed-year refusal, out-of-range refusal (counts, extreme dates), semester-flip counts and confirmation, school time off outside removed, holidays filled for gained days, one transaction (D10)
- [x] 6b.2 Route and the year administration's date fields with the second-click confirmation naming what moves
- [x] 6b.3 MCP `update_year`: dates and `confirm`, answer with the moves when unconfirmed, description updated
- [x] 6b.4 Unit tests: boundary 2027-02-06 → 2027-02-22 flips one column, unconfirmed saves nothing, end before a sitting refused, out of order refused, closed year refused, lesson log semester headings and lesson plan dates follow
- [x] 6b.5 After deploy: ask Gerald, then correct 2026/27's summer start on htl.dev to 2027-02-22 (through the page or MCP)

## 6. MCP

- [x] 6.1 `get_lesson_log`: task entries per lesson, tasks without a lesson per week instead of homework
- [x] 6.2 `set_lesson_log`: task entries named by task and role; moving between named lessons allowed; refuse leaving a task in no lesson or naming an unknown one, all or nothing; descriptions updated
- [x] 6.3 Unit tests for 6.1 and 6.2

## 7. Checks and docs

- [x] 7.1 Browser checks of the lesson log: hand-out and due bricks on teacher and students' page, dragging a due brick keeps the gradebook date, date change re-places it, moving a test with confirmation and Undo, week boundaries present; run the affected groups only
- [x] 7.2 `docs-exam-module.md` (task bricks, moving a test, week boundaries) and `AI/architecture.md` (reconcile, migration 049)
- [x] 7.3 Show Gerald screenshots (light, dark, 1440, 390, students' page) before committing, since the look is a matter of taste
- [x] 7.4 Ask Gerald before the full `npm test`
- [x] 7.5 Commit, push, merge into secureLectures and push; check that a deploy run starts for HEAD
