## Context

The lesson plan (*Stoffplanung*, in code and specs the *forecast*) came with migration 046. Its rows hang directly off the curriculum (`forecast_lesson.curriculum_id`), the lessons a week sit on the curriculum (`curriculum.forecast_per_week`), and a course has a boolean `course.forecast`. Everything reads the forecast through the curriculum's id: `getForecast(db, curriculumId)` and the other functions of `exam/forecast.js`, `forecastLayout` in `exam/plan.js` via `course.curriculum.id`, `withForecastChange(db, curriculumId)` in `exam/undo.js`, the API under `/api/curricula/:id/forecast…`, the page `/exam/curricula/:id/forecast`, the bar's Planning entry and the MCP tools `get_lesson_plan` / `set_lesson_plan` with `curriculumId`.

planning-names-and-tabs (applied, not yet archived) settled the visible names (Curriculum / Lesson plan / Lesson log) and kept every code identifier, route and table name. This change follows that rule. Code says *forecast*, and the reader sees *Lesson plan*.

Coverage (lesson-forecast, "shows through") matches a plan's page entry by path and a plan's text entry by `plan_entry.forecast_entry_id`. That id is the forecast entry the text was taken over from.

## Goals / Non-Goals

**Goals:**

- Any number of named forecasts per curriculum, each with its own lessons a week.
- A course chooses one forecast of its curriculum, or none.
- Copy, rename and delete on the forecast's page. Create and list on the curriculum's page.
- A course that switches to a copy keeps its progress, including the texts it took over.
- Migrate without losing what exists. MCP by forecast id.

**Non-Goals:**

- A forecast drawn from several curricula, or one moved to another curriculum.
- Copying or deleting a forecast over MCP. A copy is `get_lesson_plan` followed by `set_lesson_plan` without an id, which is enough for an LLM.
- Undo for deleting a forecast. It is confirmed with the courses it affects, as deleting a curriculum is.
- Carrying the choice into the next school year. That stays as today.
- Moving secureLectures' existing Markdown lesson plans into the server. That comes later, as the Planning comment in the backlog says.

## Decisions

### D1 Schema: a table `forecast`, the lessons rebuilt onto it

Migration `048-several-forecasts.sql`, with `-- foreign_keys: off` because it rebuilds a table (as 040 does):

```sql
CREATE TABLE forecast (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  per_week INTEGER NOT NULL DEFAULT 3 CHECK (per_week BETWEEN 1 AND 10),
  UNIQUE (curriculum_id, name)
);
```

- One `forecast` row is created for each curriculum that has at least one `forecast_lesson`. It takes the curriculum's name and its `forecast_per_week`. A curriculum without lessons gets none, since an empty default forecast would only be noise in the choice.
- `forecast_lesson` is rebuilt as `(id, forecast_id NOT NULL REFERENCES forecast ON DELETE CASCADE, semester, position)` and keeps its ids, so `forecast_entry.lesson_id` stays valid. Its index moves to `(forecast_id, semester, position)`.
- `forecast_entry` gets `origin_id INTEGER` (no FK, see D4).
- `course` gets `forecast_id INTEGER` with no FK, like `curriculum_id` (045): a closed year's triggers would refuse `ON DELETE SET NULL`. It is set to the new forecast of the course's curriculum where `course.forecast = 1`, also in closed years. For that one statement the `course_closed_year_update` trigger is dropped and recreated unchanged, as 014 does. Then `course.forecast` is dropped.
- `curriculum.forecast_per_week` is dropped after it is copied.
- Both `DROP COLUMN`s are allowed: each column's only constraint is its own CHECK, and no index, trigger or view names it. If SQLite refuses anyway, the fallback is to leave the columns in place, unread, and say so in the migration's comment.

*Alternative considered:* keep `forecast_lesson.curriculum_id` and add a nullable `forecast_id`. This was rejected: two parents per row, and every query would have to pick one.

### D2 The forecast's id everywhere the curriculum's was

- `exam/forecast.js`: `getForecast(db, forecastId)` answers `{ id, name, curriculum: { id, name }, perWeek, semesters }`. Every write takes the forecast's id, and `checkedEntry` checks an item against the forecast's curriculum. New functions: `listForecasts(db, curriculumId | null, scope)`, `createForecast(db, curriculumId, { name })`, `copyForecast(db, forecastId, { name })`, `renameForecast`, `deleteForecast(db, id, scope)`, which clears `course.forecast_id` in open years only, as `deleteCurriculum` does. `setForecast` gets a create path (curriculum and name), used by MCP.
- `exam/plan.js`: `forecastLayout` reads `course.forecastId`. The course view (`classes.js`) carries `forecast: { id, name } | null` and the curriculum's `forecasts: [{ id, name }]`, and replaces `forecast: boolean` and `curriculum.hasForecast`. "Uses the forecast" then means `course.forecast !== null`. `backToForecast` refuses as today when none is chosen.
- `updateCourse(…, { curriculumId, forecastId })` checks that the forecast belongs to the curriculum the course will have. A changed curriculum without a matching `forecastId` sets `forecast_id = NULL`.
- `exam/undo.js`: `withForecastChange(db, forecastId, change)`. `forecastRows` reads one forecast. `forecastItemNames` (restoring item names after a curriculum change) runs over all forecasts of the curriculum.
- `exam/references.js`: the union over `forecast_entry` joins `forecast_lesson → forecast` to reach `curriculum_id`. The repair updates every forecast of the curriculum. The behaviour does not change.

### D3 Routes

- Page `/exam/forecasts/:id` (kind `forecast`, `current: "forecast"` as today). `/exam/curricula/:id/forecast` redirects to the only forecast, or to `/exam/curricula/:id` (with the query kept).
- API: `GET/PUT/DELETE /api/forecasts/:id` (PUT takes `perWeek` and/or `name`), `POST /api/curricula/:id/forecasts` (`{ name }` creates, `{ name, from }` copies, `{ …, course }` chooses the copy for that course after checking the class scope and the open year, in one transaction), `POST /api/forecasts/:id/lessons`, `PUT /api/forecasts/:id/move`, `PUT /api/forecasts/:id/shift`. `/api/forecast-lessons/:id…` and `/api/forecast-entries/:id` stay as they are. The old `/api/curricula/:id/forecast…` routes go, because only our own client calls them.
- `GET /api/curricula/:id` adds `forecasts: [{ id, name, courses, own }]`. `courses` are those of the current year in the reader's scope (`coursesUsing` with `currentOnly`, filtered on `forecast_id`). `own` is the id of the only course of the reader's `class_teacher` classes in the current year that chose it, or `null`.

### D4 Copies keep their lineage: `origin_id` and the lineage key

A copied entry stores `origin_id = source.origin_id ?? source.id`, so the root of the chain lives in one column and needs no walk. Each forecast entry has a **lineage key** `origin_id ?? id`.

At take-over, `plan_entry.forecast_entry_id` stores the **lineage key** of the entry taken over instead of its id. For every entry that exists today `origin_id` is NULL, so the key equals the id and no existing row changes meaning. Coverage of a text then asks whether the plan holds an entry with `forecast_entry_id = lineageKey(entry)`. A course that took `Test 1` from `WMC 4` and switches to the copy `WMC 4 – Maier` finds it covered in the copy too, and in a copy of the copy.

Two parallel copies of one original share keys. That is what we want: both stand for the same planned text.

The MCP answers keep the name `lessonPlanEntryId` for this value. Its description says that it names the entry or the original it was copied from.

*Alternative considered:* match texts by their wording. Rejected, because `Test 1` appears in both semesters.

### D5 Pages

- **Curriculum page** (`exam/client/curriculum.js`): a section "Lesson plans" in place of the single button. One line per forecast: its name as a link, then the courses. The link is `/exam/forecasts/:id` with `?course=<own>` when `own` is set, otherwise with `barQuery()`. Below it, "New lesson plan" with a name field.
- **Forecast page**: the heading names the forecast, and the curriculum shows beside the heading as a link. Actions beside the heading are Rename (inline field, saves on change), Copy (dialog: name, prefilled "<name> (copy)" / "(Kopie)", plus a checkbox "Use for <class> <subject>" when the bar's course chose this forecast and its year is open) and Delete (confirmation naming the courses). Dialogs follow `exam-ui-conventions`, as the bar's creation dialogs do.
- **Course page and lesson log**: a `<select>` "Lesson plan" with "none" and the curriculum's forecasts, saved on change, replaces the checkbox. It is disabled in a closed year. Where nothing can be chosen, the existing texts stay, adapted ("the curriculum has no lesson plan yet" plus a link to the curriculum).
- **Bar**: `planningEntries` uses `course.forecastId`. The entry is left out without one.

### D6 MCP

- `list_lesson_plans({ curriculumId? })`: from `listForecasts`, with the lessons per semester.
- `get_lesson_plan({ lessonPlanId })`.
- `set_lesson_plan({ lessonPlanId } | { curriculumId, name }, name?, lessonsPerWeek, firstSemester, secondSemester)`: a zod refinement refuses `curriculumId` without `name`, and both ids at once. A stale call with `courseId` fails because neither id is given.
- `update_course`: `lessonPlanId` (nullable) replaces `showLessonPlan`. `get_course`: `lessonPlan: { id, name } | null`, and the curriculum's `{ id, name, lessonPlans: [{ id, name }] }`. `withLessonPlanNames` already maps `forecast…` keys. The renamed view fields (`forecast` → `lessonPlan`, `forecasts` → `lessonPlans`) go through it, and the tests check the result.
- Server instructions and tool descriptions are updated. The skill `generate-lesson-plan` lists the lesson plans first (`list_lesson_plans`), asks "new (name?) or overwrite (which?)", and writes accordingly.

## Risks / Trade-offs

- **Breaking MCP again, right after planning-names-and-tabs.** Both land before anyone builds on them. secureLectures' instance skills are checked in the same step, and the server's instructions name the change through the skill version.
- **The rebuild of `forecast_lesson` with `foreign_keys` off** could orphan entries if ids are not kept. The migration copies ids 1:1, and a migration check compares counts and a sample of joins before and after.
- **Closed years' courses** get `forecast_id` with the trigger lifted. This shows nothing new, since ghosts appear only in open lessons from today on, but it keeps the record honest.
- **Lineage key in `plan_entry.forecast_entry_id`**: an entry taken over before this change stores its own id, which equals its lineage key. Copying such an original sets the copy's `origin_id` to that id. Nothing to migrate.
- **Name collisions in the migration**: one forecast per curriculum, so `UNIQUE (curriculum_id, name)` cannot collide.

## Migration Plan

1. Archive planning-names-and-tabs first: two deltas here modify requirements it adds.
2. Deploy with migration 048. No manual step, and the courses that showed their curriculum's forecast show the same one.
3. secureLectures: merge as usual, and update the instance skills in Nextcloud that call `set_lesson_plan` or read `showLessonPlan` / `hasLessonPlan`.

Rollback: there is no down migration. The data stays readable, but an older build cannot read it (`course.forecast` is gone). Roll back only together with a restore of the database.

## Open Questions

- None blocking. The copy's default name suffix ("(copy)" / "(Kopie)") and the name of the migrated forecast (the curriculum's own name) are assumptions. Gerald can rename either.
