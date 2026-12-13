## 1. Contract

- [ ] 1.1 Re-read `closed` in foundation50/classroom50 at the pinned commit (`schemas/assignments-v1.schema.json`, `web/src/domain/assignments/createEdit.ts` `setAssignmentClosed…`, the CLI's write of the field): confirm omit-when-false, the commit message the web app uses, and that the accept page refuses a closed assignment (`AcceptAssignmentPage.tsx`); record the findings in design.md (Context)

## 2. Data

- [ ] 2.1 Add `exam/migrations/037-submission-window.sql`: `closed`, `closed_at`, `closed_by`, `closed_for_date`, `window_dirty` on `submission_assignment` (D4); check that the closed-year triggers cover them
- [ ] 2.2 Migration test: existing rows open and clean; closed-year rows refuse a window change

## 3. Adapter

- [ ] 3.1 `classroom50.js`: `setClosed(binding, slug, closed)` as a read-modify-write of `assignments.json` with `sha` and retry, touching only `closed` (omitted when false, explicit `false` read as open); `close` in `capabilities`
- [ ] 3.2 Extend `test/fake-github.js` if needed; adapter tests: close and open round trip leave the rest of the entry byte-identical, a concurrent edit is kept, `locked` and repo permissions untouched, the token is never in an error

## 4. Window rules

- [ ] 4.1 `exam/submissions.js`: the events of D2 (`project.end`, `project.start`, `due.passed`, `date.changed`, `teacher.toggle`) set the desired state and `window_dirty` inside the column's transaction; `flushAssignments` writes dirty windows and marks failures `stale` with the reason; a never-created assignment is created with its desired window
- [ ] 4.2 Hook project start/end in `exam/projects.js` and column redating (sheet dialog, project page, MCP) through the same path
- [ ] 4.3 Sweep in `exam/index.js` at startup and every 10 minutes (D6), skipping projects and closed years; stopped with the server
- [ ] 4.4 Unit tests per spec scenario: date passes, end and restart, running project past its date, date moved after an auto close, teacher reopen not re-closed, teacher close survives a redate, server down at midnight, created after the date is created closed, GitHub down then retry

## 5. Routes and client

- [ ] 5.1 `exam/routes-submission.js`: switch route (close/open) through `classScope`, refused for students and student view, absent without the close capability; the window state in the assignment read
- [ ] 5.2 Client: window state, its explanation and the switch on the column dialog, the project page and the offline test page
- [ ] 5.3 i18n keys `exam.submission.window.*` in `i18n/de.json` and `i18n/en.json` (BabelEdit format)
- [ ] 5.4 Route tests: rights, the switch writes to the fake, closed year refused

## 6. MCP

- [ ] 6.1 `exam/mcp-tools/submission.js`: tool `set_assignment_closed` (column, closed); `get_test` and `get_project` return the window fields; both absent without the capability
- [ ] 6.2 MCP tests; `docs-mcp.md` and the `/ai` page

## 7. Docs and verification

- [ ] 7.1 `docs-exam-module.md` (what closing does and doesn't do), `AI/architecture.md`
- [ ] 7.2 Run the targeted tests, then `npm test` once
- [ ] 7.3 Rollout on htl.dev: after the deploy, check in Classroom 50 that past homework assignments show as closed, and that an accepted student's repository is still writable
