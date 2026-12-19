## Why

A student opening the lesson log cannot see "today I got a homework, and it is due on date x": a homework appears only in the week's Info column (handed out, due), a project not at all, and neither stands in the lesson where it happens. The teacher, on the other hand, cannot plan around them: "we have not checked the homework yet, I do that in the third lesson" has no brick to move, and a test's sitting sits fixed in its cells although the teacher plans it on exactly that grid. Besides, the grid's week rows are separated so thinly that, while looking at one lesson, the teacher does not perceive where its week begins and ends, in the lesson log and in the lesson plan alike.

Gerald asked for this on 2026-12-19, with these decisions: hand-out on the first lesson on or after the hand-out day, due on the last lesson on or before the due date; no longer in the Info column; both bricks movable without touching the real deadline; a change of the date always puts them back on their computed lesson; a test's brick becomes movable and moving it reschedules the sitting, keeping its offset from the lesson's start and its duration.

Later the same day Gerald added three things: the start page's "Your next lessons" said "13 not prepared" although the lessons in question show the course's lesson plan (a lesson that only shows the forecast still counted as unprepared); a school year's dates cannot be corrected after creation (the summer semester of 2026/27 starts on 2027-02-06 instead of 2027-02-22), neither on the page nor over MCP; and the next lessons stand one per line at full width although their content is always narrow.

## What Changes

- **Task bricks.** Every homework and every project of a course puts two bricks into the course's lesson log by itself: a hand-out brick ("HÜ CDI 1 · due 09.11.2026") on the first lesson that takes place on or after the hand-out day, and a due brick ("Due: HÜ CDI 1 · 09.11.2026") on the last lesson that takes place on or before the due date. The hand-out day of a homework is its handout's visible-from day; of a project its first start's day, before that its planned start. The due date is the gradebook date of both.
- **Movable, the deadline untouched.** A task brick is dragged and shifted like any entry; moving it never changes the gradebook date, the handout's visible-from day, the project's start or the platform's due date, and the brick always shows the real deadline. It cannot be removed by hand and is not continued.
- **Following the dates.** When the hand-out day or the due date changes, the brick goes back to its computed lesson, also when it was moved by hand. When the homework or project goes, or its hand-out day goes (handout removed, no start and no planned start), its brick goes.
- **Not material.** A task brick does not count as planned content: the lesson plan still shows through beside it, and coverage and the unprepared-lesson warning ignore it.
- **Info column.** Homework is no longer listed in the week's Info; Info keeps events, notes and sittings that overlap no lesson, plus a task whose day has no lesson left in the school year.
- **Students** see both bricks, the hand-out brick of a homework linked to its handout once visible, the project's to their group's handout while it runs.
- **Moving a test.** A teacher drags a test's sitting brick onto another lesson; after a confirmation in the page the sitting is rescheduled so that it starts at the same offset from the target lesson's start as before from its first lesson's start, with its start window and duration unchanged in length, and Undo puts it back. Only a sitting that has not opened and has no attempt, onto a future lesson that takes place.
- **Forecast counts as prepared.** A lesson that shows the course's forecast (lesson plan) entries is no longer unprepared; the warning remains for a lesson with nothing planned (no entry, no forecast) or a dead page. "Take over" stays offered, without a warning.
- **Next lessons as tiles.** The start page's "Your next lessons" shows each day's lessons as fluid tiles of equal width side by side, wrapping, one per line on a phone.
- **A school year's dates are corrected.** The year's administration and the MCP tool `update_year` change the first day, the summer semester's first day and the last day of a year that is not closed. Everything counted by semester follows on read; the page and the tool say how many columns, sittings and projects change semester and ask for confirmation; first/last day changes that would leave records outside the year are refused.
- **Week rows.** Each week row of the lesson log and of the lesson plan gets a clear upper and lower boundary, visible in light and dark mode, in Chromium and Firefox, and at a phone's width.

## Capabilities

### New Capabilities

- `lesson-log-tasks`: the hand-out and due bricks of homework and projects in a course's lesson log: placement, moving, following their dates, what they show to teachers and students, and moving a test's sitting by its brick.

### Modified Capabilities

- `lesson-plan`: the grid's automatic content (homework and projects as bricks instead of Info lines, sittings movable) and the week rows' boundaries.
- `lesson-forecast`: the lesson plan's rows get the same clear boundaries; a task brick does not stop the lesson plan from showing through; a lesson showing forecast entries counts as prepared, task bricks do not.
- `planning-bricks`: two new kinds of brick (hand-out and due) with their own colour, and a test's sitting brick that can be picked up.
- `exam-home`: next lessons as fluid tiles; a forecast-only lesson is not warned about or counted.
- `exam-record-maintenance`: a school year's dates can be corrected.
- `mcp-school-year-tools`: changing a year's dates over MCP, with confirmation when something changes semester.
- `mcp-planning-tools`: `get_lesson_log` carries the task entries; `set_lesson_log` cannot remove or create them but can move them.

## Impact

- `exam/plan.js` (layout, reconciling the task entries, Info without homework), `exam/plan-moves.js`, `exam/routes-plan.js` (moving a sitting from the grid), `exam/client/plan.js` and the plan's CSS (task bricks, sitting drag, week boundaries).
- A migration adding the link of a plan entry to its homework or project, its role and the date it was placed from.
- Gradebook, homework-handout and project start/planned-start writes trigger the reconcile; the sitting update path of `exam/tests.js` is reused for the move.
- `exam/plan.js` `unprepared`, `exam/home.js` and `exam/client/classes.js` (warning, tiles); `exam/classes.js` (year dates with impact count and bounds check), the year administration on the start page, `exam/mcp-tools/school-year.js` (`update_year`).
- `exam/mcp-tools/planning.js`; i18n files (BabelEdit JSON); `docs-exam-module.md`; browser checks of the lesson log.
