## 1. Data and lesson plan

- [ ] 1.1 Migration `exam/migrations/054-homework-due-element.sql`: `forecast_entry.role` (NULL or `due`) and `assessment.due_entry_id` (D1, D3). Migration test: existing rows unchanged
- [ ] 1.2 `exam/forecast.js`: read due entries as `{ dueOf, title }`. Validate on `setForecast`, `editForecast` and the lesson plan page's moves: same semester, after the planned homework, at most one per path. Removing the planned homework's page deletes its due entry. Add errors `exam.errors.forecast.dueWithoutHomework` / `dueTwice` / `dueBefore`. Copies keep due entries with `origin_id`
- [ ] 1.3 Every reader of `forecast_entry.path` skips `role = 'due'` as a page: `plannedHomework`, material counts, the curriculum's block counts. The references page still counts the path as referenced
- [ ] 1.4 Unit tests in `test/exam-forecast.test.js`: set and refused due elements, removal with the page, a copy keeping it, `edit_lesson_plan`-style operations

## 2. Layout and the due date

- [ ] 2.1 `layForecast`: a due entry takes its lesson's place and is covered by lineage only; `plannedHomework` carries its `due` (D2)
- [ ] 2.2 `forecastLayout` in `exam/plan.js`: the planned due brick on the lesson the due entry lands on, with that date as `dueDate`, falling back to + 7 days; the due ghost `{ dueOf, title, dueDate }` and the hand-out ghost's `dueDate` from it; `studentPlan` likewise without links
- [ ] 2.3 `createPlannedHomework` stores `due_entry_id` and starts with the due lesson's date; `followDue` skips lesson-following homework; `updateColumn` with an empty date keeps `due_entry_id` (D3)
- [ ] 2.4 `followDueLessons(db, course, layout)` before `reconcileTasks` on plan reads and writes. It writes `held_on` with `windowOnRedate` when the date differs, drops `due_entry_id` when the entry no longer lands on a dated lesson, and never touches a closed year (D4)
- [ ] 2.5 Taking over the due lesson (`takeOver`, `setLessonPlan` with the due entry's `lessonPlanEntryId`): fix `held_on` to the lesson's date, set `due_follows = 0`, point the due task row at the lesson with `forecast_entry_id` = lineage; nothing is taken without the homework (D5). `withPlanChange` snapshots `due_entry_id`
- [ ] 2.6 Unit tests (`test/exam-forecast.test.js`, `test/exam-homework.test.js`, `test/exam-lesson-log-tasks.test.js`): the planned due brick in the due lesson; a cancelled lesson moving a taken-over homework's due date; the due lesson taken over fixing it; a typed date staying; the due element removed keeping the date and then + 7; the hand-out brick dragged not moving a lesson-following date; Undo

## 3. Matching columns without a handout

- [ ] 3.1 `titleMatches(name, title)` with the material-names normalisation (D6), and unit tests
- [ ] 3.2 `GET /exam/api/courses/:id/plan/homework-without-handout?path=…` (matching first) and `POST /exam/api/courses/:id/plan/match-homework` with Undo (D6); refusals for another course, a column with a handout, a closed year, or a path that is no planned homework
- [ ] 3.3 Unit tests for the routes' functions: the column gets the handout, the planned homework disappears, Undo, the refusals

## 4. MCP

- [ ] 4.1 `get_gradebook` with `students: false` (D7) and `handoutSuggestion` for homework columns without a handout (exactly one match); descriptions
- [ ] 4.2 `get_lesson_plan`/`set_lesson_plan`/`edit_lesson_plan` with `dueOf`; `get_lesson_log` with due ghosts and `candidates`; descriptions and the server instruction text in `middlewares/mcp/ai-page.js`
- [ ] 4.3 Tests in `test/mcp-tools.test.js`: the gradebook without students (no student names in the answer), `handoutSuggestion`, due elements written and refused, `candidates`, a homework taken over over MCP following its due lesson

## 5. Client

- [ ] 5.1 Lesson plan page (`ForecastView` in `exam/client/plan.js`): the due element as "Due: <title>" in the task colour; "Set due …" on a planned homework's page (lesson choice in its semester, moving an existing due element); moving and removing it like an entry; refusals shown
- [ ] 5.2 Lesson log: the due ghost drawn as the planned due brick; the planned hand-out brick's menu "Belongs to an existing homework …" with its dialog (matching columns first and marked, name and due date), absent without such columns; notice with Undo
- [ ] 5.3 i18n keys in `de.json` and `en.json` (BabelEdit format) for the due element, "Set due …", the matching dialog and the new errors

## 6. Verification and docs

- [ ] 6.1 Browser tests in `test/exam.test.js` (group "curricula and lesson plans"): a due element set on the lesson plan's page moves the planned due brick; a homework taken over follows a cancelled lesson; a column without a handout matched from the planned brick, with Undo
- [ ] 6.2 Update `test/coverage-map.json` and `AI/architecture.md` (due element, `due_entry_id`, `followDueLessons`, matching, `get_gradebook` without students)
- [ ] 6.3 Ask Gerald before the full `npm test` ([[test-runs-targeted-first]], state in `test-full-run-state`); otherwise run `npm run test:unit` and the touched browser groups; measure the due element and the matching dialog in Firefox headless as well ([[gerald-uses-firefox]])
