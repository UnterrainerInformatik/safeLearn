## Why

The module's bar has grown one tab or button per page: Gradebook, Tests and projects, Question pool, Grading scale, Seating plan and Photos. The planning pages (curriculum, forecast, a course's lesson plan) are not in the bar at all. Their names also do not match what teachers call them: the expected course of the year is the *Stoffplanung*, and what a class actually did is the *Lehrstoff*. Decided by Gerald on 2026-12-18: the bar gets fewer, clearer tabs, and from now on the three planning records are called **Curriculum (Lehrplan)**, **Lesson plan (Stoffplanung)** and **Lesson log (Lehrstoff)**.

## What Changes

- **The bar's tabs.** `Tests and projects` becomes **Exams** (DE *Prüfungen*), and `Question pool` becomes **Questions** (DE *Fragen*). Gradebook stays as it is.
- **Grading scale leaves the bar.** A course's overview page leads to it, next to *Open the gradebook*, the config sheet and the test language.
- **New tab "Planning" (DE *Planung*).** It opens a list like the bar's position lists, with **Curriculum**, **Lesson plan** and **Lesson log**. The entries lead to the chosen course's curriculum, the lesson plan of that curriculum and the course's lesson log. Without a course, Curriculum leads to the list of curricula, and the other two entries are left out.
- **New menu "Misc" (DE *Allfälliges*).** It opens a list with **Seating plan** (with a class chosen; opens the popup as the button does today), **Calendar** (the chosen school year's calendar) and **Photos** (for those who may import them, as today). The separate Seating plan button and Photos tab leave the bar. The seating plan is also offered on a course's overview page.
- **The renaming.** Every visible text, in English and German, uses the new names. Today's *Forecast / Prognose* becomes *Lesson plan / Stoffplanung*, and today's *Lesson plan / Stundentabelle* becomes *Lesson log / Lehrstoff*. This covers page headings and titles, buttons, the mark on entries shown from the lesson plan, the warnings on the start page and the course page, and the students' view.
- **MCP and the core skill, BREAKING for MCP clients.** A course's tools become `get_lesson_log`, `set_lesson_log` and `shift_lesson_log` (today `get_lesson_plan`, `set_lesson_plan`, `shift_lesson_plan`). A curriculum's tools become `get_lesson_plan` and `set_lesson_plan` (today `get_forecast`, `set_forecast`). `update_course`'s `forecast` becomes `showLessonPlan`, and `get_course`'s `curriculum.hasForecast` becomes `hasLessonPlan`. The answers' `forecast` fields get the new names as well. The core skill `generate-forecast` becomes `generate-lesson-plan`. **Two names keep existing with another meaning:** `get_lesson_plan` and `set_lesson_plan` then take a curriculum, not a course. Their arguments differ (`curriculumId` instead of `courseId`), so a stale client gets an error instead of a wrong write.
- **Unchanged:** routes (`/exam/curricula/:id/forecast`, `/exam/courses/:id/plan`, `/exam/my/courses/:id/plan`), database tables and columns, code identifiers, file names and the capability names of the specs (`lesson-forecast`, `lesson-plan`). No migration.
- **Documentation:** `docs-exam-module.md`, `docs-mcp.md` and `AI/architecture.md` use the new names. The specs' running text keeps its terms, and a naming requirement maps them to the new names.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `exam-navigation`: the bar's tabs (Exams, Questions, Gradebook, Planning list, Misc list); the grading scale is no longer a tab; a new requirement fixes the visible names of the three planning records in English and German.
- `seating-plan`: the bar offers the seating plan in its Misc list instead of as a button of its own, and a course's overview page offers it too.
- `mcp-planning-tools`: the tools are renamed after the new names, so `get_lesson_plan` returns a curriculum's lesson plan, and `get_lesson_log` returns a course's lesson log.
- `skill-distribution`: a managed skill the manifest no longer lists (here `generate-forecast`) is named to the teacher with an offer to delete it. Today it would stay installed with the old tool names.

## Impact

- `exam/bar.js` (the tabs, the two lists, the phone's line), `exam/client/bar.js` (opening and closing the lists by mouse and keyboard, as the position lists do), the bar's CSS.
- `exam/client/classes.js`: the course page gets links to the grading scale and to the seating plan.
- `i18n/en.json`, `i18n/de.json`: changed and new keys (BabelEdit format, the same keys in both).
- `exam/mcp-tools/planning.js` and the server's instructions; `skills/generate-forecast/` → `skills/generate-lesson-plan/`, and every skill that names a renamed tool.
- Checks that name the old labels or tools: `test/exam*.test.js`, the MCP checks, `test/coverage-map.json`.
- Docs: `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- secureLectures: its instance skills in Nextcloud may call `get_forecast` or `get_lesson_plan`. They have to be updated in the same step.
