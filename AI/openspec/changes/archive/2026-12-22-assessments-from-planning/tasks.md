## 1. The panel (stands on its own)

- [x] 1.1 `usesOf` instead of `countsOf` in `exam/client/plan.js` for both views (D9)
- [x] 1.2 The item unfolds its lessons: dates in the lesson log, semester and number (with the date when shown) on the lesson plan; a date scrolls there, chooses the lesson and highlights the brick; Escape closes; one open at a time; the open item survives a redraw
- [x] 1.3 "Add to the chosen lesson" as the list's first action; remove adding by click and Shift + click
- [x] 1.4 Dragging from the panel: `enableGridDrag` accepts panel items, `sourceOf`/`targetAt`/`dropAt` in `PlanView` and `ForecastView` add at the dropped position; mouse and touch
- [x] 1.5 Highlight all bricks of the item pointed at or focused, and the single brick of a date (`coupleTaskBricks` generalised)
- [x] 1.6 i18n de/en, `css/exam.css`; harness helper `addFromPanel` and the checks that fill by clicks; new browser checks for the drop's position, the list, the jump and the highlight

## 2. Data

- [x] 2.1 Migration `056-planned-assessments.sql` with closed-year triggers on `course_planned` (D2); migration test: existing rows unchanged
- [x] 2.2 `exam/planned.js`: `plannedKindOf`, reading and writing `planned_setup` by path or id, its categories, usable questions
- [x] 2.3 `exam/curriculum.js`: the online test as an item (add, rename, remove, `setCurriculum` matching by title and keeping settings not sent); the item view with `setup`
- [x] 2.4 `exam/forecast.js`: online tests as entries; copies keep `setup_id`; unused setups go
- [x] 2.5 `exam/references.js`: a corrected path also moves `planned_setup` and `course_planned`
- [x] 2.6 Undo of curriculum and lesson plan changes keeps setups and `setup_id`
- [x] 2.7 Unit tests for 2.2 to 2.6

## 3. Laying out and creating

- [x] 3.1 `plannedAssessments(forecast)` for all types; `coveredEntries`, `handedOutEntries` and `layForecast` as D4; short sittings leave a lesson open
- [x] 3.2 `createPlanned` per type with the defaults of D3, handed to `plan.js` like today's maker
- [x] 3.3 `takeOver` and `setLessonPlan` create every type; waiting rows (`awaits`); "Create now"; refusal for a lesson that is over
- [x] 3.4 Every reader of `plan_entry` treats a waiting row rightly: never held, no "Reached up to", moves with its lesson, not counted as still to check off, marked in the students' plan as planned
- [x] 3.5 "Not in this class" and dragging back in (D7)
- [x] 3.6 `withPlanChange` restores and deletes tests, sittings and projects (D8)
- [x] 3.7 Repositories after the commit: homework with the item's template; short test and test only with a template or `REPO_LINK`; a project after its kind is chosen
- [x] 3.8 Routes of D10; sittings announced after the commit
- [x] 3.9 Unit tests: defaults per type, consecutive lessons, coverage of existing logs unchanged, waiting for each reason, skip and return, Undo and its refusals, short sittings

## 4. Readiness and warning

- [x] 4.1 `readinessOf` with all keys of D5, file contents cached by modification time; in the answers for curriculum, lesson plan and lesson log
- [x] 4.2 `confirmed_at`: "That is right" and "Keep all"
- [x] 4.3 `unprepared` answers `questions-missing`; start page and course page say it and lead to the lesson
- [x] 4.4 `minutesFor(questions)`, 1.5 minutes each, shared by server and client; the test's page proposes it for an online test's first sitting and offers it on a planned one (D12)
- [x] 4.5 Unit tests per key and for `minutesFor`; a browser check of the proposal

## 5. Client

- [x] 5.1 `exam/client/planned.js`: icon with words, dialog in its three forms (D6)
- [x] 5.2 Curriculum page: icon on graded items; "Add an online test" with proposed units; adding graded work always asks for its file
- [x] 5.3 Lesson plan page: icon and dialog; online tests as bricks
- [x] 5.4 Lesson log: planned and waiting bricks of every type, icon on created homework, tests and projects, "Create now", "Not in this class", the take-over notice naming what was created and what waits
- [x] 5.5 Dropping graded work from the panel into the lesson log creates it
- [x] 5.6 Students' plan: planned graded work without icon, link or action
- [x] 5.7 i18n de/en (BabelEdit format), light and dark, 390 px, contrast of the icon

## 6. MCP and skills

- [x] 6.1 `get_curriculum`, `set_curriculum`, `set_planned_setup`, the lesson plan tools and `get_lesson_log`/`set_lesson_log` as D11; server instructions in `middlewares/mcp/ai-page.js`
- [x] 6.2 Skills `generate-lesson-plan` (graded work, online tests with units) and `generate-online-test-questions` (ask for the scope of a waiting online test)
- [x] 6.3 Tests in `test/mcp-tools.test.js` and `test/mcp-skills.test.js`

## 7. Verification and docs

- [x] 7.1 Browser checks: taking over each type; an online test without questions waits, warns and is created afterwards; too many questions; settings changed on each of the three pages; "Not in this class" and back; Undo
- [x] 7.2 `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`, `test/coverage-map.json`
- [x] 7.3 `npm run test:unit` and the touched browser groups; layout measured in Firefox headless as well ([[gerald-uses-firefox]]); ask Gerald before the full `npm test` ([[test-runs-targeted-first]]) and note the change in `test-full-run-state`
