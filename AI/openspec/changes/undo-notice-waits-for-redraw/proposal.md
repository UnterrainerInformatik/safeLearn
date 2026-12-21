## Why

Since 2026-12-21 two to three forecast checks in the browser group "curricula and lesson plans" fail in every run, also on 72fa3e2, a commit with no code change against the green runs of 2026-12-20. Run alone, two fail the same way: "the forecast's page …" (no `pull` item at lesson 4) and "the forecast behind the plan …" (no `take-over-up-to` item at the third open lesson). The evidence shows the lesson's menu button focused and no menu in the DOM.

The cause is a race, not the date. Undo in the notice (`undoNotice` in `exam/client/frame.js`) posts `/undo/<token>`, removes the notice and only then calls `onUndone()`, which loads the page's data again and redraws it. The checks' `undoLast` clicks Undo, then waits only until the **API** answers the restored state, and opens a lesson's menu on the **old** DOM. The redraw arrives afterwards, replaces the cell, and takes the open menu with it. Whether the redraw comes before or after the click depends on the machine's load. That probably makes the failures look date-dependent: on 2026-12-21 another development server was running on the same machine. The forecast's page has no dates at all and fails just the same.

The teacher sees the same gap: the notice is gone while the page still shows the state before Undo, and a click in that moment lands on an element that is about to be replaced.

## What Changes

- The undo notice stays until the page shows the restored state. After Undo is chosen, its button is disabled until the redraw (`onUndone`) has finished. Only then is the notice removed. A refused undo keeps its current behaviour: the reason in the notice, no redraw.
- `onUndone` may return a promise, and the notice waits for it. Every caller of `undoNotice` returns its redraw's promise; today some return nothing (`classes.js` `draw`/`reload`/`reread`, `seating.js` `onBenchBack`).
- The browser checks' `undoLast` helper waits until the notice it clicked is gone, so the next step works on the redrawn page. This covers every caller, not only the forecast checks.
- No change to the server, the undo API or the eight-second rule.
- Found while verifying: the check "a planned homework (homework-from-lesson-plan)" failed on any day on which the course's second open lesson is today. The homework it plans was then handed out today, so it was already visible, and dragging its hand-out brick rightly moved no date. The check now plans the homework into the first open lesson after today. The application is unchanged.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `exam-ui-conventions`: the requirement "An action that can be taken back offers Undo" gains: after Undo, the notice stays until the page shows the restored state.

## Impact

- `exam/client/frame.js` (`undoNotice`), and the `onUndone` callers in `exam/client/{plan,classes,curriculum,calendar,seating,tests}.js`.
- `test/exam.test.js`: `undoLast` (13 calls), and any other helper that clicks `.sl-exam-undo` directly; the setup of the check "a planned homework (homework-from-lesson-plan)".
- Unblocks a full green run: `test-full-run-state` still lists three changes without one.
