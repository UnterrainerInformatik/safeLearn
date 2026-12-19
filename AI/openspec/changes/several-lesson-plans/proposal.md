Source: AI/open-proposals.md — **Mehrere Stoffplanungen pro Lehrplan, der Kurs wählt eine** (category "Planung")

## Why

Today a curriculum has exactly one lesson plan (*Stoffplanung*; `forecast_lesson.curriculum_id`), and a course can only show it or hide it (`course.forecast`, a boolean). A teacher or a pair of teachers who teach the curriculum differently can only change that one lesson plan, and that change reaches every course of the curriculum. Gerald decided on 2026-12-18 that a curriculum gets any number of named lesson plans, and that each course chooses one of them.

## What Changes

- **A curriculum holds any number of lesson plans**, each a record of its own with a name that is unique within the curriculum. Each draws only on this one curriculum: anything new goes into the curriculum, not into a lesson plan beside it. The number of lessons a week moves from the curriculum to each lesson plan.
- **A course chooses one lesson plan of its curriculum, or none.** The choice replaces the on/off switch, on the course's page and on the lesson log's page. Several courses can share one lesson plan. Changing the course's curriculum clears its choice, and copying a course into the next school year does not copy it, as today.
- **"We do something different"**: on its page a lesson plan can be copied under a new name, renamed and deleted. The copy dialog offers to switch the bar's course to the copy right away. A lesson log that took texts over from the original keeps counting them as covered in the copy, so the lesson reached does not jump back.
- **The curriculum's page lists its lesson plans** with the courses of the current school year that use them, and a button for a new one. If exactly one of the teacher's own courses uses the chosen lesson plan, opening it makes the bar choose that course. Otherwise the bar keeps its choice.
- **The bar** (Planning → Lesson plan) opens *the course's* lesson plan. It leaves the entry out while the course has chosen none.
- **Rights**: every teacher may do everything, as with curricula. The course's choice follows the class's rights and is frozen in a closed year.
- **Migration 048**: the lesson plan of every curriculum that has one becomes its first named lesson plan, named after the curriculum. Courses that show it today point to it. `course.forecast` and `curriculum.forecast_per_week` go away.
- **MCP, BREAKING for MCP clients**: the new tool `list_lesson_plans` lists them. `get_lesson_plan` takes a `lessonPlanId`. `set_lesson_plan` replaces a lesson plan by `lessonPlanId`, or creates one from `curriculumId` and `name`, and a call with `curriculumId` alone is refused. `update_course` takes `lessonPlanId` (or `null`) instead of `showLessonPlan`. `get_course` carries `lessonPlan` (`{ id, name }` or `null`) instead of `showLessonPlan`, and the curriculum's `lessonPlans` instead of `hasLessonPlan`. The core skill `generate-lesson-plan` creates a new lesson plan or overwrites one the teacher names.
- **Routes**: the lesson plan's page moves to `/exam/forecasts/:id`. The old `/exam/curricula/:id/forecast` leads to the curriculum's page, or to its only lesson plan when it has exactly one. The API's forecast routes take the lesson plan's id. Code identifiers keep the word *forecast*, as planning-names-and-tabs decided.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-forecast`: a curriculum carries any number of named forecasts, with the lessons a week per forecast. A course chooses one instead of switching the forecast on. The curriculum's page lists the forecasts and a forecast's page copies, renames and deletes them. Coverage follows a copied entry back to its original.
- `curriculum`: changing a course's curriculum clears the forecast it chose.
- `mcp-planning-tools`: `list_lesson_plans`, and `get_lesson_plan` and `set_lesson_plan` by lesson plan. The course tools carry the chosen lesson plan instead of a switch.
- `exam-navigation`: the Planning list's Lesson plan entry opens the chosen course's lesson plan and is left out while the course has none.

## Impact

- `exam/migrations/048-several-forecasts.sql` (new): table `forecast`, `forecast_lesson` rebuilt on `forecast_id`, `forecast_entry.origin_id`, `course.forecast_id`; drops `course.forecast` and `curriculum.forecast_per_week`.
- `exam/forecast.js`, `exam/plan.js` (`forecastLayout`, coverage, take-over), `exam/classes.js` (`updateCourse`, course view), `exam/curriculum.js` (deleting a curriculum, the course's curriculum), `exam/undo.js` (`withForecastChange` per forecast), `exam/references.js`, `exam/home.js`, `exam/bar.js`, `exam/routes-plan.js`.
- Client: `exam/client/curriculum.js` (the list of forecasts, the forecast page's name, copy, rename and delete), `exam/client/classes.js` and `exam/client/plan.js` (the choice instead of the switch).
- MCP: `exam/mcp-tools/planning.js`, `exam/mcp-tools/school-year.js`, `exam/mcp-tools/shared.js`, the server's instructions; skill `skills/generate-lesson-plan/`.
- `i18n/en.json`, `i18n/de.json` (BabelEdit format).
- Checks: `test/exam-forecast.test.js`, `test/exam-plan.test.js`, `test/exam-home.test.js`, `test/mcp-tools.test.js`, `test/mcp-endpoint.test.js`, `test/exam-references.test.js`, the curricula and lesson plans browser group, `test/coverage-map.json`.
- Docs: `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- Order: **planning-names-and-tabs has to be archived first**, because two of this change's deltas modify requirements that it adds.
- secureLectures: instance skills in Nextcloud that call `set_lesson_plan` or read `showLessonPlan` have to be updated in the same step.
