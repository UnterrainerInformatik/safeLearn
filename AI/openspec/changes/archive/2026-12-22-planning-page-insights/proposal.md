## Why

Each planning page is opened with a question it does not answer. The lesson plan cannot say whether it fits the year or whom it affects; the lesson log shows a year without a date on any lesson and has no way back to this week; the curriculum does not count the pages that are gone. A teacher who had a curriculum or a lesson plan written over MCP has nothing on the page that says what was written. The design critique of 2026-12-21 found these gaps on every page.

Gerald chose all four groups on 2026-12-21. This change follows `planning-ui-foundations` and `planning-quiet-editing`.

## What Changes

- **The lesson plan says whether it fits.** With a course's dates shown, each semester states how many lessons are planned, how many take place and how many are open or too many. Today a plan that ends on 05.11. with the semester running to February shows nothing but an "Add a lesson" button, and an over-run is told cell by cell.
- **The lesson plan says who uses it.** Under its name it lists the courses that chose it, each a link that also shows that course's dates. The course whose dates are shown is chosen on the page, not only in the bar. Today the courses appear only in the delete dialog.
- **Weeks are weeks.** With dates shown the lesson plan's rows break on calendar weeks of the course; without a course they stay counts of "Lessons a week". Today a course with four lessons a week on a plan of three shows "Week 2" from Thursday to Monday.
- **The panel says what is missing.** Beside a lesson plan and a lesson log the curriculum's panel counts the items not yet planned and narrows to them; a planned item keeps its full ink.
- **The lesson plan opens where it matters.** Without a lesson in the current week it opens at the next lesson. After a copy the page says that it is the copy and which course now uses it.
- **Every lesson shows its date.** A lesson of the lesson log shows its day and date, on the phone in its label; the week column shows the weekday and leaves the year to the semester's heading. Students see the same.
- **This week is one step away.** A control that stays in view leads to the current week, and to each semester, for teachers and students. On a student's phone the page is 15.8 screens long today, with no way back.
- **A legend.** The help of the lesson log explains the looks of a lesson, the held mark, the lesson plan showing through and the task bricks, drawn with the real trays and bricks. Students get it as a line that folds away. The kinds' tags name their kind in full.
- **The curriculum counts what is gone.** A page that no longer exists is counted in its block's head and in one line above the semesters, which leads to the first and to References; the brick offers "Choose another page". The list of curricula shows each one's lesson plans and pages that are gone.
- **Blocks fold.** A block folds to its title and counts, remembered per browser, and is reordered in that state; a semester folds all at once.
- **The picker knows the curriculum.** A page that is already in the curriculum says in which block; a folder can be ticked as a whole; a search offers "tick all shown".
- **An empty curriculum leads on.** It names the first step and puts the focus in it.
- **What changed since the last visit.** An entry of a lesson log, a lesson plan or a curriculum that was added or changed since the teacher last opened the page is marked, with a word, and a line above the page counts them and narrows to them. This needs the time and the author of a change to be recorded, and each teacher's last visit.

Not part of this change: a history of changes or their undoing beyond today's Undo; a separate view for the lesson in progress.

## Capabilities

### New Capabilities

- `planning-change-marks`: the planning records keep when and by whom an entry was last written, a teacher's last visit of a planning page is kept, and the page marks and counts what changed since then.

### Modified Capabilities

- `lesson-forecast`: the fit of a lesson plan with a course's year per semester; the courses that chose it and the choice of whose dates are shown; rows on calendar weeks when dated; where the page opens; the notice after a copy.
- `lesson-plan`: a lesson's date in its cell and label; the week column's wording; a lasting way to the current week and to each semester; the legend, also for students.
- `curriculum`: pages that are gone are counted and repaired on the page; blocks fold; the empty curriculum; the list's columns.
- `corpus-picker`: a page already in the curriculum is marked; a folder is ticked as a whole; all pages of a search are ticked at once.
- `planning-bricks`: the panel beside a grid counts and narrows to what is not planned; a kind's tag names its kind.
- `mcp-planning-tools`: a write through a tool records its author and time like a write on the page, if the change marks need it there.

## Impact

- `exam/client/plan.js` (all three views): the fit line, the courses line and the dates' course, calendar-week rows, the opening position, dates in cells and labels, the way to this week, the legend, the panel's count and filter, change marks. `exam/client/curriculum.js`: pages that are gone, folding, the empty state, the list. `exam/client/handout-picker.js`: marks, the folder's tick. `exam/client/kind-badge.js`: the kind's full name.
- `exam/forecast.js`, `exam/plan.js`, `exam/curriculum.js`, their routes: the courses of a lesson plan and the lessons that take place per semester are partly answered today (`GET /exam/api/courses/<id>/lesson-dates`); the change marks need the author and time on writes and a read of the last visit.
- A migration for the change marks: the time and author of an entry's last write on the three planning records, and a teacher's last visit per page.
- `exam/mcp-tools/planning.js`: the author on writes, if not already passed.
- `css/exam.css`, `i18n/*.json`: the new lines, marks and controls.
- Checks: unit checks for the fit of a lesson plan, for calendar-week rows across holidays and for what counts as changed since a visit; browser checks in the curricula and lesson plans group and the lesson log group; `test/coverage-map.json` where a guarded file is touched.
- Docs: `docs-exam-module.md` (all three planning sections), `docs-mcp.md` if the tools' answers change.
- The design decides whether the change marks are split off into a change of their own: they are the only part with a migration.
