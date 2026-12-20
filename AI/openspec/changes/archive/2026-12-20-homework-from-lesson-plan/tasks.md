## 1. Database and following due date

- [x] 1.1 Migration `exam/migrations/053-homework-due-follows.sql`: `assessment.due_follows INTEGER NOT NULL DEFAULT 0`, then set it to 1 for homework whose `held_on` is exactly `visible_from` + 7 days with a handout path (design D5)
- [x] 1.2 `followDue(db, id)` (in `exam/homework.js`): a following homework with a visible-from day gets `held_on = visible_from + 7`, then the column date effects as today (`reconcileCourseTasks`, submission deadline). Call it from `setHomeworkVisibleFrom` and from `setHomeworkHandout` when a path is set
- [x] 1.3 `createColumn`/`updateColumn` in `exam/gradebook.js` for homework: a date given → `due_follows = 0`; create with `visibleFrom` and no date → date = visibleFrom + 7, `due_follows = 1`; update with an empty date → `due_follows = 1` and follow now; a homework without a handout still needs a date. The column read answers `dueFollows` for homework
- [x] 1.4 Unit tests for the scenarios of "A homework's due date follows its hand-out day unless set by hand" (handed out later, typed date stays, back to following, homework from before) and for the migration's rule

## 2. Lesson plan layout: planned homework and coverage

- [x] 2.1 `plannedHomework(forecast)` in `exam/forecast.js`: the first occurrence of each HW page in the lesson plan's order (design D1)
- [x] 2.2 `coveredEntries` with lineage first, count second, planned homework only by lineage. `layForecast` takes the course's homework handout paths and drops suppressed entries from `shown` without counting them for `reached` (design D2)
- [x] 2.3 Unit tests for `coveredEntries`/`layForecast`: a page in three lessons (count unchanged), a page taken over by id from a later lesson, a shortened takeover reaching lesson 39, a planned homework shown, the correction occurrence as a page, a planned homework already handed out by hand (not shown, `reached` unchanged), a lesson whose entries are all suppressed still taking its open lesson
- [x] 2.4 `forecastLayout` in `exam/plan.js`: plan rows include task bricks' `forecast_entry_id`, and the course's homework handout paths are passed in. Shown entries carry `plannedHomework { path, title, dueDate }`, and the computed planned due brick goes into its lesson, or into the week's Info (design D3). `studentPlan` passes both without links

## 3. Takeover creates the homework

- [x] 3.1 `takeOver`: a shown planned homework creates the homework (column, handout, visible-from, following due date, name from the handout) and inserts its hand-out brick at the entry's place with `task_anchor` and `forecast_entry_id`, in the same transaction. After commit the submission platform's assignment is created as for a new homework column. The answer carries `homework: [{ id, name, dueDate }]` (design D4)
- [x] 3.2 `backToForecast` keeps the created homework and its bricks (task bricks already stay; check the hand-out brick's lineage keeps the planned homework covered)
- [x] 3.3 `withPlanChange` (`exam/undo.js`) snapshots and restores the course's homework `held_on`, `due_follows` and `visible_from`, and deletes homework created inside the change. Refuse with `changed` when such a homework has results, notes or another handout (design D6)
- [x] 3.4 Unit tests: taking over the planned homework (column, dates, brick position, name), Undo deleting it, Undo refused after a result was entered, back to the forecast keeping it

## 4. Moving bricks moves dates

- [x] 4.1 `followMovedBricks(db, course, before)` in `exam/plan.js`, called inside `movePlan`, `shiftPlan` and `setLessonPlan`. It applies the hand-out rule (target ≥ today, handout not yet visible → visible-from and anchor follow, then `followDue`) and the due rule (drag or MCP move → `due_follows = 0`; shifts and lesson/week moves don't pin). Projects are unchanged (design D6)
- [x] 4.2 The plan routes and MCP answers report the homework whose dates changed. The client notice names them ("Ausgabe/Abgabe verschoben")
- [x] 4.3 Unit tests for the lesson-log-tasks scenarios: handing out a week later (with Undo), a pinned due date staying, a handout already visible, a push carrying the date along, a project's brick

## 5. MCP

- [x] 5.1 `set_lesson_log` (`exam/mcp-tools/planning.js`, `setLessonPlan`): optional `lessonPlanEntryId` per page or text entry, stored as lineage. A planned homework entry creates the homework (D4). Refusals: an entry not of the chosen lesson plan, an entry sent twice, a homework handed out already (named with its column). The answer names the created homework
- [x] 5.2 `get_lesson_log`: task bricks carry `taskId` and `handoutPath`; pages carry `coveredByTask { taskId, kind, name }`; entries carry `lessonPlanEntryId` when taken over; shown entries carry `plannedHomework { entryId, dueDate }`, and lessons carry `plannedDue` (design D7)
- [x] 5.3 New tool `edit_lesson_plan` with the operations add, remove, move, note, addLesson and removeLesson, all or nothing, on the existing single-entry functions in one transaction. It answers like `get_lesson_plan`, with the rights of the lesson plan's page, and is registered as changing data in the server instructions' list
- [x] 5.4 `set_lesson_plan` description: new ids, what happens to taken-over entries and the reached lesson, and a pointer to `edit_lesson_plan`
- [x] 5.5 `create_column`/`update_column` (`exam/mcp-tools/gradebook.js`): describe date = due date and `visibleFrom` = hand-out day; accept `visibleFrom` without `date` for a homework; an empty `date` makes it follow; the answer carries `dueFollows` and the `REPO_LINK` warning for a course bound to a classroom (design D7)
- [x] 5.6 Extend `test/mcp-tools.test.js`: a shortened takeover, taking over the planned homework, a homework handed out already, `handoutPath`/`coveredByTask` in the read, `edit_lesson_plan` keeping ids and refusing all-or-nothing, a homework by its hand-out day, the `REPO_LINK` warning

## 6. Client

- [x] 6.1 `exam/client/plan.js` / `held-controls.js`: the planned hand-out and due bricks are drawn in the task brick's look, pale and dashed, with the words "geplante HÜ", the handout's title and the due date. They are not draggable, and the students' page shows them without links
- [x] 6.2 The takeover answer shows a notice naming the created homework and its due date, and Undo works as for every plan change
- [x] 6.3 Gradebook column dialog (`exam/client/gradebook.js`): for a homework with a handout the due date can be emptied, with the derived date as placeholder and a help line that an empty date follows the hand-out day
- [x] 6.4 i18n keys in `de.json` and `en.json` (BabelEdit format) for planned bricks, the takeover notice, moved dates and the dialog help line. Check `test/exam-brick-contrast.test.js` for the planned bricks in light and dark mode

## 7. Verification and docs

- [x] 7.1 Browser tests in `test/exam-forecast.test.js`: a planned homework shows through with its planned due brick; taking it over creates the column and the brick; Undo removes it; a homework created by hand suppresses it
- [x] 7.2 Browser tests in `test/exam-lesson-log-tasks.test.js`: dragging a not-yet-visible hand-out brick moves visible-from and due date; dragging the due brick pins; Undo restores the dates
- [x] 7.3 Browser test in `test/exam-homework.test.js` or `test/exam-gradebook.test.js`: emptying a homework's due date in the dialog follows the hand-out day
- [x] 7.4 Update `test/coverage-map.json` for the new and changed files, and `AI/architecture.md` (planned homework, following due date, `edit_lesson_plan`)
- [x] 7.5 Add the parts left out as a new entry to `AI/open-proposals.md`: a due element in the lesson plan, a gradebook read without students, the hint for homework columns without a handout. The source entry itself is deleted at archive (proposal-intake)
- [x] 7.6 Ask Gerald before the full `npm test` ([[test-runs-targeted-first]], state in `test-full-run-state`); otherwise run `npm run test:unit` and the touched browser groups; measure the planned bricks in Firefox headless as well ([[gerald-uses-firefox]])
