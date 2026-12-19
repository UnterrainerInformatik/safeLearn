## 0. Precondition

- [ ] 0.1 planning-names-and-tabs is archived (its deltas add `exam-navigation` "The bar opens lists of further pages" and `mcp-planning-tools` "The planning tools carry the planning records' names", which this change modifies); `git fetch` and check the state against origin

## 1. Schema

- [x] 1.1 `exam/migrations/048-several-forecasts.sql` with `-- foreign_keys: off` (D1): table `forecast`; one forecast per curriculum with lessons, named after the curriculum, `per_week` from `forecast_per_week`; `forecast_lesson` rebuilt onto `forecast_id` keeping its ids and its index; `forecast_entry.origin_id`; `course.forecast_id` set where `course.forecast = 1` (the closed-year trigger dropped and recreated around that statement, as in 014); `course.forecast` and `curriculum.forecast_per_week` dropped; header comment in the style of 045/046
- [x] 1.2 Migration check: a database at 047 with two curricula (one with a forecast and two courses, one switched on, one in a closed year switched on; one curriculum without lessons) migrates to one named forecast, the same lesson and entry ids, both switched-on courses pointing to it, and none for the other curriculum

## 2. Server

- [x] 2.1 `exam/forecast.js` (D2): every function by forecast id; `getForecast` with `name`, `curriculum`, `perWeek`; `listForecasts`, `createForecast`, `copyForecast` (sets `origin_id` to the source's `origin_id ?? id`), `renameForecast`, `deleteForecast` (clears `course.forecast_id` in open years, answers the courses in scope); `setForecast` replaces by id or creates from curriculum and name; name checks (1-80, unique per curriculum, NOCASE) with i18n errors
- [x] 2.2 `exam/plan.js` (D2, D4): `forecastLayout` by `course.forecastId`; take-over stores the lineage key in `forecast_entry_id`; coverage of a text matches on the lineage key; `backToForecast` refuses without a chosen forecast
- [x] 2.3 `exam/classes.js`: the course view carries `forecast: { id, name } | null` and the curriculum's `forecasts`; `updateCourse` takes `forecastId` (belongs to the resulting curriculum, else refused), a changed curriculum without one clears it; closed year refused as today; copying into the next year does not copy it
- [x] 2.4 `exam/curriculum.js`: `getCurriculum` carries `forecasts` with `courses` and `own` (D3); `deleteCurriculum` unchanged in effect (cascade), its answer still names the courses
- [x] 2.5 `exam/undo.js`: `withForecastChange` per forecast id; `forecastItemNames` over every forecast of the curriculum
- [x] 2.6 `exam/references.js`: forecast entries reach their curriculum through `forecast`; the repair covers every forecast of the curriculum
- [x] 2.7 `exam/home.js` and the students' view: read the course's chosen forecast (no visible change)
- [x] 2.8 `exam/routes-plan.js` (D3): page `/exam/forecasts/:id`; `/exam/curricula/:id/forecast` redirects to the only forecast or the curriculum, keeping the query; API `/api/forecasts/:id` (GET, PUT name/perWeek, DELETE), `POST /api/curricula/:id/forecasts` (create, copy, copy and choose for a course with the class scope and open-year checks in one transaction), lessons, move, shift by forecast id; the old curriculum-keyed forecast routes removed
- [x] 2.9 `exam/bar.js`: the Planning list's Lesson plan entry opens `/exam/forecasts/<course.forecastId>` and is left out without one

## 3. Client

- [x] 3.1 `exam/client/curriculum.js`, curriculum page: section "Lesson plans" listing each forecast with its courses, linked with `?course=<own>` or `barQuery()`; "New lesson plan" with a name field (D5)
- [x] 3.2 `exam/client/curriculum.js`, forecast page: heading with the forecast's name and its curriculum as a link; lessons a week of the forecast; Rename inline, Copy dialog (name prefilled, "Use for <class> <subject>" ticked when the bar's course chose it and its year is open; opens the copy), Delete with a confirmation naming the courses; Undo scoped to the forecast; keyboard as before
- [x] 3.3 `exam/client/classes.js` (course page) and `exam/client/plan.js` (lesson log): a "Lesson plan" select (none + the curriculum's forecasts) instead of the checkbox, saved on change, disabled in a closed year; the texts for no curriculum / no lesson plan with the link to the curriculum
- [x] 3.4 `i18n/en.json`, `i18n/de.json`: new and changed keys (list heading, new, copy, rename, delete, confirmation, "Use for", select label, none, errors for names and a foreign forecast), the same keys in both files (BabelEdit); no *Forecast*, *Prognose*, *Stundentabelle* in any value

## 4. MCP and skill

- [x] 4.1 `exam/mcp-tools/planning.js` (D6): `list_lesson_plans`; `get_lesson_plan({ lessonPlanId })`; `set_lesson_plan` by `lessonPlanId` or `curriculumId` + `name`, refusing `curriculumId` without `name` and both ids; descriptions, including what `lessonPlanEntryId` names after a copy
- [x] 4.2 `exam/mcp-tools/school-year.js`: `update_course.lessonPlanId` (nullable) instead of `showLessonPlan`; `get_course` with `lessonPlan` and the curriculum's `lessonPlans` instead of `showLessonPlan` / `hasLessonPlan`; descriptions
- [x] 4.3 The server's instructions name `list_lesson_plans` and the choice by id
- [x] 4.4 `skills/generate-lesson-plan/` (SKILL.md, README.md): list the lesson plans first, ask "new (name?) or overwrite (which?)", write with `curriculumId` + `name` or `lessonPlanId`; offer to choose the new one for the teacher's course with `update_course`; bump the skill's version
- [x] 4.5 Search secureLectures' Nextcloud instance skills for `set_lesson_plan`, `get_lesson_plan`, `showLessonPlan`, `hasLessonPlan` and list the hits for Gerald

## 5. Checks

- [x] 5.1 Update `test/exam-forecast.test.js`, `test/exam-plan.test.js`, `test/exam-home.test.js`, `test/exam-references.test.js`, `test/exam-class-scope.test.js`, `test/mcp-tools.test.js`, `test/mcp-endpoint.test.js` to forecasts by id and the course's choice
- [x] 5.2 New unit checks: two forecasts of one curriculum stay apart; a name used twice (any case) refused, in another curriculum allowed; a course chooses one, a foreign one refused, a changed curriculum clears it; delete clears open-year courses only; copy keeps lessons, entries, notes and lessons a week; coverage after switching to a copy and to a copy of a copy (the `Test 1` scenario); Undo restores only its own forecast; references repair across two forecasts
- [x] 5.3 New MCP checks: `list_lesson_plans` with courses in scope; `set_lesson_plan` create, overwrite, `curriculumId` without `name` refused and nothing changed, a `courseId` call refused; `update_course` with `lessonPlanId` and with a foreign one
- [x] 5.4 Browser checks (curricula and lesson plans group): the curriculum page's list with courses; opening with one own course chooses it in the bar, with several keeps the bar; create, rename, copy with "Use for", delete with confirmation; the select on the course page and the lesson log; the bar's Lesson plan entry opens the chosen one and is absent without one; the old `/exam/curricula/:id/forecast` link
- [x] 5.5 `test/coverage-map.json` for the new migration and touched files; `test/coverage.test.js` passes

## 6. Documentation

- [x] 6.1 `docs-exam-module.md`: several lesson plans per curriculum, the course's choice, copy/rename/delete, the new route
- [x] 6.2 `docs-mcp.md`: `list_lesson_plans`, `get_lesson_plan` / `set_lesson_plan` by lesson plan, `update_course.lessonPlanId`, `get_course` fields; a note on the breaking change
- [x] 6.3 `AI/architecture.md`: schema (`forecast`, `course.forecast_id`, `origin_id`), routes, MCP tools

## 7. Verification

- [x] 7.1 Unit group and the targeted browser groups (curricula and lesson plans, timetable, start page, course page)
- [x] 7.2 Measure the curriculum page's list and the forecast page's head in Chromium and Firefox at 1440 and 390 px, light and dark
- [x] 7.3 Ask Gerald before the full `npm test`
