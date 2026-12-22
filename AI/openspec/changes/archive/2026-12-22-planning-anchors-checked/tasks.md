## 1. Lesson log: the hand-out day is a lesson's date

- [x] 1.1 Rework `settleTask` and `followMovedBricks` per design D1-D3. Verify with unit tests for the new and the kept scenarios of the `lesson-log-tasks` delta, with a fixed `today`, for a homework and a project, by drag, push and `setLessonPlan`.
- [x] 1.2 Add the refusal `exam.errors.plan.noHandoutLesson` to both BabelEdit files. Verify that a refused move stores nothing: bricks, dates, follow flags and the assignment's deadline are as before.
- [x] 1.3 Verify that Undo restores a hand-out day that a due brick's move repaired or moved, and that a homework following a due element keeps following it.

## 2. Lesson plan: due and further entries in words

- [x] 2.1 Draw the line on homework bricks and the disabled "Set due …" with its reason per design D4, with keys in both BabelEdit files. Verify in the browser harness every scenario of the `lesson-forecast` delta, and the reason in the accessibility tree.
- [x] 2.2 Check the brick's layout at desktop and phone width, dark and light, in Chromium and headless Firefox.

## 3. MCP and wrap-up

- [x] 3.1 Update the descriptions of `set_lesson_log` and `shift_lesson_log`. Verify the refusal and `moved` with an MCP tool test.
- [x] 3.2 Adjust existing checks that expect the plain day 7 days before, and update `docs-exam-module.md` and `docs-mcp.md`. Run the unit tests and the affected browser groups; ask Gerald before a full `npm test`.
