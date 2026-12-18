## 0. Precondition

- [x] 0.1 Confirm that `curriculum-and-lesson-plan` is applied and archived (`openspec/specs/lesson-plan`, `curriculum` and `mcp-planning-tools` exist) and that its code is on `master`; stop and tell Gerald otherwise

## 1. Storage

- [x] 1.1 `exam/migrations/046-forecast.sql`: `forecast_lesson` and `forecast_entry` as in D1 with their checks (semester 1 or 2, text lengths, path or text), `curriculum.forecast_per_week` (1–10, default 3), `course.forecast` (0 or 1, default 0), `plan_entry.forecast_entry_id` (`ON DELETE SET NULL`), indexes on `curriculum_id` and `forecast_entry.path`
- [x] 1.2 `exam/forecast.js`: read a curriculum's forecast (kinds, `dead`); add and remove a lesson; add, change, reorder and remove an entry; `setForecast` replacing both semesters and the lessons a week in one transaction with every refusal collected (`exam.errors.forecast.*`)
- [x] 1.3 `exam/forecast.js` over `plan-moves.js`: moving an entry, rotating lessons, push (appending a lesson) and pull (removing the last) within a semester (D5)
- [x] 1.4 `exam/classes.js`: `updateCourse` takes `forecast`, refused in a closed year; `getCourse` answers it and whether the course's curriculum has a forecast; `copyCourse` does not copy it
- [x] 1.5 `exam/undo.js`: `withForecastChange`
- [x] 1.6 Unit checks in `test/exam-forecast.test.js`: the scenarios of "A curriculum carries a forecast as a row of lessons per semester" and the data side of "The forecast is edited on a page like a plan" (push grows the semester, pull shrinks it, rotation, lessons a week changes no lesson); deleting a curriculum removes its forecast; Undo and its refusal

## 2. Laying the forecast onto a plan

- [x] 2.1 `exam/forecast.js` `layForecast` as in D2, pure: coverage counted per page and by `forecast_entry_id` for text, `reached`, the open lessons, the ghost entries per lesson, the unfit count, per semester
- [x] 2.2 `exam/plan.js`: `planOf` carries `forecast` per open lesson and `deviation` for a course that uses the forecast (D3); `studentPlan` copies the ghosts through its page resolution and drops the deviation
- [x] 2.3 `exam/plan.js`: `takeOver` (one lesson, up to a lesson) and `backToForecast` (with the dry-run count) through `withPlanChange` (D4)
- [x] 2.4 `unprepared` and the warning on `nextLessonOf` (D6)
- [x] 2.5 Unit checks: every scenario of "The forecast shows through where nothing is planned" (behind the planned weeks, after a push, a page in three lessons, holidays and a test, an open lesson between planned ones, the semester's end, the past), of "The forecast is taken over, and a plan goes back to it", of "The plan tells how far the class is from the forecast" and of "A teacher is warned about an unprepared lesson"; the layout is the same after any plan move that changes no entry count; switching the forecast off leaves `plan_entry` untouched

## 3. Routes

- [x] 3.1 `exam/routes-plan.js`: the forecast API of a curriculum (`GET`, lessons, entries, `PUT …/move`, `PUT …/shift`, lessons a week) for teachers, and the page `/exam/curricula/:id/forecast` behind `teacherPage`
- [x] 3.2 The plan's routes `POST …/plan/take-over` and `POST …/plan/back-to-forecast` with the class scope and `offerUndo`; the course's `forecast` on its existing route
- [x] 3.3 Checks: the rights of the new routes for a teacher, a teacher outside the class (plan routes), an admin and a student; a closed year

## 4. Forecast page

- [x] 4.1 `exam/client/plan.js`: the grid's adapter for a forecast (D5) — semesters, numbered lessons in rows of the lessons a week, no dates, no Info column — with the curriculum panel and its ticks counted from the forecast
- [x] 4.2 Filling with the advancing choice and the new lesson at the semester's end, the entry editor, dragging entries and lessons, push and pull, adding and removing lessons, the lessons-a-week field through `saveStatus`, Undo notices, the keyboard as on the plan
- [x] 4.3 The empty state with "add the first lesson" and the note on deriving over MCP; the link to the forecast on the curriculum's page (`exam/client/curriculum.js`)

## 5. The forecast in the plan

- [x] 5.1 `exam/client/plan.js`: ghost entries in open lessons, pale and marked as forecast with an accessible name, not draggable; "Take over" and "Take over up to here" in the lesson's menu; typing a note takes over first (D4)
- [x] 5.2 "Back to the forecast from here" with the confirmation that names the count, and Undo
- [x] 5.3 The deviation line above the grid (behind, ahead, on course, does not fit); the forecast switch on the plan's page and on the course's page, with what is missing when it cannot be offered (`exam/client/classes.js`)
- [x] 5.4 The students' page: ghosts with the explaining line, no actions
- [x] 5.5 The course page's next lesson: forecast entries, the warning with its reason and "Take over"

## 6. Start page

- [x] 6.1 `exam/home.js`: `lessonsAhead` (D6) — the teacher's lessons of the next seven days that take place, with entries, ghosts, sittings and the warning
- [x] 6.2 The section "Your next lessons" after "Now and this week" in the start page's client: grouped by day, links to the plan's week, the warning and "Take over" with Undo, the count in the heading, the two one-line states, nothing without periods
- [x] 6.3 Unit checks in `test/exam-home.test.js`: the scenarios of the `exam-home` delta as data

## 7. Styles and words

- [x] 7.1 `css/exam.css`: the ghost entry (pale plus a mark that is not colour or opacity alone), the deviation line, the warning, the start page's section, the forecast page's numbered cells; light and dark
- [x] 7.2 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit, same keys): the forecast page, the switch, the ghost's mark and its explanation, take over and back, the deviation sentences, the three warning reasons, the start page's section, the refusals of 1.2
- [x] 7.3 `css/exam.css`: `.sl-exam-plan-tag` and `.sl-exam-plan-cancelled-notice` take `--sl-exam-text` instead of `--sl-exam-text-on-light`, so the tags "Test", "Homework", "Due" and the cancelled-lesson notice are readable on `--sl-exam-surface-notice` in dark mode; a static check in `test/exam-css.test.js`: no rule sets `--sl-exam-text-on-light` on a background that is a theme surface (`--sl-exam-surface*`); measured with 9.5, light and dark

## 8. References, MCP and skill

- [x] 8.1 `exam/references.js`: the place `curriculum` reads `forecast_entry.path` too and corrects both in one action (D8); a check for the scenario "A moved page"
- [x] 8.2 `exam/mcp-tools/planning.js`: `get_forecast`, `set_forecast`; `get_lesson_plan` with `forecast` and `deviation`; `exam/mcp-tools/school-year.js`: `update_course` and `get_course` with `forecast`; the server instructions and the MCP page's text
- [x] 8.3 Checks in `test/mcp-tools.test.js`: every scenario of the `mcp-planning-tools` delta
- [x] 8.4 `skills/generate-forecast/SKILL.md` as in D7, listed with the core skills; the skill manifest check still passes

## 9. Verification

- [x] 9.1 Browser check, forecast page: filling three lessons by clicks, push and Undo, pull, dragging a lesson, lessons a week, the empty state
- [x] 9.2 Browser check, plan: switching the forecast on, ghosts behind the planned weeks, a push moving them along, take over one lesson and up to a lesson with Undo, a note taking over, back to the forecast, the deviation line, switching off
- [x] 9.3 Browser check, students: the ghost with its mark and explanation, replaced by a real entry after the teacher plans the lesson, no actions, the forecast page refused
- [x] 9.4 Browser check, warning: the course page's next lesson with "only the forecast" and take over, a text entry without warning; the start page's section with two days, one unprepared lesson, take over from there, the holiday line
- [x] 9.5 Measure the forecast page and the plan with ghosts at 1440 × 900, and the students' page at 390 px, headless in Firefox against the real CSS, light and dark; check that a ghost is told apart from an entry without colour
- [x] 9.6 Run the affected checks while working; ask Gerald before the full `npm test` at the end

## 10. Documentation

- [x] 10.1 `docs-exam-module.md`: the forecast, how it shows through and moves along (with the out-of-order case of D2), taking over and going back, the deviation, the warning and the start page's section; `docs-mcp.md`: the two tools, the new fields, the skill
- [x] 10.2 `AI/architecture.md`: migration 046, `exam/forecast.js`, the forecast in `planOf`, `lessonsAhead` in `exam/home.js`, the new page and routes, the skill
