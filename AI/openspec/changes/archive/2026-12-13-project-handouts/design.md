## Context

Offline tests already hand out a corpus file to exactly the students it is meant for (`exam-handout`): `test.handout_a`/`handout_b`, groups `A`/`B` on `sitting_participant.handout_group`, `servableHandout()` in `exam/handout.js` as the one authorization of the student's route, `renderHandout()` from `app.js` with fixed views and `vars`, `test_variable` for the teacher's values with `CLASS`/`DATE` computed, `handoutAttachmentCheck()` registered with `obsidian.js` for attachments, and preview, solution and print routes in `exam/routes-handout.js`.

A gradebook project is a row of `assessment` with `kind = 'project'` (migration 014), its `+`/`−` columns rows with `kind = 'projectmark'` and `project_id`. It has no page of its own. It only has its heading in the sheet and the heading's dialog.

The new feature is the same handout mechanism attached to a project, with three differences: N handouts (1–10) instead of A/B, a run of weeks started and ended by the teacher instead of a sitting window, and every roster student as recipient instead of present participants of a sitting.

Decisions taken with Gerald on 2026-12-13: visibility runs from the teacher's start to the teacher's end (no date closes it); group = handout (no separate team objects); `DATE` = first start day (or planned start), `DUE_DATE` = the project's gradebook date.

## Goals / Non-Goals

**Goals:**
- One handout for the whole class, ten different ones, or anything between, on the same project.
- The rendering, view fixing, variable syntax, print and solution page of `exam-handout`, reused rather than copied.
- MCP tools so an LLM can prepare a project end to end (create column → set handouts → groups → variables → start).
- Copying a prepared project into the parallel classes in one step per class, from the page and from MCP.

**Non-Goals:**
- Team objects with names, members and a shared handout. A group *is* a handout's position.
- Submissions through the module, deadlines per group, automatic close at the due date.
- Seating-plan suggestions, factor A:B, attendance. Projects are graded by a typed end grade, as today.
- Any change to offline tests' A/B handouts.

## Decisions

### D1 Project data lives beside `assessment`, not in `test`

A project stays an `assessment` row. A new migration adds:
- `project_run(assessment_id PK → assessment ON DELETE CASCADE, planned_start TEXT NULL, started_at TEXT NULL, first_started_at TEXT NULL, ended_at TEXT NULL)`. One row per project once anything is set. State: not started (`started_at IS NULL`), running (`started_at` set, `ended_at IS NULL`), ended (`ended_at` set). A restart clears `ended_at` and sets `started_at`; `first_started_at` keeps the first start for `DATE`.
- `project_handout(id PK, assessment_id → assessment ON DELETE CASCADE, position INTEGER 1..10, path TEXT, UNIQUE(assessment_id, position))`.
- `project_group(assessment_id, username, handout_id → project_handout ON DELETE SET NULL, PK(assessment_id, username))`. No row, or a NULL handout, means group 1.
- `project_variable(assessment_id, name, value)` with the same CHECKs as `test_variable`.

Every table gets the closed-year triggers that 010 asks of a table with a path to `school_year` (through `assessment.course_id`). A CHECK or trigger keeps these rows on `kind = 'project'` assessments only.

*Alternative considered:* making a project a `test` of a new kind `project`. Rejected: tests bring their own column and sittings, and a project's column already exists with its `+`/`−` columns. Mixing would mean migrating existing projects.

### D2 Groups point at a handout row, not at a position number

`project_group.handout_id` references the handout row, so reordering only rewrites `position` and every student keeps their file (spec: "Changing the order SHALL move each group with its handout"). Removing a handout sets its students' `handout_id` to NULL (group 1) through `ON DELETE SET NULL`. The page counts the moved students before the delete. The group number shown is always the handout's current position.

The MCP `set_project_handouts` with a full list matches by position: the row at position k keeps its id and gets the new path, extra rows are inserted, missing ones deleted. That keeps "group 3 stays group 3" for the LLM's mental model.

### D3 Generalise the handout core instead of duplicating it

`exam/handout.js` gets a small notion of a *handout source*: `{ kind: 'test', testId, group }` or `{ kind: 'project', projectId, handoutId }`. Shared pieces:
- `handoutResolves`, `variableNamesOf`, `hasSolution`, the class-readable warning (`readableByClass`) stay as they are.
- A new `servableProjectHandout(db, username, projectId, at)` is the one authorization of the student's project route: the project is running, the student is on the course's roster and has not left, their group's handout resolves.
- `servableHandoutPaths` (used by the attachment check) unions the open offline sittings' paths with the running projects' paths for that user, and `everyHandoutPath` (teacher) unions `project_handout.path`.
- Variable filling: `variablesFor` in `exam/tests.js` gets a project counterpart, `projectVariablesFor(db, projectId)`, returning the stored values plus `CLASS`, `DATE` (from `first_started_at`, else `planned_start`) and `DUE_DATE` (from `assessment.held_on`), in the same date format.
- Print blockers: `printBlockers` gains a project branch.

### D4 Routes

New `exam/routes-projects.js`, registered next to the handout routes:
- Teacher: `GET /exam/projects/:id` (page), `POST/PUT/DELETE /exam/projects/:id/handouts…`, `PUT /exam/projects/:id/groups` (list), `POST /exam/projects/:id/groups/distribute`, `PUT /exam/projects/:id/variables`, `POST /exam/projects/:id/start|end`, `PUT /exam/projects/:id/planned-start`.
- Teacher handout views reuse the handlers of `routes-handout.js` behind a source abstraction: `/exam/projects/:id/handouts/:pos/preview|solution|print|solution-print`.
- Student: `GET /exam/my/projects/:id/handout`, authorized only by `servableProjectHandout`, rendered with `{ variantPrivate: false, optional: false, vars }`.
- `/exam/my` data gains `projects: [{ id, name, dueDate, group }]` for running projects. No change to the "test is open" signal behind the violet button.

All teacher routes go through `classScope`/`visibleRecord` like every other course record, so a teacher not entered in the class gets "not found".

### D5 Live effect without a live channel

The student's handout is rendered per request, so group moves, value changes and file edits take effect on the next request without push, as for offline handouts. Ending a project does not need to evict an open page instantly (the spec only promises the next request is refused). The offline handout's `handout-watch` element, which blanks the page when the sitting closes, is reused in a slow-polling form (e.g. every 60 s) so an ended project does not stay on screen for long. That is a nicety, not a guarantee.

### D6 Random even distribution

Shuffle the roster (Fisher–Yates, `crypto.randomInt`) and deal round-robin over the handouts in position order. That gives group sizes differing by at most one. It runs in one transaction. The second-click confirmation sits in the client, as for "Suggest groups from the seating plan".

### D7 Course's test list and the sheet

The course's list of tests (`exam/client/tests.js`) gets a "Projects" section that lists `assessment` rows of kind `project` with their state and handout count, plus "New project" (name, date), which posts to the existing column-creation route with `kind: 'project'`. The sheet's project dialog (`exam/client/gradebook.js`) gets a link and the state line. Delete in `exam/gradebook.js` refuses a running project with `409` and otherwise relies on the cascades.

### D8 MCP tools

New module `exam/mcp-tools/projects.js` registered in `exam/mcp-tools/index.js`, each tool calling the same service functions as the routes (rule from `mcp-tools`: every tool goes through the browser route's checks):
- `get_project` (read), `set_project_handouts`, `set_project_groups` (`{ groups: { "2": [usernames] } }` or `{ distribute: "even" }`), `set_project_variables`, `set_project_planned_start`, `start_project`, `end_project`.
- `list_tests` gains the course's projects. None is marked destructive. `end_project` is reversible by `start_project`. The `/ai` page and `docs-mcp.md` list the tools. The server's instructions list them automatically by annotation.

### D9 i18n

All new strings in `i18n/de.json` and `i18n/en.json` under `exam.projects.*`, same keys in both, so BabelEdit picks them up.

### D10 Copying a project into another course

Modelled on `test-copy`. One transaction in `exam/projects.js`:
1. Check the target course is visible (`classScope`), in an open year, and weighs projects above 0 %; the date lies in the target's school year.
2. Insert a new `assessment` row (`kind = 'project'`, target course, given name and date, weight of the source column).
3. Copy `project_handout` rows (same positions and paths, new ids) and `project_variable` rows.
4. Nothing else: no `project_run` (so not started, no planned start), no `project_group` (everyone in group 1), no `projectmark` columns, no `manual_entry`.

Return the new project's id; the client navigates to its page with the target course chosen in the bar. The target may be the source's own course (a second run of the same project). Copying several classes at once is not offered: one copy per class keeps the dialog and refusals simple, and the LLM simply calls the tool per class.

*Not copied on purpose:* groups (different roster), planned start (different timetable), `+`/`−` columns (ad-hoc record of one class). The copied date is only a preset; a source date outside the target's year leaves the field empty.

## Risks / Trade-offs

- **Roster churn during a long run** → group 1 as default for late joiners; the counts above the table make an unbalanced group 1 visible. A leaver's row is kept so a return restores the group.
- **The same file for two groups** is allowed; then "another group's handout" is the same file and the refusal is about the route, not the content. Acceptable, and stated in the spec.
- **Attachment check cost**: `servableHandoutPaths` now also reads running projects per request. It is one indexed query per attachment request of a student. Add an index on `project_run(started_at, ended_at)` and on `project_group(username)`.
- **Generalising `handout.js`** touches code that guards live exams. → Keep the test branch's behaviour byte-identical, and cover it with the existing content-verification and browser checks before adding the project branch.
- **Closed year with a running project** → treat as ended on read (`ended_at IS NULL AND year closed` ⇒ ended), no write needed, since triggers forbid writes.

## Migration Plan

Additive migration (`034-project-handouts.sql`): new tables only, no change to existing rows. Every existing project is "not started, no handouts", so nothing visible changes until a teacher uses the page. Rollback = deploy the previous build. The tables are ignored, since nothing reads them.

## Open Questions

- Should the student see their group number on `/exam/my`? Assumed yes (`group` in the data, shown as "Group 2"), harmless and useful when talking about it in class.
