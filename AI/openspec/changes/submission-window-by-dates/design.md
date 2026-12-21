## Context

`submission-close` (archived 2026-12-13) gave assignments a window that the server changes only on events, never by a level rule (`exam/submission-window.js`). Each event writes the desired state into `submission_assignment` (`closed`, `closed_at`, `closed_by`, `closed_for_date`, `window_dirty`) inside the transaction of the change that caused it. `flushAssignments` then sends it to the platform. A sweep in `exam/submissions.js` (`sweepWindows`) runs at startup and every ten minutes. It closes homework and offline tests whose `held_on < today`, once per date (`closed_for_date`). Projects open and close only with start and end. `closed_by` records the actor of the last window change, whether it opened or closed the assignment: `serverActor` for the server, or the teacher's username. The adapter writes `due` as `held_on` 23:59 Vienna (`dueFields(date)` in `classroom50.js`).

The hand-out day already exists in `exam/plan.js` (`handoutDay`, line ~252). For a homework it is `homework_handout.visible_from` when a handout path is set. For a project it is the Vienna date of `first_started_at`, otherwise `planned_start`.

## Goals / Non-Goals

**Goals:**
- One place that computes a task's window (`from` = hand-out day or none, `last` = due − 1 day, `empty`). The sweep, the redate hook, creation, the UI and MCP all use it.
- Keep the event model, so a teacher's switch still holds as `submission-close` defined it.
- Rewrite existing assignments once after deployment: their due date, and their window where the rule now says closed.

**Non-Goals:**
- Classroom 50's `available_from`. Setting it lists the assignment for students, which the module avoids on purpose (`submission-platform` D3). The window stays the `closed` flag alone.
- Offline tests. Their due date, sweep rule and redate rule stay exactly as they are.
- Changing `DUE_DATE` in handouts or the due brick in the lesson log. Both keep showing the column's date, the day the work is due.

## Decisions

### D1: A task's window is computed, its state is still event-driven

`windowOf(db, assessmentId)` answers `{ from, last, empty }` for a homework or project, using a hand-out-day helper extracted from `plan.js` so both places agree. `from` is null when there is no hand-out day, `last = held_on − 1`, and `empty = from !== null && from >= held_on`. The window is used to decide what an event does. The stored `closed` is still only changed by events.

A pure level rule ("open iff today is in the window") was considered and rejected. It would undo every teacher switch on the next sweep, which breaks "Letting one late student accept" and "A teacher's close survives a redate".

### D2: Two once-per-date markers

- `closed_for_date` (exists): for a homework or project it now holds the **due date** the window was closed for, and for an offline test the test date, as before. A teacher opening after the window ended, and a project start after the window ended, write `closed_for_date = held_on`. This keeps the sweep from closing the assignment again for that date.
- `opened_for_date` (new column, migration): the hand-out day the server opened the assignment for. The sweep opens an assignment where `from <= today < held_on`, `closed = 1`, `closed_by = serverActor` and `opened_for_date IS DISTINCT FROM from`. A teacher's close is therefore never opened by a hand-out day.

Sweep closing for homework and projects: `held_on <= today`, `closed = 0`, `closed_for_date IS DISTINCT FROM held_on`. A project in the sweep no longer depends on whether it is running.

### D3: Re-evaluation on any date change: `windowOnDatesChanged`

This replaces `windowOnRedate` for homework and projects, and is kept as is for offline tests. It is called inside the transaction of every writer of `held_on`, `homework_handout.visible_from`/`path`, `project_run.planned_start` and `first_started_at`. The writers are the column dialog, the lesson-log moves in `plan.js`, `setProjectPlannedStart`, the homework-from-lesson-plan creation, and the MCP tools that end in these functions. The rules:

- today in window and `closed = 1` and `closed_by = serverActor` → open, `opened_for_date = from`.
- today before `from` and `closed = 0` and `closed_by` is the server or null → close by the server.
- today after the window → nothing here. The sweep closes it, because `closed_for_date` no longer matches the new `held_on`.
- An empty window counts as "after the window".

A teacher's open or close is never touched here. That matches the spec: the teacher's open lasts until the next boundary that is reached.

### D4: Creation state

`initialWindow` takes the window. Before `from`, or with an ended window, the assignment is created closed by the server, with `closed_for_date = held_on` when the window has ended. Otherwise it is created open, and `opened_for_date = from` when `from` is set. Offline tests keep their rule.

### D5: The platform due day comes from the module

`dueFields(day)` stays. The callers pass `dueDay(row)`, which is `held_on` for an offline test and `held_on − 1` for a homework or project. The day arithmetic is calendar-only (`addDays` on `YYYY-MM-DD`), with no time zone involved. The 23:59 instant is computed by `viennaInstant` as today.

### D6: Project start and end

`windowOnProjectEnd` is unchanged. `windowOnProjectStart` opens as today. When `held_on <= today` it also writes `closed_for_date = held_on` (D2), so the sweep leaves it open. A first start sets the hand-out day, so `windowOnDatesChanged` runs in the same transaction after the start's own write, and the start wins.

### D7: One-time rewrite after deployment

A migration adds `opened_for_date` and marks every `created` homework and project assignment in an open school year as `stale`. The next flush then writes its new `due`. A startup step, the first sweep after the migration, applies D3's "before `from`" rule to every such assignment whose last window change was the server's or that has none. Their window is then correct even if no date ever changes. The sweep closes everything whose window ended. Teacher-set states are untouched.

## Risks / Trade-offs

- [Students who are used to pushing on the due day now see their push marked late] → This is the rule Gerald asked for. The handout keeps saying "Abgabe <due date>", and Classroom 50 shows the day before at 23:59. Gerald should mention it to classes once.
- [Assignments whose handout becomes visible later close at deployment, also when students had the link early] → Intended. A teacher can open one by hand, and the open holds until the window ends.
- [A running project whose date is today or earlier closes at deployment] → Intended by the rule. A restart, or the teacher's switch, opens it for that date.
- [A date writer not hooked into `windowOnDatesChanged` leaves the window stale until the next boundary] → Tasks list every writer found by grep. A test moves each date through each path and checks the stored window.
- [Projects with one assignment per group] → Every window write already acts on all rows of the column (`submission-groups` D9). `windowOf` is per column.

## Migration Plan

1. Migration: add `submission_assignment.opened_for_date TEXT NULL`, and mark homework/project rows `created → stale` in open years.
2. Deploy safeLearn, then merge into secureLectures as usual. The first sweep (≤ 10 min) rewrites due dates and windows on htl.dev.
3. Check a few assignments in the `2627-*` classrooms' `assignments.json`: the `due` is one day earlier, and `closed` matches the window.
4. Rollback: revert the commit. The column is ignored by the old code, and the old sweep reopens nothing by itself. Due dates stay one day earlier until each column is redated.
