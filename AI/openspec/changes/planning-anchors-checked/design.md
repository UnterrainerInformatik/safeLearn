## Context

`settleTask` (`exam/plan.js`) settles a moved task once. For a due brick on or before the hand-out day it writes `from = max(heldOn - 7, today, year start)`, a plain day. `reconcileTasks` then places the hand-out brick in the first lesson on or after it, so a day without a lesson leaves date and brick apart. Refusing every crossing was rejected by Gerald in `brick-sets-date`; that decision stands.

In a lesson plan the client knows the planned homework by `isPlannedHomework` (`ForecastView`), and hides "Set due …" for every other entry. Everything the new words need - all entries, due elements, lesson numbers - is already on the page.

## Goals / Non-Goals

**Goals:** one place that decides the hand-out day; page and MCP alike; Undo unchanged; no new data from the server for the lesson plan.

**Non-Goals:** repairing stored days without a move; checks on typed dates.

## Decisions

### D1 The hand-out day comes from a lesson

In `settleTask`, for a task not handed out yet with a hand-out day:

1. A moved hand-out brick gives `from = handout.date`, as today. `followMovedBricks` now also passes a hand-out brick moved within its date.
2. When only the due brick moved, `from` starts as the date of the lesson the hand-out brick stands in, if that is today or later and the brick has a lesson. Otherwise the stored day stays.
3. A `from` changed only by step 2 is not "the hand-out brick moved": the due date stays what the due brick set, and the branch for following dates is taken only for a really moved hand-out brick.

*Alternative:* write the day in `reconcileTasks`, which would repair every reading. Rejected: a day typed on purpose would change without anybody touching a brick.

### D2 A crossing picks a lesson

Instead of the plain day, `handoutLessonBefore(model, heldOn, today)` answers the last lesson that takes place with `today <= date <= heldOn - 7`, else the first with `heldOn - 7 < date < heldOn`, else null. Null refuses with `exam.errors.plan.noHandoutLesson` (`name`, `date`). It reads the plan's model after the move, so time off counts. All computing happens before the first write of the task, and the move's transaction rolls back as for `datesCross`.

A lesson of today counts, although it may be over: the hand-out day is a whole day, and the handout is then visible at once. The notice names the day, as before.

### D3 The brick follows its date

The hand-out brick keeps its old anchor when only its date moved, so `reconcileTasks` places it anew in the first lesson of that date that takes place. In D1.2 its anchor is set to its lesson's date before the date is written, and it stays.

### D4 Words on a lesson plan's bricks

`ForecastView` computes once per drawing a map from homework page to its first entry with its lesson, and its due element's lesson. `entry()` draws one line below the page's name from it: a quiet button for the planned homework, plain text for a further entry. The menu takes `disabled` and `title` for the item; where the menu lacks a reason readable by assistive technology, it gets `aria-describedby`.

The line stays visible without pointing at the brick. That the action was only found by hovering is half of the problem.

### D5 Refusal on the page

The refused drag shows the message where refused moves already show theirs. No confirmation dialog: a possible move is carried out, named and can be undone; an impossible one is refused.

## Risks / Trade-offs

- [Around holidays a due brick is refused where it moved before] → intended; the message says what is missing, and dragging the hand-out brick first helps.
- [A hand-out day typed on a day without a lesson changes when the due brick is moved] → the notice names it, Undo restores it, and it can be typed again.
- [Dragging the due brick back does not bring the earlier hand-out day back] → Undo does; the day is at least always a lesson's.
- [One more line per homework brick makes a lesson plan longer] → homework only, in small text.
