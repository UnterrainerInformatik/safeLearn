## Context

The bar is built on the server in `exam/bar.js` (`examBar`). The path's positions are buttons that open a `role="listbox"`. `exam/client/bar.js` (`connectLists`) opens them, moves through them and closes them by mouse and keyboard (Enter, Space, arrow keys, Esc). It turns a choice into navigation. The tabs are plain links (`tab()`) at the bar's right end, plus a button for the seating plan's popup (`data-seating`) and the Photos tab for sessions holding `student-images` import rights.

Today's names:

| Record (spec) | EN today | DE today | Route (unchanged) |
|---|---|---|---|
| curriculum (`curriculum`) | Curriculum | Lehrplan | `/exam/curricula`, `/exam/curricula/:id` |
| forecast (`lesson-forecast`) | Forecast | Prognose | `/exam/curricula/:id/forecast` |
| course plan (`lesson-plan`) | Lesson plan | Stundentabelle | `/exam/courses/:id/plan`, `/exam/my/courses/:id/plan` |

The visible texts live in `i18n/en.json` and `i18n/de.json` under `exam.curriculum.*`, `exam.forecast.*`, `exam.plan.*` and `exam.pages.*`. The MCP tools are in `exam/mcp-tools/planning.js` and `exam/mcp-tools/school-year.js` (`get_course`, `update_course`). The core skill is `skills/generate-forecast/`.

## Goals / Non-Goals

**Goals:**
- Fewer, clearer entries in the bar; every planning page reachable from it.
- One name per record for readers, teachers' LLMs and documentation.

**Non-Goals:**
- Renaming routes, tables, columns, code identifiers, i18n keys, file names or spec capabilities. A rename there would bring a migration and redirects for nothing a reader sees.
- Changing what any page does.
- Keeping the old MCP names as aliases. Two of them would collide with the new meaning anyway.

## Decisions

### D1: The two lists reuse the position's listbox

Planning and Misc are drawn by the same markup as a position: a button with `aria-expanded` and a `role="listbox"` of `role="option"` entries. `connectLists` handles them. An option carries its target in `data-href` and navigates. Misc's Seating plan entry carries `data-seating` and opens the popup through the existing handler. One keyboard model for the whole bar, and no second list component.

*Alternative:* a `<details>` menu. It would have its own keyboard behaviour and its own look, against `exam-ui-conventions`.

### D2: What the lists hold is decided on the server

`examBar` already knows the chosen course. It reads the course's `curriculum_id` and builds the Planning list from it: the curriculum, `…/forecast` if the course uses one, and the course's plan if periods are configured. Misc holds the seating plan (class chosen), the calendar `/exam/calendar?year=<id>` and photos (same condition as today's tab). The marking uses the existing `current` names: `curriculum`, `forecast` and `plan` mark Planning, and `photos` and `calendar` mark Misc. The pages that do not pass `current` yet (curricula, forecast, plan, calendar) get one. The phone's summary line takes the label of the marked list entry.

### D3: Grading scale and seating plan on the course page

The course page (`exam/client/classes.js`, the course's header with "Open the gradebook", "Config sheet" and "Tests are presented in") gets a link "Grading scale" to `/exam/scale?course=<id>` and a "Seating plan" button. The button uses `seatingButton` from `exam/client/seating.js`, as the sitting's page does. `/exam/scale` keeps its bar, and nothing marks a tab there.

### D4: Renaming by text, not by key

Only the values of the i18n keys change. Keys like `exam.forecast.title` stay, so the code does not move. The texts:

| Key area | EN new | DE new |
|---|---|---|
| curriculum | Curriculum / Curricula | Lehrplan / Lehrpläne (unchanged) |
| forecast | Lesson plan; the mark on a shown entry: `Lesson plan` | Stoffplanung; the mark: `Stoffplanung` |
| course plan | Lesson log | Lehrstoff |
| bar | Exams, Questions, Planning, Misc, Calendar | Prüfungen, Fragen, Planung, Allfälliges, Kalender |

Sentences that combine the two ("Take over from the forecast", "Back to the forecast", "N lessons behind the forecast") are rewritten with the new names: "Take over from the lesson plan", "Zurück zur Stoffplanung". Every value is searched for `forecast|Prognose|Stundentabelle|lesson plan` and read one by one, because "lesson plan" moves from one record to the other. A check fails if a value of `en.json` or `de.json` still holds *Forecast*, *Prognose* or *Stundentabelle*.

### D5: MCP names follow, without aliases

The tools are renamed in place: `get_forecast` → `get_lesson_plan` and `set_forecast` → `set_lesson_plan` after `get_lesson_plan` → `get_lesson_log`, `set_lesson_plan` → `set_lesson_log` and `shift_lesson_plan` → `shift_lesson_log`. In the answers, every field named `forecast…` becomes `lessonPlan…`, and a field already without the word (such as the deviation) stays. `update_course.forecast` becomes `showLessonPlan`, and `curriculum.hasForecast` becomes `hasLessonPlan`. The server's instructions and every description use the new names.

A stale client calling `get_lesson_plan`/`set_lesson_plan` with `courseId` misses the required `curriculumId` and is refused by the schema before anything happens. This is checked. Tools are listed fresh on every connect, so an LLM sees the new descriptions at once. Only skills stored with the client carry old names.

### D6: The core skill is renamed, and stale copies are named

`skills/generate-forecast/` becomes `skills/generate-lesson-plan/`, and its texts use the new tool names. Any other core skill naming a renamed tool is updated too. The server's skill instructions (`middlewares/mcp/ai-page.js`) gain the rule for a managed copy the manifest no longer lists: name it to the teacher and offer to delete it, never unasked.

### D7: Docs and specs

`docs-exam-module.md`, `docs-mcp.md` and `AI/architecture.md` use the new names, with a note where the routes keep the old words (`/forecast`, `/plan`). The main specs keep their terms. The naming requirement in `exam-navigation` maps them.

## Risks / Trade-offs

- [The name "lesson plan" changes its record; people who learned the old name look in the wrong place] → The Planning list puts all three side by side. The naming requirement and the docs spell out the mapping once.
- [MCP clients with stored skills or prompts that call the old tools] → `get_forecast`/`set_forecast` fail as unknown tools, and `get_lesson_plan`/`set_lesson_plan` with course arguments fail on the schema. Nothing writes to the wrong record. Gerald's secureLectures instance skills in Nextcloud are searched for the old names and updated in the same step.
- [A teacher misses the seating plan button they used daily] → It is one click further (Misc), and it is also on the course page.
- [Routes and code still say forecast/plan] → Accepted (Non-Goals). The code's comments say which name the reader sees.

## Migration Plan

Deploy as usual. No data changes. Before merging into secureLectures, update its Nextcloud instance skills that name the old tools. Clients pick up the renamed core skill on the next connect, and the old copy is offered for deletion. Rollback: revert. The tools get their old names back with the commit.
