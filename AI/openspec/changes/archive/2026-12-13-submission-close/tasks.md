## 1. Contract

- [x] 1.1 Re-read `closed` in foundation50/classroom50 at the pinned commit (`schemas/assignments-v1.schema.json`, `web/src/domain/assignments/createEdit.ts` `setAssignmentClosed…`, the CLI's write of the field): confirm omit-when-false, the commit message the web app uses, and that the accept page refuses a closed assignment (`AcceptAssignmentPage.tsx`); record the findings in design.md (Context)

## 2. Data

- [x] 2.1 Add `exam/migrations/037-submission-window.sql`: `closed`, `closed_at`, `closed_by`, `closed_for_date`, `window_dirty` on `submission_assignment` (D4); check that the closed-year triggers cover them
- [x] 2.2 Migration test: existing rows open and clean; closed-year rows refuse a window change

## 3. Adapter

- [x] 3.1 `classroom50.js`: `setClosed(binding, slug, closed)` as a read-modify-write of `assignments.json` with `sha` and retry, touching only `closed` (omitted when false, explicit `false` read as open); `close` in `capabilities`
- [x] 3.2 Extend `test/fake-github.js` if needed; adapter tests: close and open round trip leave the rest of the entry byte-identical, a concurrent edit is kept, `locked` and repo permissions untouched, the token is never in an error

## 4. Window rules

- [x] 4.1 `exam/submissions.js`: the events of D2 (`project.end`, `project.start`, `due.passed`, `date.changed`, `teacher.toggle`) set the desired state and `window_dirty` inside the column's transaction; `flushAssignments` writes dirty windows and marks failures `stale` with the reason; a never-created assignment is created with its desired window
- [x] 4.2 Hook project start/end in `exam/projects.js` and column redating (sheet dialog, project page, MCP) through the same path
- [x] 4.3 Sweep in `exam/index.js` at startup and every 10 minutes (D6), skipping projects and closed years; stopped with the server
- [x] 4.4 Unit tests per spec scenario: date passes, end and restart, running project past its date, date moved after an auto close, teacher reopen not re-closed, teacher close survives a redate, server down at midnight, created after the date is created closed, GitHub down then retry

## 5. Routes and client

- [x] 5.1 `exam/routes-submission.js`: switch route (close/open) through `classScope`, refused for students and student view, absent without the close capability; the window state in the assignment read
- [x] 5.2 Client: window state, its explanation and the switch on the column dialog, the project page and the offline test page
- [x] 5.3 i18n keys `exam.submission.window.*` in `i18n/de.json` and `i18n/en.json` (BabelEdit format)
- [x] 5.4 Route tests: rights, the switch writes to the fake, closed year refused

## 6. MCP

- [x] 6.1 `exam/mcp-tools/submission.js`: tool `set_assignment_closed` (column, closed); `get_test` and `get_project` return the window fields; both absent without the capability
- [x] 6.2 MCP tests; `docs-mcp.md` and the `/ai` page

## 7. Docs and verification

- [x] 7.1 `docs-exam-module.md` (what closing does and doesn't do), `AI/architecture.md`
- [x] 7.2 Run the targeted tests, then `npm test` once
- [x] 7.3 Rollout on htl.dev: after the deploy, check in Classroom 50 that past homework assignments show as closed, and that an accepted student's repository is still writable
  - 2026-12-13, after deploy `4711222`: htl.dev had no past homework with an assignment, so the first sweep closed nothing (correct). Live check on the project `alpinnetz` (2627-WMC/4ihif) through `set_assignment_closed`: close → commit `a2fc481` "Close assignment: 4ihif/alpinnetz (safeLearn)" adds only `"closed": true` and touches only `4ihif/assignments.json` (no collaborator or team call); reopen → `ec831a8`, file byte-identical to before. No student had accepted yet, so "repo stays writable" is covered by the absence of any permission call rather than by a real push.
