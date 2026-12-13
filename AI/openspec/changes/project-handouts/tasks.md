## 1. Data

- [ ] 1.1 Add `exam/migrations/034-project-handouts.sql`: `project_run`, `project_handout` (position 1..10, unique per project), `project_group` (`handout_id` → `project_handout` ON DELETE SET NULL), `project_variable` (CHECKs as `test_variable`), all cascading from `assessment`, restricted to `kind = 'project'`, with closed-year triggers and indexes on `project_group(username)` and `project_run(started_at, ended_at)`
- [ ] 1.2 Migration test: existing projects read as "not started, no handouts", existing data unchanged, closed-year writes refused

## 2. Project service

- [ ] 2.1 New `exam/projects.js`: read a project (state, handouts with `resolves`, variables in page order, groups with counts), with closed year ⇒ ended on read
- [ ] 2.2 Handouts: add at end, replace path, remove (count students moved to group 1), reorder, max 10, refuse removing the last handout of a running project; class-readable warning as for offline handouts
- [ ] 2.3 Full-list set by position (keep row ids per position, insert/delete the rest) for the MCP tool
- [ ] 2.4 Groups: set per student, set a list all-or-nothing (unknown username, group out of range, duplicates ⇒ refusal naming each entry), even random distribution (Fisher–Yates with `crypto.randomInt`, round-robin) in one transaction
- [ ] 2.5 Variables: set/clear with the `test_variable` rules, refuse `CLASS`/`DATE`/`DUE_DATE`
- [ ] 2.6 Run: planned start, start (refuse without handout, with unresolved handout or missing variable, naming them; keep `first_started_at`), end, restart
- [ ] 2.7 Copy into a course (D10): visibility, open year, projects weight > 0, date in target year; new `assessment` with source weight, handouts (same positions/paths) and teacher-set variables; no run, groups, `projectmark` columns or entries
- [ ] 2.8 Unit tests for 2.1–2.7: reorder keeping files, removal moving to group 1, distribution sizes (23 over 5 ⇒ 5,5,5,4,4), restart keeping `DATE`, copy into the own course, copy of a running project (source unchanged), copy refused for 0 % weight, closed year and foreign class

## 3. Handout core

- [ ] 3.1 Generalise `exam/handout.js` behind a handout source (test group / project handout) without changing the offline test's behaviour; run the existing handout checks before going on
- [ ] 3.2 `servableProjectHandout(db, username, projectId, at)`: running, on roster and not left, group's handout resolves
- [ ] 3.3 Extend `servableHandoutPaths` with running projects and `everyHandoutPath` with `project_handout.path`, so `handoutAttachmentCheck` covers projects
- [ ] 3.4 `projectVariablesFor(db, projectId)` with `CLASS`, `DATE` (first start, else planned start) and `DUE_DATE` (`assessment.held_on`), same date format; project branch in `printBlockers`
- [ ] 3.5 Tests: another group's handout refused, after end refused, leaver refused, attachment served while served and not after a group move or end, variables filled, `DUE_DATE` follows a date change

## 4. Routes

- [ ] 4.1 New `exam/routes-projects.js`: teacher page data, handouts, groups, distribute, variables, planned start, start, end, all through `classScope`/`visibleRecord`, refused for students and teachers in student view
- [ ] 4.2 Project handout preview, solution, print and solution print, reusing the `routes-handout.js` handlers through the source abstraction
- [ ] 4.3 Student route `GET /exam/my/projects/:id/handout`, authorized only by `servableProjectHandout`, refusal without path or content; `handout-watch` in slow-polling form for projects
- [ ] 4.4 `/exam/my` data: running projects with name, due date, group and link; the violet "test open" signal unchanged
- [ ] 4.5 `exam/gradebook.js`: deleting a project removes handouts, groups, variables and run (cascade) and is refused with `409` while running
- [ ] 4.6 Copy route `POST /exam/projects/:id/copy` returning the new project's id; refused for students and teachers in student view
- [ ] 4.7 Route tests for rights, refusals, the delete rule and the copy

## 5. Client

- [ ] 5.1 Project page in `exam/client/`: header with name, date, state and start/end (end with second click), planned start field
- [ ] 5.2 Handout list: picker reuse (`handout-picker.js`), add/replace/remove/reorder, red paths, class-readable warning, "N students moved" notice, preview/solution/print buttons with disabled state and missing names in red
- [ ] 5.3 Variables block: one field per variable in page order, `CLASS`/`DATE`/`DUE_DATE` read-only, missing names in red
- [ ] 5.4 Group table: one control per student (no control with fewer than two handouts), rows coloured by group, counts above, "Distribute evenly at random" with second click, saved as changed
- [ ] 5.5 Course's test list: "Projects" section with state and handout count, "New project" (name, date) via the column-creation route, hidden while projects weigh 0 %
- [ ] 5.6 Sheet's project dialog: link to the project page, line with handout count and state; delete confirmation also counts handouts
- [ ] 5.7 `/exam/my`: projects section between open tests and results, with due date, group and link to the handout page
- [ ] 5.8 Copy dialog on the project page: target course (preset from the bar), name, date (preset when in the target's year); lands on the new project's page with the target course chosen in the bar
- [ ] 5.9 i18n keys under `exam.projects.*` in `i18n/de.json` and `i18n/en.json` (same keys, BabelEdit format)

## 6. MCP

- [ ] 6.1 New `exam/mcp-tools/projects.js`: `get_project`, `copy_project`, `set_project_handouts`, `set_project_groups` (list or `distribute: "even"`), `set_project_variables`, `set_project_planned_start`, `start_project`, `end_project`, calling the service from section 2; none marked destructive; register in `exam/mcp-tools/index.js`
- [ ] 6.2 `list_tests` lists the course's projects (id, name, date, state, handout count)
- [ ] 6.3 MCP tests: read, set handouts (missing path `400`, class-readable warning), groups (bad entry `400`, nothing changed), variables (`DATE` refused), start with a gap `409`, end not running `409`, not a project `409`, other teacher's class not found, copy (new id returned, date outside year `400`, 0 % target refused)
- [ ] 6.4 List the tools on `/ai` (`middlewares/mcp/ai-page.js`) and in `docs-mcp.md`

## 7. Verification and docs

- [ ] 7.1 Browser check: create project from the test list, set three handouts, distribute, fill a variable, start; a demo student sees their group's handout with `CLASS`/`DATE`/`DUE_DATE` filled; move them to another group ⇒ other handout; end ⇒ refused; copy into a second demo course ⇒ not started, same handouts, everyone in group 1
- [ ] 7.2 Content-verification: a sample project handout in the demo corpus with `%%var CLASS%%`, `%%var DATE%%`, `%%var DUE_DATE%%` and a `#variant-private` solution
- [ ] 7.3 Update `docs-exam-module.md` and `AI/architecture.md` (component map, permissions)
- [ ] 7.4 Run the full `npm test` once at the end
