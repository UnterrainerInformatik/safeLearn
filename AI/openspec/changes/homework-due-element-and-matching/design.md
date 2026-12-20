## Context

`homework-from-lesson-plan` defined the pieces this change builds on:

- **Planned homework:** `plannedHomework(forecast)` in `exam/forecast.js` takes the first occurrence of a HW page per path. `layForecast` gives it its lesson's place, but it is never covered by count, and it is suppressed once a homework of the course holds the path (`homeworkHandoutPaths`).
- **Lesson log view:** `forecastLayout` in `exam/plan.js` gives a planned ghost `plannedHomework` and collects `plannedDue` at hand-out + 7 days (`plannedDueDays`).
- **Creation:** `takeOver`/`setLessonPlan` create the homework through `createPlannedHomework` (registered from `gradebook.js`), with `due_follows = 1`.
- **Following:** `followDue` (`exam/homework.js`) sets `held_on = visible_from + 7` while `due_follows = 1`. `followMovedBricks` moves the hand-out day with a dragged hand-out brick and pins a dragged due brick.
- **Undo:** `withPlanChange` snapshots plan rows and homework dates.
- **Task bricks:** placed by `reconcileTasks` on every plan read and plan write. Calendar writes do not reconcile; the next plan read does.

`forecast_entry` has `CHECK (path IS NOT NULL OR text IS NOT NULL)`. `assessment.due_follows` has `CHECK (due_follows IN (0,1))`. Changing either CHECK would mean a table rebuild.

## Goals / Non-Goals

**Goals:**
- A due element that travels with the lesson plan (copied with it, kept by `edit_lesson_plan`) and drives the planned due brick and the taken-over homework's date.
- One place that decides a following homework's due date, so the gradebook, the brick and the assignment never disagree.
- Matching old columns without a handout, by the teacher in the UI and by Claude over MCP, without guessing on its own.

**Non-Goals:**
- Points, weight or variables from the lesson plan.
- An automatic match without the teacher. Even a single exact title match is only offered.
- Following a due lesson in closed years, or for homework created by hand.
- A due element for projects.

## Decisions

### D1 A due element is a forecast entry with `role = 'due'`

`054-homework-due-element.sql` adds `forecast_entry.role TEXT CHECK (role IS NULL OR role = 'due')`. A due entry keeps the HW page in `path`, so the existing CHECK holds and the references page still sees the path. Every reader that treats a path as a page has to skip `role = 'due'`: `plannedHomework`, the material count, the references' page links (the path still counts as referenced), copies (`origin_id` as for every entry), and `get_lesson_plan` (`dueOf` instead of `path`).

**Validation** happens on every write (`setForecast`, `editForecast`, the lesson plan page's move): in the same semester, a planned homework of that path in an earlier lesson; at most one due entry per path. `exam.errors.forecast.dueWithoutHomework`, `…dueTwice`, `…dueBefore`. Removing the planned homework's page deletes its due entry in the same write, so a lesson plan never holds an orphan.

**Alternatives:**
- A new table `forecast_due(forecast_id, path, lesson_id)`: needs its own copy, move and Undo paths.
- A note "Abgabe": rejected by Gerald, since notes are free text.

### D2 Layout: the due entry takes a place, its lesson gives the date

In `layForecast` a due entry is laid like a planned homework. It takes its lesson's place, is never covered by count, and is covered by lineage only: a plan row with `forecast_entry_id = lineage` (the due task row, D4). `plannedHomework` gets `due: { lineage, lessonIndex }` when a due entry exists.

`forecastLayout` then puts the planned due brick on the open lesson the due entry's forecast lesson lands on, with that lesson's date as `dueDate`. When that lesson is not laid onto any dated lesson (past the year's lessons), it falls back to + 7 days. A shown due entry is a ghost `{ dueOf, title, dueDate }` that is never a page; the client draws it with `plannedTaskBrick(…, "due")`, so the planned due brick and the due ghost are one and the same brick. The hand-out brick's `dueDate` uses the same date.

### D3 Which homework follows a due lesson: `assessment.due_entry_id`

Migration 054 also adds `assessment.due_entry_id INTEGER` (no foreign key, like `forecast_entry_id`). A homework follows its due lesson when `due_follows = 1 AND due_entry_id IS NOT NULL` and the due entry with that lineage still exists in the course's chosen lesson plan. Otherwise `due_follows = 1` means hand-out + 7, as before.

- `followDue` skips a homework that follows a due lesson.
- `updateColumn` with an empty date sets `due_follows = 1` and keeps `due_entry_id`. Whether it then follows the lesson or + 7 depends on whether the entry still exists.
- A typed date sets `due_follows = 0` and leaves `due_entry_id` inert.

This avoids widening `due_follows` to a third value, which would need a rebuild of `assessment`.

### D4 `followDueLessons(db, course, layout)`: one writer for lesson-following dates

Called where `reconcileTasks` already runs on a read or write of the plan (`planOf`, `studentPlan`, `nextLessonOf`, the plan writers, `takeOver`, `setLessonPlan`, `editForecast` for courses using that lesson plan), before `reconcileTasks`. For each following homework of the course with a `due_entry_id`, it finds where the due entry lands in the current layout:

- On a dated lesson, it sets `held_on` to that date when it differs, inside the year, followed by `windowOnRedate` as `followDue` does.
- On no dated lesson, it sets `due_entry_id = NULL` and keeps `held_on`, so from then on it follows hand-out + 7 (spec: due element removed or beyond the year).

Closed years are never touched. Like task bricks, a calendar change shows up at the next plan read. That matches today's bricks, and the assignment and the gradebook follow at that read too.

**Alternative:** computing the date on every read of the column (gradebook, student pages, DUE_DATE). Rejected: every reader would need the course's layout, and the assignment's deadline is stored on the platform anyway.

### D5 Taking over: the due id stored, the due lesson fixes the date

`createPlannedHomework` takes `dueEntryLineage` and stores it as `due_entry_id`; its first `held_on` is the due lesson's date from D2.

Taking over a lesson that shows a due ghost works only when the homework exists (`due_entry_id = lineage`, else nothing is taken for that ghost). It sets `held_on` to the lesson's date, `due_follows = 0`, and points the due task row at this lesson (`task_anchor` = the date, `forecast_entry_id` = lineage), so coverage counts the due entry by lineage. `setLessonPlan` accepts `lessonPlanEntryId` of a due entry the same way. Undo restores this through `withPlanChange`, whose `homeworkDates` snapshot gains `due_entry_id`.

### D6 Matching from the lesson log: its own route with Undo

`POST /exam/api/courses/:id/plan/match-homework { path, columnId }`. It checks that the column is a homework of the course in an open year without a handout path and that `path` is a planned homework of the course's layout. Then `setHomeworkHandout(db, columnId, path)`: the name follows only if it already followed (`name_from_handout`), the visible-from day is unchanged, and `followHandout` runs as for every handout write. Undo is offered through `offerUndo`. Its restore sets the path back to NULL when the handout is still that path, and refuses with `changed` otherwise.

The dialog's list comes from `GET /exam/api/courses/:id/plan/homework-without-handout?path=…`: columns with `matches: true` first. Matching normalises names with the material-names rules: lower case, drop the position prefix and the kind suffix, collapse spaces and punctuation. The same helper `titleMatches(name, title)` serves the MCP `candidates` and `handoutSuggestion`.

### D7 MCP

- **`get_gradebook`:** `students` (boolean, default true). With `false`, `gradebookView` returns `{ course, semester, columns, … }` without `rows`, `semesters`, notes or feedback; the photo fields are skipped.
- **`handoutSuggestion`:** added to homework columns without a handout path, computed once per call from the course's lesson plan HW pages (`plannedHomework` over the whole lesson plan, not only shown lessons), and only for exactly one match.
- **`get_lesson_log`:** planned homework get `candidates`. Due ghosts come as `{ dueOf, title, dueDate, lessonPlanEntryId }`.
- **Lesson plan writes:** `set_lesson_plan`'s entry schema gains `{ dueOf }` as a third alternative, and `edit_lesson_plan`'s `add` operation gains `dueOf`.
- **Server instructions:** the lesson plan instruction text in `middlewares/mcp/ai-page.js` mentions due elements.

## Risks / Trade-offs

- [A plan read writes `held_on` and may update an assignment's deadline] → This already happens for task bricks. It is limited to homework with `due_entry_id`, only writes when the date differs, and runs in the same transaction as the read's reconcile.
- [Calendar changes reach the due date only at the next plan read] → The teacher who cancels a lesson usually looks at the lesson log. The student pages read `studentPlan`, which also runs `followDueLessons`. The gradebook alone does not, which is accepted and noted in the architecture doc.
- [Title matching proposes a wrong column (two homework named alike)] → Only offered. The dialog lists all columns without a handout, and `handoutSuggestion` is given only for exactly one match.
- [Lesson plans shared by several courses: one due element, different dates per course] → Intended. Each course follows where the lesson lands in its own layout.

## Migration Plan

Migration 054 only adds two nullable columns: `forecast_entry.role` and `assessment.due_entry_id`. Existing rows behave as before (no due entries; homework follow + 7 or nothing). Rollback means ignoring the columns. `homework-from-lesson-plan` is archived before this change is applied.
