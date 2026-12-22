## Why

In a course's lesson log a homework's or project's due brick can be dragged behind its due date, and nothing else changes: the gradebook date stays, so Classroom 50 (cr50) keeps the old deadline. A hand-out brick can also land behind a due date set by hand, which leaves an empty window. `lesson-log-tasks` decided this on 2026-12-19 ("both bricks movable without touching the real deadline"). Gerald reported it on 2026-12-22 as wrong and decided that the brick sets the date, and that the other date moves along by the default distance when the two would cross.

## What Changes

- **A due brick sets the due date.** Moving the due brick of a homework or project onto a lesson of today or later makes that lesson's date its due date, in the gradebook and on the submission platform. **BREAKING** for the rule that the deadline stays.
- **A project's hand-out brick sets its planned start**, until its first start.
- **Dates never cross.** A hand-out brick moved onto or behind the due date moves the due date to the new hand-out day + 7 days, also when it was set by hand. A due brick moved onto or before the hand-out day moves the hand-out day to the new due date - 7 days, not before today.
- **Push, pull and dragged lessons and weeks do the same**, also for homework already handed out.
- **What is over stays.** A brick moved onto a past lesson, the hand-out brick of a task already handed out, and the bricks of an ended project move alone.
- The page and the MCP tools name every task whose dates changed, projects included. Undo puts all dates back.

Not part of this change: dates typed in the gradebook or on the project page (an empty window stays allowed there, with its warning), tests' sittings, and bricks that already stand away from their date, which keep it until they are moved.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `lesson-log-tasks`: moving a task brick sets the task's date, for homework and projects.
- `homework-handout`: when a due date stops following, and what happens when the hand-out day passes it.
- `mcp-planning-tools`: the answers name projects whose dates changed.

## Impact

- `exam/plan.js`: `followMovedBricks` and its callers (`movePlan`, `shiftPlan`, `setLessonPlan`).
- `exam/undo.js`: the kept dates cover projects and their planned start.
- `exam/projects.js`, `exam/homework.js`: the existing date writers are reused. The assignment's deadline and window follow through the existing trigger, `windowOnRedate` and `windowOnDatesChanged`.
- `exam/client/held-controls.js`, `i18n/de.json`, `i18n/en.json`: notices for changed dates.
- `exam/mcp-tools/planning.js`: tool descriptions and the `moved` answer.
- Tests, `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`. No migration.
