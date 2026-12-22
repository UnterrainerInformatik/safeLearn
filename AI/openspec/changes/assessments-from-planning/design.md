## Context

Names: in code a lesson plan (Stoffplanung) is a `forecast`, a course's lesson log (Lehrstoff) its `plan`. What exists:

- `plannedHomework(forecast)` (`exam/forecast.js`) finds the first entry of every HW page, computed on read. `layForecast` marks it `planned`, `takeOver` and `setLessonPlan` (`exam/plan.js`) call `createPlannedHomework` (`exam/gradebook.js`, handed over by `usePlannedHomeworkMaker` because of an import cycle). Assignments follow after the commit (`startHomeworkAssignments`).
- Homework and project bricks are `plan_entry` rows with `task_id`. A test's brick is no row: `sittingsOf` derives it from the sitting's time.
- `withPlanChange` (`exam/undo.js`) snapshots `plan_entry` and the homework's dates and deletes homework created by the change.
- The panel (`curriculumList` in `exam/client/plan.js`) is drawn from `<button>`s whose click calls `addItem`. `enableGridDrag` ignores presses on buttons.

## Goals / Non-Goals

**Goals:** one way from the curriculum to real graded work for all five types; what is missing is visible and can be changed on all three pages; the panel says where an item is used and places it exactly.

**Non-Goals:** no file is written into the corpus; no questions are generated on the server; nothing is started for the teacher; no change of what push and pull do to a sitting.

## Decisions

### D1 The type comes from the page's kind

`plannedKindOf`: HW → `homework`, STST → `shorttest`, MTST → `test`, PROJ → `project`. Read from the name (`material-names`), not stored. `plannedHomework(forecast)` becomes `plannedAssessments(forecast)`, a map from entry id to type, with today's rule: the first entry of a page in the lesson plan's order, later ones stay pages. Other red kinds (`HAND`, unknown ones) stay pages. Due elements stay for homework only.

*Alternative:* a placeholder without a file, first proposed. Rejected by Gerald: the item has its file from the start.

### D2 Data: migration 056

```
planned_setup      id PK AUTOINCREMENT, curriculum_id FK CASCADE,
                   kind    'page' | 'onlinetest',
                   path    for 'page';  title  for 'onlinetest' (NOCASE),
                   template, duration_min, length_days   all nullable
                   UNIQUE (curriculum_id, path), UNIQUE (curriculum_id, title)
planned_setup_category   setup_id FK CASCADE, category_id, PK(both)
curriculum_item.setup_id, forecast_entry.setup_id, plan_entry.setup_id   nullable
plan_entry.awaits        nullable: 'homework' | 'shorttest' | 'test' | 'project' | 'onlinetest'
course_planned     id PK, course_id FK CASCADE, path or setup_id,
                   state 'created' | 'skipped', kind,
                   assessment_id, test_id        nullable, no FK
                   lineage                       nullable, the lesson plan entry taken over
                   confirmed_at                  nullable
                   closed-year triggers as in 045
```

- Settings are kept by **curriculum and path**, not by item. A page that stands in the curriculum twice, or in a lesson plan without an item (chosen from the picker), finds the same settings, and `set_curriculum`, which writes all items anew, does not lose them. No row means defaults.
- An online test is a `text` item or entry whose `text` is its title and whose `setup_id` names its `planned_setup`. This avoids rebuilding `curriculum_item`, whose CHECK lists the kinds and which `forecast_entry` references. The readers answer `kind: "onlinetest"`. A renamed title changes the setup and every item and entry of it. `setCurriculum` matches online tests by title.
- `setup_id` carries no foreign key on the entries, like `item_id` (045): closed years refuse updates. A setup is deleted when no item or lesson plan entry of its curriculum names it any more.
- `exam/references.js`: correcting a path also moves `planned_setup.path` and `course_planned.path`.

### D3 What is created (`exam/planned.js`)

`createPlanned(db, course, lesson, entry, position, …)` runs inside the caller's transaction:

| Type | Through | Values |
| --- | --- | --- |
| homework | `createPlannedHomework`, unchanged | as today |
| shorttest | `createOfflineTest` + `createSitting` | handout A = page, 20 min, opens lesson start + 10 |
| test | same, `gradebookKind: "test"` | opens at the lesson's start; duration = `duration_min`, else to the end of the course's directly following lessons that day |
| onlinetest | `createTest` + `createSitting` | all usable questions; opens + 5, start window 10 min (`defaultLength`), 10 min writing time |
| project | `createColumn` + `setProjectHandouts` + `setProjectPlannedStart` | due lesson date + `length_days` (28), at most the year's end |

The name follows the handout; an online test takes its title. `duration_min` overrides each duration. A project's hand-out brick is inserted in the lesson with `forecast_entry_id`, as a homework's is. Every created or skipped item gets its `course_planned` row.

**Usable questions:** not retired, not free text, of the setup's categories and those below them, each once, in the order of categories and questions.

**When it cannot be created** - no usable questions, the gradebook category not in use, an empty roster, or a start window that already closed - the call does not fail. A `plan_entry` row with `awaits` stands in the lesson instead, with the page's path or the title, `setup_id` and `forecast_entry_id`. It moves like any entry (that is why it is a row), cannot be held, and offers "Create now". Creating deletes the row and hands its lineage to `course_planned`. A drop of a test onto a lesson that is over is refused with the reason, since it could never be created there.

`plan.js` gets `createPlanned` handed over as `usePlannedHomeworkMaker` does today, for the same import cycle. Sittings are announced (`notifySittings`) after the commit.

### D4 Coverage

- By lineage: `plan_entry.forecast_entry_id` as today, plus `course_planned.lineage` of state `created`.
- Suppressed (not shown, not counted for the reached lesson): today's handed-out homework, extended to every type: the page is a handout of a homework, offline test or project of the course, or `course_planned` holds the page or setup, created or skipped.
- By count: STST, MTST and PROJ entries keep today's count by page entries in the lesson log. Otherwise the reached lesson of existing courses, whose logs hold those pages as entries, would drop. HW stays excluded from the count as today.
- **Short sittings:** `forecastLayout` and `unprepared` treat a lesson as taken only by sittings that overlap **half of it or more**. Without this a 20-minute test would push the lesson's content on by a lesson.

### D5 Readiness

`readinessOf(…)` in `exam/planned.js` answers `{ ready, open: [{ key, params }] }`, never stored:

| Key | Holds for | Until |
| --- | --- | --- |
| `file-missing`, `file-empty` | types with a page | the file exists and has text besides front matter, directives, headings and comments |
| `variables` | created, with a page | every variable has a value (existing checks) |
| `duration` | `test` | `duration_min` is set, or confirmed in the course |
| `questions-missing` | `onlinetest` | at least one usable question |
| `units-missing` | `onlinetest` | a category is named |
| `questions-many` | `onlinetest` | questions ≤ duration / 1.5 min, or "Keep all" |
| `due`, `groups` | created `project` | confirmed in the course |
| `repository` | created `project`, course bound | the kind of repository is chosen, or "none" |
| `repository-failed` | created, course bound | the assignment is created |

1.5 minutes per question was set by Gerald on 2026-12-22. The rule is one shared constant with one function, `minutesFor(questions)` = questions × 1.5, rounded up to whole minutes, used here and by the test's page (D12). "Confirmed" is `course_planned.confirmed_at`: one button "That is right" in the dialog. In the curriculum and the lesson plan only the keys that need no course are judged. File contents are cached by path and modification time, since the lesson log is read often.

### D6 The dialog (`exam/client/planned.js`)

One dialog for all three pages, opened by the icon, on top the open points, each with the field that solves it.

- **Curriculum and lesson plan** (settings for all classes): file (picker, the page's kind first), template, duration, length; for an online test title and units. Units are proposed from the curriculum's PRES items by `titleMatches` on year, topic folder and unit number against the category path; nothing is chosen without the teacher.
- **Lesson log, not created yet:** the same settings, marked as holding for every class, plus "Create now" where it waits.
- **Lesson log, created** (this class only): name, date, start and duration, handout, due date, questions with a remove button each, repository; for a project a link to its page for the groups. Each field saves through the routes that exist for homework, tests, sittings and projects. A template is read-only once the repository exists.

Fields save as they change (`saveOnChange`), so there is no save button.

### D7 Not in this class

`course_planned` with state `skipped`. Offered on a planned or waiting brick. On a created one it is offered while nobody has worked on it (Undo's condition, D8), after a confirmation, and deletes what was created. The repository stays on the platform, as for a deleted column. The panel shows the item as not used. Dragging it into a lesson removes the skip and creates.

### D8 Undo

`withPlanChange` also snapshots `course_planned` and the ids of the course's tests and projects. Restoring deletes tests, sittings and projects the change created. It is refused when one has an attempt, a started sitting, a result, a note, a started project or another handout.

### D9 The panel

- `countsOf` becomes `usesOf`: item id → the lessons and entry ids that hold it. Graded work counts by its bricks: a task's hand-out brick, a sitting of the test in `course_planned`.
- The item is an `<li>` with a button (`aria-expanded`) and, for graded work, the icon as a button beside it. Opening one closes the other. `redraw` keeps the open item, as it keeps the focus.
- The first line of the list is "Add to the chosen lesson", which is today's `addItem` with the choice moving on.
- Drag: `enableGridDrag` takes presses on `[data-panel-item]` although it is a button; `swallowClick` already keeps the drop from being a click. `sourceOf` answers `{ kind: "item" }`, `targetAt` treats it as an entry, `dropAt` posts to `/plan/entries` or `/forecast-lessons/:id/entries` with `itemId` and `position`, or to `/plan/planned` for graded work in the lesson log. The source stays visible while dragged, because it is copied.
- Highlight: `coupleTaskBricks` generalised to a key per brick (`data-uses`), so an item and its bricks light up with the same look.

### D10 Routes

- `GET /curricula/:id` carries each item's `setup` and `readiness`; `PUT /curricula/:id/planned` writes the settings of one path or setup.
- `POST /courses/:id/plan/planned` creates from the panel, `POST …/planned/:entry/create` creates a waiting one, `PUT …/planned/skip` and `PUT …/planned/confirm`.
- `take-over` answers `created: [{ kind, id, name, date }]` and `waiting: [...]` beside `homework`, and the notice names both.

### D11 MCP

`set_curriculum` and `get_curriculum` carry `{ kind: "onlinetest", title, categoryIds }` and `setup`. `set_curriculum` leaves settings alone that are not sent. A new tool `set_planned_setup` changes the settings of one item. `set_lesson_log` with a `lessonPlanEntryId` creates every type as it does homework. `get_lesson_log` answers `planned: { kind, readiness, units: [{ categoryId, name, questions }] }`, and its description says: with `questions-missing`, ask the teacher for the scope, write the questions, then create.

### D12 The proposed duration on the test's page

`drawSittingForm` (`exam/client/tests.js`) proposes a fixed 15 minutes for an online test's first sitting. It proposes `minutesFor(test.questions.length)` instead, and says beside the field how it came about. For a first sitting planned already it keeps the stored duration and offers the proposal as a button when the two differ and the duration can still be changed. A make-up keeps the first sitting's duration. Offline tests are left out: their questions are written on paper and their duration is the test's own.

A test created from the plan keeps the default of 10 minutes (D3); the dialog names the fitting duration when there are too many questions.

## Risks / Trade-offs

- [Taking over three weeks creates several tests that students see at once] → intended ("fix automatisch eintragbar"). The notice names each, Undo removes them, and nothing opens by itself except an online test.
- [An online test opens unattended with questions nobody looked at] → it counts as ready only without `questions-many`, and the brick shows its icon until then. It can be moved or deleted until it opens.
- [The 1.5-minute rule is too strict for a class] → "Keep all" settles it per course.
- [Existing courses: STST, MTST and PROJ pages not yet reached turn into planned graded work] → intended. Pages already in a lesson log stay pages and keep covering (D4).
- [Browser checks fill lessons by clicks in many places] → a helper `addFromPanel` in the harness uses the new list action, so each check changes in one line.
- [The change is large] → the task groups stand on their own in order; the panel (group 1) can be shipped before the rest.

## Migration Plan

056 only adds tables and columns. Existing rows keep their meaning. Older code ignores what is new; an online test then reads as a text with its title.

## Open Questions

None.
