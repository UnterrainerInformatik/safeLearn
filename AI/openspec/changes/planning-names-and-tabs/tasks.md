## 1. Names

- [ ] 1.1 `i18n/en.json` and `i18n/de.json`: bar texts Exams/Prüfungen, Questions/Fragen, Planning/Planung, Misc/Allfälliges, Calendar/Kalender, Grading scale on the course page; every `exam.forecast.*` value names the Lesson plan / Stoffplanung, every `exam.plan.*` and `exam.pages.plan` value the Lesson log / Lehrstoff, sentences combining both rewritten one by one (D4); same keys in both files (BabelEdit)
- [ ] 1.2 Search every remaining value for `forecast|Prognose|Stundentabelle|lesson plan` (both files, also `exam-home`, course page, students' page and undo notices) and read each hit against D4
- [ ] 1.3 A unit check: no value of `en.json` or `de.json` holds *Forecast*, *Prognose* or *Stundentabelle*

## 2. The bar

- [ ] 2.1 `exam/bar.js`: tabs Gradebook (with a course), Exams, Questions; the scale tab, the seating button and the Photos tab removed
- [ ] 2.2 `exam/bar.js`: the Planning and Misc entries as listbox positions (D1), their entries decided on the server from the chosen course's curriculum, periods, class, year and photo rights (D2), an empty list not drawn
- [ ] 2.3 `current` for the curricula, curriculum, forecast, plan and calendar pages; the list and its entry marked; the phone's summary line names the marked entry
- [ ] 2.4 `exam/client/bar.js`: an option with `data-href` navigates, one with `data-seating` opens the popup; mouse and keyboard as for positions; the photo import keeps following the bar's choices
- [ ] 2.5 The bar's CSS: the two entries look like tabs, their lists like the positions' lists; measured at 1440 × 900 and 390 px, light and dark, headless in Chromium and Firefox

## 3. The course page

- [ ] 3.1 `exam/client/classes.js`: on a course's page a link Grading scale to `/exam/scale?course=<id>` and a Seating plan button through `seatingButton` (D3)

## 4. MCP and skills

- [ ] 4.1 `exam/mcp-tools/planning.js`: `get_lesson_log`, `set_lesson_log`, `shift_lesson_log` (course), `get_lesson_plan`, `set_lesson_plan` (curriculum); answer fields `forecast…` → `lessonPlan…`; every description in the new names (D5)
- [ ] 4.2 `exam/mcp-tools/school-year.js`: `update_course.showLessonPlan`, `get_course`'s `curriculum.hasLessonPlan`, descriptions renamed
- [ ] 4.3 The server's instructions (`middlewares/mcp/ai-page.js`) in the new names, plus the rule for a managed skill the manifest no longer lists (D6)
- [ ] 4.4 `skills/generate-forecast/` → `skills/generate-lesson-plan/` (`git mv`), its texts and every other core skill that names a renamed tool
- [ ] 4.5 Search secureLectures' Nextcloud instance skills for the old tool names and list the hits for Gerald (they are updated there, not here)

## 5. Checks

- [ ] 5.1 Update the checks that name old labels or tools: `test/exam.test.js`, `test/exam-pool.test.js`, `test/exam-class-scope.test.js`, `test/exam-curriculum.test.js`, `test/exam-forecast.test.js`, `test/exam-plan.test.js`, `test/mcp-tools.test.js`, `test/mcp-endpoint.test.js`
- [ ] 5.2 New checks: the bar's tabs and both lists with and without a course, a course without a curriculum, by keyboard; the course page's two entries; a `set_lesson_plan` call with `courseId` refused and nothing changed; `get_forecast` no longer listed
- [ ] 5.3 `test/coverage-map.json`: new and renamed guarded files (the skill's folder), `test/coverage.test.js` passes

## 6. Documentation

- [ ] 6.1 `docs-exam-module.md`: the bar, the course page, the three names with their routes
- [ ] 6.2 `docs-mcp.md`: the renamed tools and fields, a note on the breaking rename
- [ ] 6.3 `AI/architecture.md`: the bar's lists, the names, the MCP tools

## 7. Verification

- [ ] 7.1 Unit group and the targeted run of the touched checks
- [ ] 7.2 Ask Gerald before the full `npm test`
