## Context

The lesson log stores its content as `plan_entry` rows on dates and periods (`045-curriculum-and-plan.sql`), moved by `exam/plan-moves.js` (rotate, push, pull) and laid out by `exam/plan.js`, which also derives what nobody types: the sittings of the course's tests (`sittingsOf`, placed into cells by clock overlap) and the homework (`homeworkOfCourse`, only in the week's Info as `homework.handedOut` / `homework.due`). Projects are not read at all. The sources of the task dates:

- homework: `assessment` (kind `homework`, `held_on` = due date) and `homework_handout.visible_from`;
- project: `assessment` (kind `project`, `held_on` = due date) and the project row's `first_started_at` (timestamp) / `planned_start` (date);
- sittings: `sitting.opens_at` / `closes_at` / duration, changed through `exam/tests.js` `updateSitting` (scheduled sittings) and `rescheduleSitting` (over ones).

All of these tables carry the closed-year triggers of `010-year-change.sql`. See proposal.md for the why.

## Goals / Non-Goals

**Goals:**
- Task bricks that behave exactly like entries for every move (drag, push, pull, week/lesson drag, Undo, MCP write) without a second code path for moving.
- Follow-the-date semantics that hold no matter which writer changed the date (gradebook sheet, column dialog, project page, MCP tools, copying, year change).
- Moving a test by its brick through the existing sitting rules.

**Non-Goals:**
- Tasks in the lesson plan (forecast) page: it belongs to a curriculum, not to a course.
- Online-test or offline-test due dates other than their sittings; tests get no hand-out or due bricks.
- Moving a sitting that is over (that stays `rescheduleSitting` on the test's page, with its attempt deletion and admin rule).

## Decisions

### D1 Task bricks are stored `plan_entry` rows, linked to their task

A migration adds to `plan_entry`: `task_id` (the `assessment` id, no foreign key, like `item_id`), `task_role` (`handout` | `due`), `task_anchor` (the ISO date the brick was placed from). A task row has neither `path` nor `text` (CHECK relaxed to `path IS NOT NULL OR text IS NOT NULL OR task_id IS NOT NULL`), always a period, and a unique index on `(task_id, task_role)`.

Because they are ordinary rows, `rotate`/`push`/`pull`, the drag endpoints, Undo snapshots and `set_lesson_log` move them with no new logic; only creation, removal, notes and "Not finished" must refuse them.

*Alternative:* derive the bricks on every read and store only a hand-made offset. Rejected: every move path (rotate across columns, week drags, push/pull, MCP replace lists) would need to know about a second kind of content and keep offsets consistent; storing them makes them first-class entries for free.

### D2 Reconcile by anchor, on read and after writes

`reconcileTasks(db, course, today)` computes, for each homework and project of the course, the wanted source date per role (hand-out: `visible_from`, or Vienna day of `first_started_at`, else `planned_start`; due: `held_on`) and compares with the stored rows:

- no wanted date → delete the row;
- no row, or `task_anchor` ≠ wanted date → delete the row and insert it on the computed lesson (first lesson taking place on/after the hand-out day; last lesson taking place on/before the due date; within the course's school year) as last position, `task_anchor` = wanted date; no lesson → no row (the layout then names it in Info);
- rows whose `task_id` no longer is a homework/project of the course → delete.

It runs in one transaction at the start of each plan read (teacher page, students' page, MCP read, course page's next lesson) and at the end of the writers that change a task's dates (gradebook column create/update/delete, homework handout set/remove/visible-from, project start/planned start/copy), only in open years. Running on read makes every writer correct even if one is missed; running after writes keeps Undo snapshots and MCP answers consistent.

The anchor encodes "follow always" (Gerald's decision): a hand-moved row keeps its anchor, so it stays until the source date differs from the anchor, then it is re-placed. A change of the due date does not touch the hand-out row because each role has its own anchor.

*Alternative:* hook only the writers. Rejected as fragile: there are many writers (sheet, dialogs, MCP, copy, year change).

### D3 Tasks are not material

Layout and counting helpers (`forecastLayout`'s open-lesson test, unprepared-lesson check, coverage, "holds an entry") filter `task_id IS NULL`. The Info column drops `homework.handedOut/due` and instead lists `tasks` without a placed row.

### D4 Payload shape

A lesson's `entries` gain `{ kind: 'task', role, taskKind: 'homework'|'project', name, dueDate, href }`, the due date read live from `assessment.held_on` (so the brick always shows the real deadline even when the anchor is stale for a moment). Students' view: `href` = handout link when served (existing `links` map), project group handout when running, else `null`; due bricks never linked. MCP mirrors this (`type: 'task'`, `role`, `task`, `name`, `dueDate`); in `set_lesson_log` a task is named by `{ task: <id>, role }`, and validation checks that the set of task rows over all named lessons is preserved (each task row still present exactly once among named lessons or untouched in an unnamed one).

### D5 Moving a sitting from the grid

New route `POST /exam/plan/:course/sittings/:id/move { date, period }`. Server computes: `first` = first lesson the sitting currently overlaps (by date+period clock), `offset = opens_at − first.start`, target start = target lesson's start (school time zone), new `opensAt = targetStart + offset`, `closesAt = opensAt + (closes_at − opens_at)`, duration unchanged; then calls `updateSitting` with the new times so all its rules apply (scheduled only, future close, participants, gradebook column follows the earliest sitting). It refuses with `409` and a reason when the sitting is open/over/started or has attempts. The answer carries the former times; Undo calls the same route with the former start lesson, or a `times` variant restoring exact former times (preferred: `POST .../move { opensAt, closesAt }` for Undo).

Client: sitting bricks get `data-movable` only when the payload says `movable: true` (computed server-side from `sittingState` and attempts). Drop opens an in-page confirmation (no `confirm()`), naming the test and new weekday, date, time; then the move, then the usual Undo toast.

*Alternative:* treat sittings as `plan_entry` rows too. Rejected: the sitting's time is the truth; the grid only reads it.

### D6 Week boundaries

A thicker, higher-contrast top border per week row (`--sl-plan-week-rule`, e.g. 3px in a neutral strong tone, separate light/dark values) on every cell of the row including date, Info and bands, and an outer gap of a few pixels between rows so the tray borders of adjacent weeks do not merge. On the phone layout, each week block gets the same rule plus margin. The same class is applied to the lesson plan's rows. Measured in Chromium and in Firefox (headless static page with the real CSS, as for planning-bricks).

### D7 Colours

One new token pair `--sl-brick-task-*` (light/dark) in a hue not used by kinds or tests, checked with the contrast validator of planning-bricks over past/now/future/chosen backgrounds. The due brick carries the word for due in its tag; words carry the meaning, the colour only groups tasks.

### D8 Forecast-only is prepared

`unprepared(lesson)` returns `null` when `lesson.forecast.length > 0`; the reason `forecast-only` disappears (client strings and checks with it), `nothing` and `dead` remain. Task rows are filtered before the "holds an entry" test.

### D9 Next lessons as tiles

Each day's `ul.sl-exam-home-lesson-list` becomes a CSS grid `repeat(auto-fill, minmax(min(100%, 18rem), 1fr))` with `align-items: start`; day heading and events stay above, full width. No markup change beyond classes, so the existing checks keep their selectors.

### D10 Correcting a year's dates

`updateYearDates(db, id, { startsOn, summerStartsOn, endsOn }, { confirm })` in `exam/classes.js`: validates like `createYear`; refuses closed years; for start/end changes counts dated records of the year's courses outside the new range (gradebook columns `assessment.held_on`, sittings by Vienna date of `opens_at`, projects' `planned_start`, `plan_entry`/`plan_held` dates, class/course events) and refuses with counts and extreme dates; for the summer boundary counts columns, sittings and projects whose semester flips (`semesterOf` before/after). With flips and without `confirm` it answers `{ moves, saved: false }` (HTTP `409` with the counts for the page, a plain answer for MCP); otherwise it updates the row, deletes school-level time off outside the range and fills holidays for gained days (`fillYearHolidays` restricted to the new days), in one transaction. Semester is computed on read everywhere (`semesterOf`), so nothing else is rewritten; stored semester-grade overrides keep their semester number.

The page: the year heading's dates become editable on the year administration (three date fields beside rename), with the impact shown in the second-click confirmation. MCP: `update_year` gains `startsOn`, `summerStartsOn`, `endsOn`, `confirm`; its description says what moves.

## Risks / Trade-offs

- [Reconcile on read writes to the DB on GET] → one cheap transaction, no-op when nothing differs (compare first, write only on change); skipped in closed years where triggers would refuse.
- [A teacher drags a due brick, then edits the due date and loses the hand placement] → this is the decided behaviour; the brick's new place is visible immediately.
- [Sitting overlaps no lesson start exactly (starts mid-period)] → offset is relative to the start of the first overlapped lesson, so a test 5 minutes into period 4 lands 5 minutes into the target; periods of different length can make the test run past the target lesson, which is shown as it overlaps.
- [Undo after the target time has come close] → `updateSitting` rules may refuse; the toast reports the refusal.
- [MCP replace lists dropping task rows by accident] → explicit refusal naming the task (spec).

- [Semester flips change proposed semester grades of every course of the year] → counted and confirmed before saving; hand-given grades stay.
- [Shrinking a year deletes the school's time off outside it] → only school-level time off outside the range, which has no meaning there; class/course time off and events outside block the change instead.

## Migration Plan

Migration `049-plan-task-entries.sql` adds the three columns and the index and relaxes the CHECK (table rebuild in SQLite with the closed-year triggers re-created). Existing data has no task rows; the first read of each open course places them. Rollback: the columns are ignored by the old code except the relaxed CHECK — a rollback deletes `WHERE task_id IS NOT NULL` rows first.
