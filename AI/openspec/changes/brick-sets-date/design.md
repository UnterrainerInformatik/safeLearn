## Context

A task brick is a `plan_entry` row with `task_id`, `task_role` and `task_anchor`, the date it was placed for. `reconcileTasks` places a brick anew when its anchor differs from its task's date. `followMovedBricks` runs after every move and today changes only a homework's hand-out day. The due date is `assessment.held_on`; its trigger marks the assignment `stale`, and `flushAssignments` sends it after the response. For homework and projects the platform's `due` is the day before `held_on`, 23:59.

## Goals / Non-Goals

**Goals:** the brick's lesson and the task's date agree after a move; the hand-out day stays before the due date; one code path for page and MCP; complete Undo.

**Non-Goals:** checks on typed dates; moving bricks already away from their date; times of day (dates are whole days).

## Decisions

### D1 One rule in `followMovedBricks`

It collects per task which bricks changed their date, then settles each task once, inside the move's transaction. A move to another period of the same date changes nothing. Only a target of today or later counts.

1. **Hand-out brick**, not handed out yet (homework: handout set and `visible_from > today`; project: no first start): the hand-out day becomes the lesson's date.
2. **Due brick**, project not ended: `held_on` becomes the lesson's date.
3. **Crossing** (`from >= held_on`): if the hand-out brick moved, `held_on = from + 7`; otherwise `from = max(held_on - 7, today)`. When both moved and cross, the hand-out day wins. If the task is already handed out, its hand-out day cannot move: a due brick moved onto that same day moves alone, and `held_on` is left as it was.

The 7 is `dueAfterDays`, also for projects, which have no default of their own. Computed dates are kept within the school year. If they would still cross there, the move is refused and nothing is stored.

*Alternative:* refuse crossing moves. Rejected by Gerald.

### D2 Following due dates

- A drag or MCP move of the due brick pins (`due_follows = 0`), as today; the date is now the lesson's.
- A push or pull that moves the due brick but not the hand-out day pins too. Otherwise the next `followDue` would undo the date.
- When the hand-out day moved in the same push, a following due date stays hand-out day + 7 and keeps following. The due brick is placed anew.
- A homework following a due element (`due_entry_id`) keeps following it under push and pull: `followDueLessons` decides. Crossing is checked after it has run. When D1.3 sets its due date, `due_entry_id` is cleared, or the next read would put the old date back.
- A crossing that moves a due date set by hand leaves it set by hand.

### D3 Anchors before dates

`task_anchor` is set to the lesson's date before the date is written, so `reconcileTasks` leaves the brick where it was put. The other brick, whose date moved by rule 3, keeps its old anchor and is placed anew.

### D4 Window and platform

Every write goes through `windowOnRedate` or `windowOnDatesChanged`. A homework past its due date whose brick is moved to a later lesson therefore opens again if the server had closed it; a teacher's close stays. No new call to the platform is needed.

### D5 Undo

`homeworkDates` in `undo.js` becomes `taskDates`: homework and projects, with `planned_start` for projects. Restoring keeps its check that nothing changed since.

### D6 Answer

`moved` items become `{ id, kind, name, visibleFrom, dueDate }`, where `visibleFrom` is a project's planned start and may be null. The notice has a variant without a hand-out day.

## Risks / Trade-offs

- [A push moves deadlines students already know] → the notice names each one, and Undo puts them back.
- [A due brick pulled forward can set the hand-out day to today, which shows the handout at once] → the notice names the hand-out day.
- [7 days is short for a project] → only used when the dates would cross; the teacher can drag the due brick on.
- [A due brick can no longer mark "discuss it later"] → a text entry does.

## Migration Plan

No schema change. Existing bricks and dates stay until a brick is moved.
