Source: AI/open-proposals.md — **Hausübungen aus der Stoffplanung: geplante HÜ wird von selbst zur HÜ mit Bausteinen**

## Why

A homework planned in a lesson plan stands in a course's lesson log twice: the lesson plan's HW page shows through (or was taken over) as a page entry, and the homework column the teacher creates by hand brings its own hand-out and due bricks. The teacher then removes the HW page by hand. Over MCP it is worse. Writing an open lesson without the HW page moves the reached lesson plan lesson ahead (4BHIF: 36 → 39). A single lesson plan entry cannot be left out for one course. `set_lesson_plan` only rewrites the whole lesson plan. And the lesson log does not say which page is already a homework's handout. The lesson plan should be the one place where a homework is planned, and the homework should follow it.

## What Changes

- **A lesson plan's HW page is a planned homework.** The first occurrence of a page of kind HW in a lesson plan is shown in an open lesson of a course as a planned hand-out brick, not as a page. Its planned due brick stands in the last lesson on or before hand-out day + 7 days. Later occurrences of the same HW page (e.g. a "Korrektur" lesson) stay page entries.
- **Taking over creates the homework.** Taking over a lesson that shows a planned homework creates the homework column, by the page, by the takeover actions or over MCP. Its handout is the page, its visible-from day is the lesson's date, its due date is visible-from + 7 days, and its name follows the handout. On a course bound to Classroom 50 the assignment is created too. The hand-out brick stands in that lesson. Nothing is created earlier.
- **No duplicates.** A planned homework whose page is already the handout of a homework of the course is neither shown nor created. This covers columns created by hand before.
- **A homework's due date follows its hand-out day unless set by hand.** **BREAKING** for the lesson log's rule that moving a task brick never changes a date. Moving a homework's hand-out brick, by drag, push or pull, onto a lesson of today or later moves its visible-from day to that lesson's date while its handout is not yet visible. A due date that was not set by hand then moves to the new hand-out day + 7 days. A due date typed in the gradebook, sent over MCP or pinned by moving the due brick stays. Existing homework counts as set by hand unless its due date is exactly visible-from + 7 days.
- **Lesson plan coverage by id.** A page or text taken over (by the page or over MCP with its lesson plan entry id) covers exactly its lesson plan entry. Pages without an id still cover by count. A planned homework counts as reached only once taken over.
- **MCP:**
  - `set_lesson_log` takes a `lessonPlanEntryId` per entry. A lesson written from the lesson plan, shortened or not, counts as that lesson, and a planned homework sent this way creates the homework.
  - `get_lesson_log` gives a task brick its `handoutPath` and marks a page that is already a handout of a homework or project of the course (`coveredByTask`). Shown lesson plan entries say when they are a planned homework.
  - A new tool `edit_lesson_plan` adds, removes, moves and re-notes single lesson plan entries and keeps every other entry's id. `set_lesson_plan`'s description says what a full rewrite does to taken-over entries.
  - `create_column`/`update_column` take `visibleFrom` alone for a homework and derive the due date (+7 days, following). The descriptions say that `date` of a homework is its due date. The answer warns when a course with an assignment has a handout that does not use `REPO_LINK`.

Not in this change (stays in the backlog): a separate due element in the lesson plan, a gradebook read without students, a hint for homework columns without a handout.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-forecast`: a HW page's first occurrence shows through as a planned homework and is taken over as a homework; coverage by lesson plan entry id; a planned homework already handed out in the course is not shown.
- `lesson-log-tasks`: moving a homework's hand-out brick moves its visible-from day and a following due date; moving a due brick pins the due date.
- `homework-handout`: a homework's due date follows its visible-from day (+7 days) unless set by hand.
- `mcp-planning-tools`: `lessonPlanEntryId` in `set_lesson_log`; `handoutPath`, `coveredByTask` and planned homework in `get_lesson_log`; `edit_lesson_plan`; what `set_lesson_plan` does to taken-over entries.
- `mcp-gradebook-tools`: a homework created or changed with `visibleFrom` alone gets a following due date; `date` of a homework is its due date; the `REPO_LINK` warning.

## Impact

- Database: migration `053-homework-due-follows.sql`: `assessment.due_follows` (existing homework 1 where `held_on = visible_from + 7`, else 0). The task brick row keeps `forecast_entry_id` for a homework created by takeover.
- Server: `exam/forecast.js` (`coveredEntries`, `layForecast`: HW first occurrence, coverage by id, suppressing handed-out pages, single-entry edits), `exam/plan.js` (`forecastLayout`, `takeOver`, `writeLessons`/MCP write, moves of hand-out and due bricks, `reconcileTasks`, plan read with `handoutPath`/`coveredByTask`), `exam/gradebook.js` (`createColumn`/`updateColumn`: following due date), `exam/homework.js` (`setHomeworkVisibleFrom` moves a following due date), the submission platform's assignment date (follows the column as today).
- Client: `exam/client/plan.js` and `held-controls.js` (planned hand-out/due bricks as forecast, takeover answer, Undo), the gradebook column dialog (empty due date follows), i18n de/en (BabelEdit).
- MCP: `exam/mcp-tools/planning.js` (`set_lesson_log`, `get_lesson_log`, `set_lesson_plan` description, new `edit_lesson_plan`), `exam/mcp-tools/gradebook.js` (`create_column`, `update_column`).
- Tests: unit tests for coverage/layout and the date rules, `test/exam-lesson-log-tasks.test.js`, the forecast browser group, `test/mcp-tools.test.js`.
