## 1. Before the work

- [x] 1.1 Read UC-M5, UC-T5, UC-M3 and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 Check design 2, 4 and 5 against the code: that `loadPlan`, `sittingsOf` and `forecastLayout` write nothing; what `owed`, `courseScope` and `coveredEarlier` answer for a course of an earlier year; note what differs before writing code

## 2. The derivation

- [x] 2.1 `exam/forecast.js`: `layForecast` answers the lessons without room beside their number; `exam/plan.js`: `comingOf` (design 2); unit tests in `test/exam-forecast.test.js` and `test/exam-plan.test.js`, among them that the read changes no row
- [x] 2.2 `exam/takeover.js`: `assessedOverStretches`, used by `compareLine` with unchanged answers (design 4)
- [x] 2.3 `exam/coverage-forecast.js`: `forecastOfClass` with the legal competences of this year, states, reasons, later grades, lessons left, several courses (design 1, 3, 5, 6)
- [x] 2.4 Open from earlier years and the grades nothing is known of
- [x] 2.5 `forecastOfProgramme` with the classes the session sees and the counts; measure it with a full programme of courses
- [x] 2.6 `test/exam-coverage-forecast.test.js` for every scenario of the first four requirements of `coverage-forecast`

## 3. The page Coverage

- [x] 3.1 `exam/routes-board.js`: `forecast` in the page's data and the route for one class; refused to students and for a class the session does not see; tests in `test/exam-board-routes.test.js`
- [x] 3.2 `exam/client/floor.js` and styles: the section, its first statement, classes and subjects, reasons, the folded lists, the links; the opening sentences
- [x] 3.3 Translations in `i18n/de.json` and `i18n/en.json` with the same keys, for the page, the sheet and the lesson log

## 4. The teacher's places

- [x] 4.1 `exam/client/class-curriculum.js`: the forecast in the subject's sheet on a class's board, told by today
- [x] 4.2 `exam/client/plan.js`: the notice in the row of head with its names on demand, following every change; none in the preview as a student
- [x] 4.3 UI pass with the skill `impeccable` over the three places: a warning with each reason, nothing falling out, no lesson plan, open from earlier years; light and dark scheme, 390 px, keyboard and screen reader names; measure the layout headless in Firefox as well
- [x] 4.4 Browser checks for the scenarios of "Coverage tells the classes of this school year", "The board and the lesson log tell the teacher" and the added one of `legal-competence-floor`

## 5. MCP

- [x] 5.1 `check_coverage_forecast` in `exam/mcp-tools/programmes.js` with its description; the line in `check_competence_floor` that says where held and assessed are told names it
- [x] 5.2 The server's instructions (tools that only read), the `/ai` page, `docs-mcp.md`; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools`

## 6. Docs and check

- [x] 6.1 `AI/use-cases/`: UC-M5 (the forecast and the second half of the AV's list), UC-T5, UC-M3, README, `gaps.md` (what stays open: another subject steps in, no message)
- [x] 6.2 `AI/architecture.md` and `docs-exam-module.md`: the module, the states, and how it stands to the floor, the board's key date and the gradebook's coverage
- [x] 6.3 Run the unit tests and the browser groups of the board, the lesson log and the page Coverage; add `coverage-forecast` to `AI/memory/test-full-run-state.md`; ask Gerald before a full `npm test`, naming the changes since the last full run
- [x] 6.4 `openspec validate coverage-forecast --strict`

## 7. Rollout

- [ ] 7.1 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [ ] 7.2 On htl.dev: read the forecast of `Informatik` and report to Gerald the classes with a warning and the courses without a forecast; compare one board and one lesson log with before the deploy
