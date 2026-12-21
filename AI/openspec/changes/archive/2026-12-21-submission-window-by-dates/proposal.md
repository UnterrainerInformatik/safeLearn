## Why

Gerald wants a rule for creating and moving the dates of homework and projects that carry a Classroom 50 (cr50) repository. The assignment should open at the start of the day the task is handed out and close at the end of the day before the task is due. Today the window does not follow these days:

- A homework's assignment is open from its creation, also weeks before its handout becomes visible. It closes only after its due date has passed, so students can still accept it on the due day itself.
- A project's assignment opens and closes only with its start and end buttons. Its date never closes it.
- The due date written to Classroom 50 is the column's day at 23:59, so a push on the due day is not marked late.

## What Changes

- **The window is the days from hand-out to due.** For a homework and a project with an assignment, the server opens the assignment at 00:00 of its hand-out day and closes it at the end of the day before its due date, in the instance's time zone. The hand-out day is the one `lesson-log-tasks` already uses:
  - for a homework, the visible-from day of its handout;
  - for a project, the day of its first start, or its planned start before that.
  
  The due date is the column's date.
- **Before the hand-out day, the assignment is closed.** An assignment created before its hand-out day is created closed. A homework without a handout, or a project with neither a start nor a planned start, has no hand-out day and is open from its creation, as today.
- **The platform due date moves one day earlier.** For a homework or project, Classroom 50's `due` becomes the day before the column's date at 23:59. A push on the due day is therefore marked late. **BREAKING** for students who used to push on the due day.
- **Moving a date moves the window.** Creating a task, moving its hand-out day or its due date, and setting or changing a planned start all re-evaluate the window right away. Such a change opens an assignment the server had closed when today falls inside the new window. It closes an assignment the server had opened, or that was never closed, when today falls outside the new window. A teacher's close is never opened by a date change, as today.
- **Project buttons still act.** Ending a project closes its assignment at once, and starting it again opens it at once. A restart on or after the last day of the window holds for that due date: the date closes it again only when the due date moves.
- **The dialogs show the window.** The creation dialog and the column's dialog of a homework, and the project page, show the window as "open from … to …". They warn when the window is empty because the due date is not after the hand-out day. An empty window is allowed, and the assignment then stays closed until the teacher opens it.
- **Offline tests are unchanged.** Their assignment keeps its due date at 23:59 of the test day and closes after that day has passed.
- **Existing assignments follow the rule after deployment.** Within ten minutes of the first start, every homework's and project's assignment in an open school year gets its new due date and the window the rule gives it. A teacher's close or open stays.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `submission-platform`: the due date written on creation and on redating, the events that open and close the window, the window shown in the dialogs, and how a teacher's switch interacts with the new hand-out boundary.

## Impact

- `exam/submission-window.js`: the date rules for homework and projects (hand-out boundary, close at the end of the day before the due date), the redate rule for both dates, and the sweep.
- `exam/submission-platform/classroom50.js`: `dueFields` for homework and projects is one day earlier. The adapter takes the due day from the module and no longer computes it from the column's date.
- `exam/submissions.js`: the sweep and the creation path (initial window), and the one-time rewrite after deployment.
- `exam/projects.js`, `exam/plan.js`, the homework handout's visible-from date and planned-start writes: each calls the window re-evaluation inside its transaction.
- Migration: a marker for "opened by the server for this hand-out day", next to `closed_for_date`.
- UI: the homework dialog, the creation dialog and the project page show the window and the empty-window warning. i18n keys are added in both language files.
- MCP: reading a homework or project returns the window's start and end days.
- Tests: `test/submission-platform.test.js`, `test/exam-homework.test.js` and project tests are extended with the new scenarios.
