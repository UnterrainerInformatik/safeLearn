## 1. Dates follow the bricks

- [x] 1.1 Rework `followMovedBricks` in `exam/plan.js` per design D1-D4 for homework and projects, called from `movePlan`, `shiftPlan` and `setLessonPlan`. Verify with unit tests for every scenario of the `lesson-log-tasks` delta, with a fixed `today`, plus both bricks moved at once and a crossing at the end of the school year (refused, nothing stored).
- [x] 1.2 Settle following due dates per D2: pinned by a push that moves only the due brick, left to the due element otherwise, `due_entry_id` cleared on a crossing. Verify that a second read of the lesson log changes no date.
- [x] 1.3 Verify against the fake GitHub that a dragged due brick rewrites `due` (the day before, 23:59) for a homework and a project, reopens an assignment the server had closed, and leaves a teacher's close. Update the list of date writers in `test/submission-platform.test.js`.

## 2. Undo

- [x] 2.1 Extend the kept dates in `exam/undo.js` to projects and `planned_start` (D5). Verify that Undo of a drag, a push and a crossing restores dates, follow flags, bricks and deadline, and is refused after a later change.

## 3. Page and MCP

- [x] 3.1 Name projects and tasks without a hand-out day in the notices (`held-controls.js`), with keys in both BabelEdit files. Verify in the browser harness by dragging a due brick and reading the notice and the brick's date.
- [x] 3.2 Extend `moved` and the descriptions of `set_lesson_log` and `shift_lesson_log`. Verify with an MCP tool test.

## 4. Wrap-up

- [x] 4.1 Adjust existing checks that assert the deadline stays, and update `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md` and the Purpose of `lesson-log-tasks`. Run the unit tests and the affected groups; ask Gerald before a full `npm test`.
- [ ] 4.2 After deployment, move a due brick on htl.dev together with Gerald and check the deadline in Classroom 50.
