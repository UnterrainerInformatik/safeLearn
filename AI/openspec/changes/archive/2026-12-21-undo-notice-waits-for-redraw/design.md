## Context

See proposal.md - Why. Today `undoNotice({ text, token, onUndone })` (`exam/client/frame.js`) runs, on Undo: disable the button, `POST /undo/<token>`, `notice.remove()`, `onUndone()`. Its return value is dropped. Fourteen callers pass `onUndone`. Most of them pass an arrow that returns the redraw's promise (`() => this.reload()`, `() => this.refresh(...)`). A few pass a function whose result is not known to be a promise: `classes.js` `redraw`, `draw`, `reload`, `reread`, and `seating.js` `onBenchBack?.()`.

## Goals / Non-Goals

**Goals:**
- The notice is removed only after the page shows the restored state, so a check, or a teacher, can take the vanished notice as "the page is current".
- The browser checks wait for exactly that, in one helper.

**Non-Goals:**
- No general "page is idle" signal for every redraw (after a change, `change()` already awaits `refresh` before the notice appears).
- No change to the eight-second timer, the undo API or the server.

## Decisions

**D1 - The notice awaits `onUndone`, then goes.** The order becomes: disable Undo, POST, `await onUndone()`, `notice.remove()`. While it waits, the timer is cleared, so a slow redraw does not let the notice vanish early. If `onUndone` throws, the notice still goes: the undo itself succeeded, and a failed redraw is the page's own error. That case stays outside the `catch` that shows a refused undo.
*Alternative:* a `data-busy` marker on the page root that every redraw sets. Rejected: it touches every page's render path for one race, and a teacher gains nothing from it.

**D2 - Every caller returns its redraw's promise.** The callers in `classes.js` and `seating.js` are changed so that `onUndone` returns what their redraw returns (made `async` where the redraw is). A caller that has nothing to redraw returns nothing, and the notice goes at once, as today.

**D3 - `undoLast` and the direct clicks wait for the notice to go.** `undoLast` in `test/exam.test.js` counts the notices before the click. It then waits until that notice is gone: it waits for the clicked `.sl-exam-undo-notice` element to be detached, not for a lower count, because a later action may add a new notice. The other places that click `.sl-exam-undo` directly in a flow that continues on the page (`exam.test.js` 736, 10504, 11088, 11145, 11249; `exam-ui.test.js` 261, 297, 311) get the same wait through a shared harness helper `undoAndWait(page, selector)`. The refusal check (`exam-ui.test.js` 276-277) keeps waiting for the notice without its button.

## Risks / Trade-offs

- [A redraw that never settles keeps a disabled notice on screen] → The redraws are single fetch-and-render calls with their own error handling; D1 removes the notice also when `onUndone` throws.
- [A check that relied on the notice vanishing at once] → None found. The refusal check expects the notice to stay, which it still does.
