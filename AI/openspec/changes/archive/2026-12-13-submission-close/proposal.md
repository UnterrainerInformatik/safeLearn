Source: AI/open-proposals.md — **Abgaben automatisch sperren**

## Why

Gerald stops submissions in Classroom 50 by hand today, once per project, homework or offline test, when it ends. The module already knows when that is: a project ends when the teacher presses its end button, and a homework or offline test is due on its column's date (`submission-platform` already writes that date as the assignment's due date). The server can therefore close the submission window by itself. It can also open it again when a project is restarted or a due date moves.

The backlog entry assumed this was Classroom 50's `assignment lock`. The Classroom 50 sources (foundation50/classroom50 at `4c7bf8f`, 2026-12-11) show otherwise:

- **`locked`** hides the assignment from *every* student, including those who already accepted, and withdraws the classroom team's read on a private template. It is meant for staging a timed assessment.
- **`closed`** blocks only a *new* accept. The assignment stays visible, repositories stay writable, and a push after the due date is marked late. The web app's "Close submission" pairs this flag with a downgrade of every student repository to read-only, but the downgrade is a separate step and is not recorded in the file.

Gerald decided on 2026-12-13 that late pushes being marked late is enough and that students' rights on their repositories stay as they are. That is the `closed` flag on its own, without the downgrade, and never `locked`.

## What Changes

- **Closing follows the column.** Ending a project closes its assignment, and starting it again reopens it. For a homework or offline test, the assignment closes once the column's date has passed (after 23:59 in the instance's time zone). If the date moves to today or later, a closed assignment opens again.
- **Only the window flag.** Closing sets Classroom 50's `closed` and nothing else. Already-accepted students keep the assignment and their write access, and a late push is marked late by Classroom 50. `locked` and repository permissions are never touched.
- **Manual switch.** The column's dialog and the project or test page show whether the assignment is open or closed, since when, and whether the server or a teacher closed it, with a button to close or reopen it. A manual choice holds until the next event that changes it: end, start, a date change, or the date passing.
- **Never blocks.** Ending, starting and redating succeed whatever the platform answers. A failed close or reopen marks the assignment out of date, as a failed rename does today, and is retried.
- **Unattended.** The server checks for passed due dates periodically and at startup, so one that passed while the server was down still closes.
- **MCP**: reading a test or project returns whether its assignment is closed, and a tool closes or reopens it with the browser's checks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `submission-platform`: a new requirement for the submission window (automatic close and reopen, manual switch, flag only), the platform seam gains closing, and the MCP requirement carries the window state and the switch.

## Impact

- **Database**: a migration adds the window state to `submission_assignment` (`closed`, `closed_at`, `closed_by` = `auto` | teacher username, `window_dirty`). The closed-year triggers there already cover the new columns.
- **Server**: `exam/submission-platform/classroom50.js` gains `setClosed(binding, slug, closed)`: read-modify-write of `assignments.json` with `sha` and retry, omitting `closed` when false as the CLI does. `exam/submissions.js` gains the window rules. Hooks go into project start/end (`exam/projects.js`) and column redating. A periodic sweep goes into `exam/index.js` (at startup and every 10 minutes).
- **Client**: the window state and switch on the column dialog, the project page and the offline test page.
- **i18n**: keys under `exam.submission.window.*` in `i18n/de.json` and `i18n/en.json`.
- **MCP**: `exam/mcp-tools/submission.js` gets a new tool `set_assignment_closed`, and `get_test`/`get_project` gain `closed`. Also `docs-mcp.md` and `/ai`.
- **Tests**: unit and route tests against `test/fake-github.js`. Live Classroom 50 is never touched by `npm test`.
- **Docs**: `docs-exam-module.md`, `AI/architecture.md`.
