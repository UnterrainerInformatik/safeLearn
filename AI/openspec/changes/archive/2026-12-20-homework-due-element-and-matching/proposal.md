Source: AI/open-proposals.md — **Reste aus homework-from-lesson-plan: Abgabe-Element, Notenbuch ohne Schüler, HÜ-Spalten ohne Angabe**

## Why

`homework-from-lesson-plan` made a lesson plan's HW page a planned homework that is due 7 days after its hand-out day. Three gaps were left on purpose. First, a lesson plan cannot say when a homework is due, so a two-week homework has to be fixed by hand in every course. Second, older homework columns without a handout file (CDI 1 and Quarkus First Backend 1 in 4BHIF, Software Architecture Diagram in 5AHIF/5CHIF) are not recognised as handed out. Their HW pages now show as planned homework that would create a second column. Third, reading a course's columns over MCP means reading the whole gradebook with every student's results (over 50 KB).

## What Changes

- **A due element in the lesson plan.** A lesson plan entry can be the due element of a planned homework: "Due: <title>" in a later lesson of the same semester. It is set on the lesson plan's page ("Set due …" on the HW page) or over MCP. The planned due brick then stands in that lesson instead of a week after the hand-out lesson.
- **The due date follows the due lesson.** A homework taken over from a lesson plan with a due element is due on the date its due lesson currently falls on. It moves with that lesson (lessons cancelled, the plan pushed or pulled) as long as the due date was not set by hand and the due lesson was not taken over. Taking the due lesson over fixes the date. A due date typed, sent over MCP or pinned by dragging the due brick stays, as today. Without a due element nothing changes: the due date follows the hand-out day + 7 days.
- **Matching an old homework column to its planned homework.** A planned homework's brick in the lesson log gets the action "Belongs to an existing homework …". It lists the course's homework columns without a handout, those whose name matches the page's title first. Choosing one gives that column the page as its handout. The planned homework disappears, as for every homework that holds the page.
- **MCP:**
  - `get_lesson_log` names, per planned homework, the matching columns without a handout (`candidates`).
  - `get_gradebook` names, per homework column without a handout, the lesson plan HW page that matches its name (`handoutSuggestion`). Both descriptions say to assign it with `update_column handout`.
  - `get_gradebook` takes `students: false` and then answers only the course, the semester and the columns, without rows, results or notes.
  - `get_lesson_plan`, `set_lesson_plan` and `edit_lesson_plan` read and write due elements (`dueOf`).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-forecast`: due elements in a lesson plan (set, shown, laid out, refused without their planned homework); the planned due brick in the due element's lesson; matching a homework column without a handout to a planned homework from the lesson log.
- `homework-handout`: a homework taken over with a due element follows its due lesson instead of hand-out day + 7 days, until set by hand or the due lesson is taken over.
- `mcp-planning-tools`: `dueOf` entries in `get_lesson_plan`, `set_lesson_plan` and `edit_lesson_plan`; `candidates` for planned homework in `get_lesson_log`.
- `mcp-gradebook-tools`: `get_gradebook` with `students: false`; `handoutSuggestion` for homework columns without a handout.

## Impact

- Database: migration `054-homework-due-element.sql`. It adds `forecast_entry.role` (NULL or `due`; a due entry keeps the HW page as its `path`) and `assessment.due_entry_id` (the lineage of the due element a homework follows, NULL otherwise). No table rebuild.
- Server:
  - `exam/forecast.js`: due entries in reading, writing, `editForecast`, layout and coverage; `plannedHomework` with its due element.
  - `exam/plan.js`: the planned due brick in the due lesson; `takeOver`/`setLessonPlan` storing `due_entry_id` and fixing the date when the due lesson is taken over; `followDueLessons` on plan reads and writes.
  - `exam/homework.js`: `followDue` skips a homework that follows its due lesson.
  - `exam/gradebook.js`: an emptied date follows the due lesson again while its due element exists.
  - `exam/undo.js`: the snapshot carries `due_entry_id`.
  - `exam/actions.js`: `gradebookView` without students and with `handoutSuggestion`.
- Client:
  - `exam/client/plan.js`: the due element on the lesson plan's page and "Set due …"; the action on the planned brick with its dialog.
  - i18n de/en (BabelEdit).
- MCP: `exam/mcp-tools/planning.js`, `exam/mcp-tools/gradebook.js`.
- Tests: `test/exam-forecast.test.js`, `test/exam-homework.test.js`, `test/exam-lesson-log-tasks.test.js`, `test/mcp-tools.test.js`, the browser group "curricula and lesson plans".
- Order: `homework-from-lesson-plan` is archived first. This change only adds requirements on top of it.
