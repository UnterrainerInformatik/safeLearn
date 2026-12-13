## Context

`submission-platform` (archived 2026-12-13) creates an assignment per project, homework or offline test in a bound course. It keeps the assignment's display name and due date in step with the column, and records it in `submission_assignment` (state `pending | created | stale | failed`). `flushAssignments` runs after each response and repeats missing writes. Projects (`project-handout`) end only by the teacher's button. Homework and offline tests have only a date.

From foundation50/classroom50 at `4c7bf8f` (2026-12-11), `schemas/assignments-v1.schema.json` and the wiki pages `Glossary`, `Course-Lifecycle-and-End-of-Term` and `gh-teacher`:

- `closed: true` makes the web accept flow and `gh student accept` refuse a **new** accept. It does not hide the assignment and does not touch any template read. On the wire the field is omitted when false, and readers accept an explicit `false`.
- `locked: true` hides the assignment from every student, including accepted ones, and removes the student team's read on a private in-org template.
- The web app's "Close submission" sets `closed` and also downgrades each accepted repository to `pull`. That downgrade is applied per repository and is not represented in the file.
- A due date only marks later pushes late, and autograding keeps running.
- Re-read for task 1.1 at `4c7bf8f`:
  - `web/src/domain/assignments/createEdit.ts` `setAssignmentClosed` → `setAssignmentFlag`: re-reads `assignments.json`, does nothing when `Boolean(entry.closed)` already equals the wanted value (no commit), otherwise writes `{ ...entry, closed: true }` or deletes the key for false. Only that one entry's `closed` changes. Commit message: `Close assignment: <classroom>/<slug>` or `Reopen assignment: <classroom>/<slug>`. A conflict re-reads and retries (`withGitConflictRetry`).
  - The edit form treats `closed` as `"preserved"`, and `gh teacher assignment add` carries it forward on a same-slug re-add (`assignmentcmd/assignment.go`). So neither silently reopens a closed window. `assignment reuse` copies it as `false`. The CLI has no command that writes it. `closed` is owned by the web app's close/reopen action alone, and safeLearn writes it the same way.
  - `assignments_json.go` (teacher) and `gh-student/internal/assignments` (student) both decode it as `closed,omitempty`.
  - `AcceptAssignmentPage.tsx`: `locked` → `AssignmentLocked`; `closed && !repoExistsAlready` → `AssignmentClosed`. An already-accepted student still gets the normal view. `gh student accept` refuses with "closed to new submissions; ask your teacher to reopen it".
- A push to the config repo's default branch triggers `publish-pages`. Except for roster-only commits, the accept page reads the published `assignments.json`, so a close takes effect for students once that run finishes (typically within a minute or two).

## Goals / Non-Goals

**Goals:**
- No new accepts after a project's end or a homework's or offline test's due date, without a click.
- Reopen without a click when the teacher restarts the project or moves the date.
- Byte-compatible `assignments.json` writes, so the web app and the CLI see the same closed state they would write themselves.

**Non-Goals:**
- Downgrading or restoring repository permissions ("Update student repo access"). Decided 2026-12-13.
- `locked`, release dates, timed assessments.
- Collecting scores before closing.
- Reading back a close or reopen done in the Classroom 50 web app and mirroring it into safeLearn's state beyond what the next read shows (see D5).

## Decisions

### D1 — `closed` only, never `locked`

`locked` would hide the assignment from students who are still working on it after the due date. That contradicts the decision that late work stays possible and is only marked late. `closed` is exactly "no new accept". Rejected: `closed` plus the permission downgrade, the web app's full "Close submission". It would cut late work off, and its per-repository writes scale with the class and are not recorded in the file.

### D2 — Events, not a level

The server writes the window only on **events**:
- `project.end` → close.
- `project.start` (also a restart) → open.
- `due.passed` (the column's date is before today in the instance's time zone, first noticed by the sweep) → close.
- `date.changed` to today or later on a closed assignment that the server closed → open.
- `teacher.toggle` → as asked.

A manual reopen after the due date therefore stays open: the sweep fires `due.passed` once per date, remembered by storing the date it closed for (`closed_for_date`). A later date change re-arms it. Rejected: a level rule ("closed iff date passed"). It would re-close a manual reopen within ten minutes.

A redate does not reopen an assignment a teacher closed by hand (`closed_by` is a username). The teacher's explicit choice wins over a date edit.

### D3 — Projects ignore their date for closing

A project's column date is its due date in Classroom 50, but a project ends only by the teacher's button (`project-handout`: "no date SHALL start or end it"). So `due.passed` does not apply to projects. A running project past its date stays open until ended. This matches the spec's "The due date passes" scenario.

### D4 — Storage and retry

Migration `037-submission-window.sql` adds to `submission_assignment`:
- `closed INTEGER NOT NULL DEFAULT 0`
- `closed_at TEXT`
- `closed_by TEXT`, either `'auto'` or a teacher username
- `closed_for_date TEXT`
- `window_dirty INTEGER NOT NULL DEFAULT 0`

An event sets the desired state and `window_dirty = 1`, inside the transaction of the column change. `flushAssignments` then writes it: `setClosed(binding, slug, closed)` does a read-modify-write of `assignments.json` with `sha` and the existing retry, and touches only the `closed` key of that entry (omitted when false). On success `window_dirty = 0`. On failure the row becomes `stale` with the reason, as for a failed rename, and the existing retry repeats it. A `pending` or `failed` assignment (never created) carries the desired state and writes it right after the creation, so a homework created after its date is created already closed.

### D5 — Classroom 50 edits

A close or reopen done in the Classroom 50 web app is not mirrored back into safeLearn. The next event writes safeLearn's desired state over it. That is the same rule as a display name changed there. The column dialog shows safeLearn's state, labelled as what safeLearn last set. Reading the live flag on every dialog open would add a GitHub round trip to every open, for a case that does not occur in practice.

### D6 — Sweep

In `exam/index.js`, at startup and every 10 minutes:

```sql
SELECT the created/stale/pending assignments of homework and offline-test columns
WHERE column date < today (instance TZ)
  AND closed = 0
  AND (closed_for_date IS NULL OR closed_for_date <> column date)
```

Then mark each as closed by `auto`, set `closed_for_date`, set `window_dirty`, and flush. Columns of a closed school year are skipped, because their rows are read-only through the existing triggers. Ten minutes is enough because Classroom 50 itself only marks lateness.

### D7 — Seam

The adapter's `capabilities` gains `close`, and `classroom50` implements `setClosed`. Without the capability, none of this capability's UI, routes, events or tool exist, as `roster` already does it.

## Risks / Trade-offs

- **The accept page lags by one `publish-pages` run.** A student who opens the link within a minute or two of the close can still accept. That is acceptable, and the same holds for the web app's own close.
- **A Classroom 50 repo created by a late accept before the close lands** is kept. The repo is the student's, and nothing is removed.
- **Teacher expectation "closed = read-only".** The dialog says plainly: "No new acceptances. Students who accepted can still push; pushes after the due date are marked late."

## Migration Plan

Existing assignments start open (`closed = 0`, no `closed_for_date`). The first sweep after deploy closes every homework and offline-test assignment whose date has passed. On htl.dev that is a handful of old homework. Closing them is the wanted outcome, and none has an accepted student who still needs to accept. Rollback: drop the sweep. The flag stays in Classroom 50, and the teacher can reopen there.

## Open Questions

None. Gerald decided the semantics on 2026-12-13, and the sources settle what `closed` does.
