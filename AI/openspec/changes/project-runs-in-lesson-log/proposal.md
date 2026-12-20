## Why

A project shows up in the lesson log only twice: as its hand-out brick and as its due brick. The lessons in between look empty, and every one of them within the next seven days is warned about as unprepared, although the class works on the project there under the teacher's supervision. Empty lessons of a running project are not missing content.

## What Changes

- Every lesson of the course between the lesson holding a project's hand-out brick and the lesson holding its due brick, both included, shows that the project runs there - on the teacher's page and on the students' page. The bricks stay where they are; the marker is derived from where they stand, also after a teacher moved them.
- A project ended before its due brick runs until the day it was ended; starting it again brings the marker back.
- The marker is no entry: it is not stored, cannot be dragged, is never held or checked off, and the lesson's entries and forecast stay as they are - content can still be planned alongside the project.
- A lesson in which a project runs is no longer warned about as holding nothing planned (start page and course page). A dead page in it is still warned about. Homework does not change.
- The MCP read of a course's plan names the running projects per lesson; the MCP write ignores them (they are not entries).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-log-tasks`: new requirement - a running project is shown in every lesson of its run.
- `lesson-forecast`: the unprepared warning treats a lesson in which a project runs as prepared.
- `mcp-planning-tools`: the plan read over MCP carries the running projects per lesson.

## Impact

- `exam/plan.js`: `planOf` computes per lesson the running projects from the placed task bricks and `project_run.ended_at`/`started_at`; `unprepared` respects them; `studentPlan` passes them on (with the group-handout link while the project runs).
- `exam/client/plan.js` (and the lesson views on the start page/course page in `exam/client/classes.js`): render the marker, styled apart from entries and bricks.
- `exam/mcp-tools/planning.js`: answer field in `get_lesson_log`.
- i18n: new keys in every language file (BabelEdit format).
- Tests: unit tests for the run range and the warning, a browser check of the marker on teacher and student page.
