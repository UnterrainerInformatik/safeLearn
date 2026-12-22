## 1. Before pictures and shared parts

- [x] 1.1 Take "before" pictures and measurements of the three planning pages and the students' lesson log with `AI/ui-review/shots/planning.mjs` and `measure-planning.mjs` (1440 and 390 px, light and dark) into a directory of their own
- [x] 1.2 `kind-badge.js` (D9): title and accessible name (`role="img"`) from `exam.kinds.<KIND>`, falling back to today's "Kind XYZ", without hidden text; keys in `i18n/de.json` and `i18n/en.json` for every kind with a colour or meaning of its own. Verify that `PRES` is named in full, `GLOS` by its letters, and that a dragged brick's label reads as before

## 2. Rows, fit and opening position without DOM (D5)

- [x] 2.1 New `exam/client/plan-rows.js` with `datedRows`, `countedRows`, `fitOf` and `openingLesson`; register it in `test/coverage-map.json`
- [x] 2.2 Unit tests: the Christmas break between two weeks, a day off within a week (two rows, one `monday`), four lessons a week on a plan of three, time off that cancels nothing, lessons beyond the course's last, a semester without lessons; fit open, exact and too many; opening in this week, in the holidays, after the plan's last lesson, before and after the school year
- [x] 2.3 `GET /exam/api/courses/:id/lesson-dates` also answers `columns` (from `columnsOf`) and each lesson's ISO week number. Verify with a route test, the existing fields unchanged

## 3. The lesson plan's page

- [x] 3.1 `ForecastView.table()` draws its rows from `plan-rows.js`: calendar weeks named by Monday's date and number, lessons in their weekday's column, time off between or within rows, lessons beyond the last under words of their own; without dates as today. The page says at "Lessons a week" that it lays out nothing while dates are shown
- [x] 3.2 Arrow keys, dragging, pushing and pulling across parted weeks and empty columns: the column is kept moving up and down, and every lesson shows the date of its new number after a change without asking the server again
- [x] 3.3 The page opens at `openingLesson(...)`; "This week" stands on the current week's row only, and "Now"/"Next lesson" keep following the clock
- [x] 3.4 Each semester's heading shows the fit (planned, take place, open / too many as a warning / fits exactly), and without dates only the planned lessons; it follows every change
- [x] 3.5 `GET /exam/api/forecasts/:id` answers `users: { courses, count }` from `coursesChoosing` over open years, added in the route (D6). Verify with a route test that a class the reader may not see is only counted, and that the MCP tool `get_lesson_plan` answers what it did
- [x] 3.6 The "Used by" line below the name: links `?course=<course>`, the shown course marked in words, "one more course", "no course uses it", and the words for a bar's course that uses the curriculum but not this lesson plan
- [x] 3.7 The notice after a copy through `sessionStorage` (D6): once, closable, announced without taking the focus, gone on a reload; with and without a course that now uses the copy
- [x] 3.8 Styles in `css/exam.css` and keys in both BabelEdit files for this group
- [x] 3.9 Browser checks in the curricula and lesson plans group for the scenarios of the `lesson-forecast` delta: fit line, courses line, calendar weeks, opening position, copy notice; adjust existing checks that expect rows of "Lessons a week" with dates shown

## 4. The lesson log's dates, bar and legend (D7)

- [x] 4.1 `plan.js` `cell()`: weekday and date in every lesson's head and in the phone's label, a cancelled lesson included, the time only where it is shown today; the date once in the accessible name; a week shown as one band keeps its name and dates
- [x] 4.2 The week column shows weekday and date of its Monday without the year, the semester's heading names the year or years
- [x] 4.3 `yearHead()`: a button per semester beside "This week", outside the part that scrolls sideways, short below 700 px with the full name for assistive technology; `markMonth()` sets `aria-current` on "This week" and the semester in view; "This week" is offered in the holidays and not after the school year; the chosen lesson stays, reduced motion is respected. The same on `MyPlanView`
- [x] 4.4 One legend function that draws sample trays and bricks with the grid's own classes in an `inert` container, by what the reader's page can show; in the page's help for teachers, as a `details` line with its state in `localStorage` for students; nothing about a lesson plan when the course uses none
- [x] 4.5 Styles and keys in both BabelEdit files for this group
- [x] 4.6 Browser checks in the lesson log group for the scenarios of the `lesson-plan` delta at 1440 and 390 px, teacher and student: dates, no sideways scrolling with three lessons a week at 1440 px, the bar in view on a phone after scrolling to June, the semester buttons, both legends and that they hold no Tab stop

## 5. The panel says what is missing (D8)

- [x] 5.1 `curriculumList()`: the count of items without an entry in `usesOf()`, in all and per block, "everything is planned", without dividers and without what only shows through; a planned item keeps its full ink
- [x] 5.2 "Show only these" as a field of the view: hides planned items, dividers and empty blocks and semesters and says that it is narrowed; `addItem` and the drop work out the neighbour that takes the focus before they send; Undo brings the item back
- [x] 5.3 Styles, keys in both BabelEdit files, and browser checks for the panel beside a lesson plan and beside a lesson log

## 6. The curriculum's page (D10)

- [x] 6.1 `PATCH /exam/api/curriculum-items/:id` accepts `path`, through `withCurriculumChange`: this item only, place and note kept, the planned settings copied for graded work of the same type, `sweepSetups` afterwards. Verify with unit tests, Undo, a path that names no page and unchanged lesson plans and lesson logs included
- [x] 6.2 Pages that are gone: the count in a block's head, the line above the semesters with the way to the first and the link to the references page, "Choose another page" on the brick with the focus back on it
- [x] 6.3 Blocks fold, and a semester folds or unfolds all: ids in `localStorage` per curriculum, items kept in the document with `hidden`, the state told to assistive technology, the head as drop target; a block unfolds when the page leads to one of its items, a step by keyboard into it included
- [x] 6.4 The empty curriculum: the first step in words, the first semester's field open once with the focus, then the focus on the new block's "Add pages"
- [x] 6.5 `listCurricula` gets an option, set by the route only, that adds the number of lesson plans and of pages that are gone; the list shows both. Verify that the MCP tool `list_curricula` answers what it did
- [x] 6.6 Styles, keys in both BabelEdit files, and browser checks in the curricula and lesson plans group for the scenarios of the `curriculum` delta

## 7. The picker (D11)

- [x] 7.1 `pickPages({ courseId, inUse })`: a page's row says in which blocks it stands, as part of its name; only the curriculum's page passes the map
- [x] 7.2 A folder's check box before its `details`, its state derived from the set of ticks (all, some, none, disabled), refreshed without redrawing the tree; pages already in the curriculum are left out and counted; the dialog says how many pages are ticked
- [x] 7.3 "Tick all N shown" while a search is typed; ticks survive clearing the search; `pickHandout` stays as it is
- [x] 7.4 Styles, keys in both BabelEdit files, and browser checks for the scenarios of the `corpus-picker` delta, the pages added in the tree's order

## 8. Check and commit groups 1 to 7

- [x] 8.1 Contrast of the new warnings and controls in `test/exam-brick-contrast.test.js`; measure the layout of the three pages and the students' page once in headless Firefox
- [x] 8.2 Run the unit tests and the two browser groups, then commit, so that the change marks have a commit of their own (D1)

## 9. Change marks: recording (D2)

- [ ] 9.1 Migration `057-planning-change-marks.sql`: the four nullable columns on `curriculum_item`, `forecast_entry` and `plan_entry`, the table `planning_visit`, the three delete triggers. Verify that it runs on a database with entries and a closed year and changes no row
- [ ] 9.2 New `exam/planning-marks.js` with `recorded(db, record, by, change, { rewritten })`; task bricks and dividers left out, week notes included. Unit tests: added, note changed, moved, pushed, reordered, held, a whole rewrite with one difference, reused ids, two entries of the same content, a refused change that records nothing
- [ ] 9.3 Call it from every writing route in `exam/routes-plan.js`, inside `withPlanChange`, `withCurriculumChange` and `withForecastChange`; a copied lesson plan, whose id is known only after the change, and entries taken over from a lesson plan count as added. Verify that Undo is still accepted and brings the earlier author and time back
- [ ] 9.4 Call it from every writing tool in `exam/mcp-tools/planning.js` with `via: "mcp"`, the whole writers with `rewritten: true`; schemas and answers unchanged
- [ ] 9.5 A unit check that calls every planning route and tool that writes content and expects a stamp, and that a corrected path on the references page leaves the stamps alone

## 10. Change marks: visits and the page (D3, D4)

- [ ] 10.1 `POST /exam/api/planning-visits`, `GET /exam/api/planning-visits/:kind/:id` and `POST …/seen` with the page's own rights. Unit tests with a set clock: the first visit, a reload after 10 minutes, a return after 30 minutes and more, one's own writes on the page and over MCP, a closed year, a record one may not read, visits deleted with their record, no other teacher's visit in any answer
- [ ] 10.2 The three teacher pages report the visit once per page load and read the marks with each `refresh()`; the students' page and the preview as a student do neither
- [ ] 10.3 The word "New" or "Changed" after the kind's tag, with who, when and "by an assistant" as title and in the brick's description; it goes when the entry is edited
- [ ] 10.4 The line above the record: the number and the visit's date, "show only these", "mark all as seen"; narrowing hides the rest with `hidden`, unfolds a folded block for its marked entries, lets `neighbour()` skip hidden rows, moves the choice to the first marked lesson and ends with the same control or Escape; both outcomes announced
- [ ] 10.5 Styles, keys in both BabelEdit files, and the word's contrast of at least 4.5:1 in light and dark mode in `test/exam-brick-contrast.test.js`
- [ ] 10.6 Browser checks on a curriculum, a lesson plan and a lesson log for the scenarios of the `planning-change-marks` delta, with a second teacher account and a write over MCP

## 11. Docs, pictures and wrap-up

- [ ] 11.1 `docs-exam-module.md`: the three planning sections, the picker and the change marks; `docs-mcp.md`: a write over MCP is marked on the page as an assistant's; `AI/architecture.md`: `plan-rows.js`, `planning-marks.js` and `planning_visit`
- [ ] 11.2 `test/coverage-map.json` for the new and the guarded files touched
- [ ] 11.3 "After" pictures and measurements as in 1.1; note every difference that was not intended, and look at the marks once in headless Firefox
- [ ] 11.4 Run the unit tests and the two browser groups; ask Gerald before the full `npm test`
