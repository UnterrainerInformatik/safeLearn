## Why

Two things went wrong when Gerald planned homework on htl.dev on 2026-12-22.

- In the lesson log of 4BHIF he dragged the due brick of `REST with DB` onto Monday 2027-01-11, its hand-out day. The hand-out day moved to the due date - 7 days, 2027-01-04, in the Christmas holidays, while its brick stayed in the lesson of 2027-01-11. Dragging the due brick back did not repair it. The brick and the date say different things, and the students would see the handout a week early.
- In the lesson plan he dragged `CDI 1` in a second time and found no "Set due …". Only the first entry of a homework page is the planned homework; the page says so nowhere, and the action is simply missing.

Gerald decided: the hand-out day is the lesson its brick stands in, and moving either brick checks that.

## What Changes

- **The hand-out day is a lesson's date.** Moving either brick of a homework or project that is not handed out yet leaves its hand-out day (a project's planned start) on the date of the lesson its hand-out brick stands in. A day that drifted off its brick is repaired by the next move.
- **A crossing looks for a lesson.** A due brick moved onto or before the hand-out day moves the hand-out to the last lesson at least 7 days before the new due date, or else to the first lesson after that and before the due date. Cancelled lessons and days before today do not count.
- **No lesson, no move.** When there is no such lesson, the move is refused, nothing changes, and the page says why.
- **The planned homework shows its due lesson.** In a lesson plan its brick reads "Due: lesson 12" or "Due: 7 days later", and a click on it opens "Set due …".
- **A further entry of the same homework says so.** It reads "Handed out in lesson 9", and "Set due …" stands in its menu disabled, with the reason.

Not part of this change: handing out the same homework twice in a year; dates typed in the gradebook or on a project's page, which may still be days without a lesson until a brick is moved; the due date's own default of 7 days after the hand-out day; the same hints for tests and projects in a lesson plan.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `lesson-log-tasks`: the hand-out day follows its brick's lesson on every move, a crossing lands on a lesson, and a move without one is refused.
- `lesson-forecast`: a planned homework shows its due lesson, and a further entry of its page says where it is handed out.
- `mcp-planning-tools`: the tools' descriptions and refusals follow the new crossing rule.

## Impact

- `exam/plan.js`: `followMovedBricks` and `settleTask`.
- `exam/client/plan.js`: the lesson plan's bricks and their menu; `css/exam.css`.
- `i18n/de.json`, `i18n/en.json`: the new words and the refusal.
- `exam/mcp-tools/planning.js`: tool descriptions.
- Tests, `docs-exam-module.md`, `docs-mcp.md`. No migration.
