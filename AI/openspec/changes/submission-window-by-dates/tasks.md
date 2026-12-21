## 1. Window model

- [x] 1.1 Extract the hand-out-day rule from `exam/plan.js` into a shared helper. Use it in `plan.js`, and verify that the existing lesson-log-tasks tests stay green.
- [x] 1.2 Add `windowOf(db, assessmentId)` (`from`, `last`, `empty`) and `dueDay(row)` to `exam/submission-window.js`. Verify with unit tests: a homework with and without a handout, a project before and after its first start, an empty window, and an offline test (no window, `dueDay = held_on`).
- [x] 1.3 Add a migration with `submission_assignment.opened_for_date`. In open school years, mark created homework and project assignments `stale`. Verify that a migration test from the previous schema keeps every row and flags exactly those rows.

## 2. Due date

- [x] 2.1 Pass `dueDay(row)` to `dueFields` on creation and update in `classroom50.js` and its callers, and update the adapter's header comment. Verify against the fake GitHub: the project dated 2027-01-20 gets `due` 2027-01-19 23:59 Vienna, the offline test keeps 2027-01-20 23:59, and moving the date rewrites it.

## 3. Window events

- [x] 3.1 Change the sweep (`closeDueWindows` plus a new opening pass): close a homework or project at `held_on <= today` once per due date, open at the hand-out day once per `from`, and only after a server close. Verify the spec scenarios "A homework handed out next Monday", "A homework's date passes", "A project with a planned start", "A running project past its date" and "The server was down at midnight" with a fixed `today`.
- [x] 3.2 `initialWindow` per design D4. Verify that a homework created before its hand-out day is created closed and one without a handout is created open.
- [x] 3.3 Add `windowOnDatesChanged` per design D3, and keep `windowOnRedate` for offline tests only. Verify "Moving the hand-out day later", "Moving the date", "An empty window" and "A teacher's close survives a redate".
- [x] 3.4 Hook `windowOnDatesChanged` into every writer of `held_on`, `homework_handout.visible_from`/`path`, `planned_start` and `first_started_at`: the column dialog, the lesson-log moves in `plan.js`, homework created from the lesson plan, `setProjectPlannedStart`, the project start, and the MCP tools. Verify with a test that changes each date through each path and checks the stored window. Grep for the remaining writers and list them in the test.
- [x] 3.5 Project start after the window ended writes `closed_for_date` (D6), and the teacher's switch uses the new "window ended" condition. Verify "Restarting a project after its date", "Ending and restarting a project", "Letting one late student accept", "A teacher's close survives the hand-out day" and "Opening early".
- [x] 3.6 One-time rewrite at the first sweep after the migration (D7). Verify that a database with an open homework whose hand-out day is in the future and a project past its date gets both closed and both due dates rewritten, and that a teacher-closed row stays as it was.

## 4. UI, MCP, i18n

- [x] 4.1 Show the window line and the empty-window warning in the homework creation dialog and the column's dialog, and on the project page next to the planned start. Show nothing for offline tests. Add the keys to both BabelEdit language files. Verify in the browser harness with "The dialog shows the window", "Warning for an empty window" and "An offline test".
- [x] 4.2 MCP `get_project`, the homework read (`get_gradebook` or the column read) and `create_assignment` return the window (`from`, `last`, `empty`). Update the tool descriptions. Verify with an MCP tool test.

## 5. Wrap-up

- [x] 5.1 Update `AI/architecture.md` (submission window), then run `npm test` once in full and fix only what it shows, rerunning only the affected checks.
- [x] 5.2 After deployment, check on htl.dev that a homework and a project assignment in a `2627-*` classroom have the earlier `due` and the expected `closed` within ten minutes.
