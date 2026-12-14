## Context

- **Homework.** A homework is a row of `assessment` with `kind = 'homework'`. Its dialog is built in `exam/client/gradebook.js` (`columnDialog`, around line 1396), where `assignmentPanel` from `exam/client/submission.js` already sits.
- **Offline tests.** Their handouts live in `test.handout_a/_b` with values in `test_variable` (`exam/tests.js`).
- **Projects.** Their handouts live in `project_handout`, with values in `project_variable` and the run in `project_run` (`exam/projects.js`, migration `034-project-handouts.sql`).
- **Shared handout code.** `exam/handout.js` holds the shared pieces: `handoutPath`, `handoutResolves`, `hasSolution`, `variableNamesOf`, `readableByClassAt`, `corpusFiles`. It also holds the attachment gate `handoutAttachmentCheck`, which asks `servableHandoutPaths` (student) and `everyHandoutPath` (teacher).
- **Rendering.** `exam/routes-handout.js` renders every handout through one `rendered(path, req, { variantPrivate, optional, vars })`. It prints through `printedSource`, with `projectView` as the model of a column-owned handout.
- **Accept links.** `repoLink(db, assessmentId)` (`exam/submission-link.js`) already answers a homework's accept link.
- **`/exam/my`.** `exam/routes-attempts.js` builds the page. `homeworkSection` uses `openHomeworkOf` (`exam/submissions.js`), which is empty without a platform. `projectsSection` lists running projects with a link to `/exam/my/projects/:id/handout`.

## Goals / Non-Goals

**Goals:**
- Reuse the project handout's rendering, print, solution, picker and attachment gate rather than build a third variant.
- Serve the handout under one authorization function, as `servableProjectHandout` does for projects.

**Non-Goals:**
- More than one handout per homework, or groups.
- A time of day for visible-from. The day starts at 00:00 Vienna, as the due date ends at 23:59.
- Copying a homework into another course or year, because no column copy exists for homework today.
- Hiding the handout again after the due date.
- Changing Classroom 50 or the assignment's own visibility.

## Decisions

### D1 Two tables hanging off `assessment`, like the project's

Migration `041-homework-handout.sql` adds two tables:
- `homework_handout (assessment_id INTEGER PRIMARY KEY REFERENCES assessment(id) ON DELETE CASCADE, path TEXT, visible_from TEXT NOT NULL)`. `path` may be NULL, so that removing the handout keeps `visible_from` (spec: "keeps the visible-from date").
- `homework_variable (assessment_id, name, value)`, with the same CHECKs as `project_variable`.

Both get the closed-year triggers from `010-year-change.sql`.

A row is taken only for `kind = 'homework'`. The application checks this, since a CHECK cannot look across tables, and the routes refuse other kinds with `409`/`400`. Deleting the column cascades.

*Alternatives:*
- Columns on `assessment` would widen a table every kind shares.
- Reusing the `project_*` tables would mix two capabilities' rules in one place.

### D2 `exam/homework.js` mirrors the project module, slimmed

| Function | What it does |
|---|---|
| `getHomeworkHandout(db, id)` | Returns `{ path, resolves, hasSolution, classReadable, visibleFrom, visible, served, variables, missing }` for the dialog and MCP. |
| `setHomeworkHandout(db, id, path)` | Sets the path. On the first set it also sets `visible_from` to Vienna's today. |
| `setHomeworkVisibleFrom(db, id, date)` | Validates the date against the course's year. |
| `setHomeworkVariables(db, id, values)` | Refuses `CLASS`, `DATE` and `DUE_DATE`, and refuses `REPO_LINK` while `repoLink` answers. |
| `homeworkVariablesFor(db, id)` | Returns the values `rendered` takes. |
| `homeworkPrintBlockers(db, id)` | Returns the names of variables without a value. |
| `servableHomeworkHandout(db, username, id, at)` | The single authorization for students. |
| `homeworkOf(db, username, today)` | The `/exam/my` lists. |
| `servableHomeworkPaths(db, username, at)` | For the attachment gate. |
| `everyHomeworkHandoutPath(db)` | For the teacher's attachments. |

`variablesOf` follows the project's version. `DATE` is the dotted `visible_from`, and `DUE_DATE` is the dotted `held_on`. `REPO_LINK` is `repoLink(db, id)` when non-null, otherwise the stored value.

### D3 Serving: visible ∧ resolves ∧ complete

`servableHomeworkHandout` answers a handout only when all of these hold:
- the column is a homework in an open year,
- the asker is on its course's roster and has not left,
- `path` is set and `handoutResolves(path)`,
- `viennaToday(at) >= visible_from`,
- `homeworkPrintBlockers` is empty.

Everything else answers null, and the route returns 404 with `exam.errors.handouts.none`, as for projects. The check runs again on every request. Nothing is cached, so a filled variable or a renamed file takes effect on the next request.

### D4 Routes

All of these go in `exam/routes-handout.js`, beside the project's:
- **Student page.** `GET /my/homework/:id/handout` renders with `variantPrivate: false, optional: false`. It carries no `handout-watch` embed: unlike a project, a homework's handout does not end while the student reads it, and closing the year is the only end.
- **Teacher views.** `GET /homework/:id/handout/{preview,solution,print,solution/print}` goes through `teacherPage` and `seen(req, "assessment", id)`, and is not found for other kinds. It reuses `printedSource`.
- **Dialog API.** In `exam/routes-gradebook.js`, `GET/PUT /api/columns/:id/handout` handles `path`, `visibleFrom` and `variables`, behind the same teacher-of-course check as other column writes. Each field is saved as it changes, as the dialog's other fields are.

### D5 Attachment gate

`servableHandoutPaths` adds `servableHomeworkPaths`, and `everyHandoutPath` adds `everyHomeworkHandoutPath`. A student's gate query now also joins `homework_handout`. An index on `homework_handout(visible_from)` keeps this cheap, and the number of rows is small (a few per course).

### D6 `/exam/my`: one list function replaces `openHomeworkOf`

`homeworkOf(db, username, today)` returns `{ open, earlier }`:
- **`open`:** each not-yet-due homework of the student's courses that either has a live assignment (as today) or has a handout row. If it has a handout row, `visible_from <= today` is required, which also holds back an assignment-only listing when a handout with a future date exists (spec scenario "Not visible yet"). Each entry gets `handoutLink` when `servableHomeworkHandout` answers, and `acceptLink` from `repoLink`.
- **`earlier`:** past-due homework whose handout is served, newest due date first.

The new `homeworkSection` renders `open`, and below it a `<details>` with `earlier`. `/api/my/homework` returns the same shape. `openHomeworkOf` is removed together with its single caller. Its test moves to `homeworkOf`.

*Alternative:* keeping `openHomeworkOf` and adding a second query. Rejected, because two lists would disagree on ordering and on what the visible-from rule holds back.

### D7 Dialog UI

The homework dialog gets a section "Handout" below the assignment panel:
- **No handout:** a button "Choose handout" (`pickHandout(courseId)` from `handout-picker.js`).
- **With a handout:**
  - the path (red when it does not resolve), with Change and Remove,
  - the visible-from date (`date-input.js`),
  - the variables list (read-only auto values, editable fields for the rest, missing ones in red),
  - preview, print and solution links, with the print disabled and the reason given while values are missing,
  - the class-readable warning.

All texts use `exam.homework.handout.*`, in both language files with the same keys (BabelEdit).

### D8 MCP

`exam/mcp-tools/gradebook.js`:
- `create_column` and `update_column` gain the optional `handout` (string | null), `visibleFrom` and `variables` (record). These are validated as in D2. On `create_column` they are applied after the column is created, inside one transaction, so a refused handout creates nothing.
- `get_gradebook` adds `handout` to homework columns.

`docs-mcp.md` and the `/ai` page get the new arguments.

## Risks / Trade-offs

- [A teacher picks a file and forgets that it is visible today] → Choosing sets visible-from to today, and the dialog shows the date beside the path. With values missing it is not served anyway. A teacher who prepares early sets the date first or picks the file later.
- [A homework with a handout but missing values silently stays unserved] → The dialog shows the names in red, `/exam/my` lists the homework without a handout link, and the MCP result marks `served: false` with the missing names.
- [The student's gate query grows by one join per request] → Indexed, with tiny tables. The same pattern is already used for projects.
- [Removing `openHomeworkOf` changes `/api/my/homework`'s shape] → The only consumers are the page itself and the tests. The field names `id`, `name`, `dueDate`, `subject` and `acceptLink` stay the same, and `handoutLink` is added.

## Migration Plan

The migration only adds tables, so every existing homework reads as having no handout, and `/exam/my` lists exactly what it listed before. Rollback means dropping both tables. No data elsewhere depends on them.
