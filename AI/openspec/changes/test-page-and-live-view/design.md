## Context

Motivation: proposal.md. What shapes the approach:

- **Test page** (`TestDetail` in `exam/client/tests.js`):
  - `render` (online) and `renderOffline` draw, top to bottom: a meta line (`sl-exam-test-head`), an actions line (Preview, Solution on the board, Add from pool, Evaluation), a paragraph that repeats the two notes in brackets, the save status, `leftOutNotice`, `renameForm` (an always open name field with Rename and Delete), the message line, then `sittingsSection`, then the questions.
  - `sittingsSection` draws a `ul.sl-exam-test-sittings` with one `li` per sitting, then `discardSection`, `copySection` and the sitting form. For a test with a first sitting, `drawSittingForm` puts only the button "Schedule a make-up sitting" (`sl-exam-sitting-makeup`) there.
  - `offlineSittingsSection` follows the same pattern for offline sittings.
  - The page's `h1` comes from the server page. `pageHelp` and `change({ renamed })` already write into `#markdown-content h1`.
- **Paper section:** `paperSection` draws `h2` "Questions" and, per group, an `h3` that is again "Questions" when there is one group.
- **Live view** (`LiveView` in `exam/client/live.js`):
  - `render` builds a head of up to seven paragraphs:
    - badge and state;
    - the window;
    - the latest end;
    - the server time;
    - the save status;
    - the actions: class screen, Start (offline) and `windowControls`;
    - the test, course and duration.
  - Below the head come the summary, the legend, `modeSwitch` and an 11-column table.
  - Cells hold multi-line content:
    - `fillSuspicious` stacks one span per sign with `<br>`;
    - `fillTick` stacks the warning and the share;
    - `boundCell` holds a toggle and the full string;
    - the refused cell stacks the count and the browser;
    - `noteCell` is a 2-row textarea, kept across redraws by `place`.
  - `sort()` orders by `statusRank = { "not started": 0, writing: 1, submitted: 2 }`, then `orderKey` (clean share), then the server's order. It holds while a table button is hovered or a note has the focus. `resortMs` is 10 s.
  - `windowControls` builds the number fields with their buttons, End now (`dangerButton`) and `discardControl`. The stream's `discarded` event and a 404 already call `discarded()`.
- **Offline attendance view:** `attendanceView` reuses the head and keeps its own table and order. It is out of scope beyond the shared head.
- **Shared helpers:** `exam/client/frame.js` has the `popover()` from proposal 4. It is anchored at a cell, one per frame, closed by Escape and by a click outside, and returns the focus. It has no menu helper.
- **Tests:** about 250 references in `test/exam.test.js` (and some in `test/exam-ui.test.js`) address the selectors that change.
- **Sketches:** sketch 2 (live) and sketch 7 (test page) in `AI/ui-review/sketches.html`. Their colours and spacing are not binding.

## Goals / Non-Goals

**Goals:**
- Live view at 1440×900: at least 15 participants visible, flagged on top.
- Live view at 390 px: cards on the first screen.
- Test page: the state is visible at the title, and every action stands in the head or the sittings table.
- No server or API change, and no change to what a student or the class screen sees.

**Non-Goals:**
- Sorting the live view by clicking a column header (sketch 2 mentions it). The spec keeps "no choice of order"; the filter chips cover the need.
- The offline attendance table's rows, order and note field.
- The seating plan mode of the live view (`seating-plan`). It keeps its markup. Only the mode switch moves onto the chip line.
- The class screen (`screen=1`).
- The question list on the test page, its weights and the correction UI.
- Fixing the solution page blindly (see D10).

## Decisions

**D1 - `menu()` in `frame.js`, on top of `popover()`.** `menu({ label, items })` returns a `button.sl-exam-menu-button`:
- it shows "⋯", has `aria-haspopup="menu"` and `aria-label` = label, and is at least 24 × 24;
- choosing it opens a `popover` with `role="menu"` and one `button[role=menuitem]` per item `{ label, action, danger, hidden }`;
- arrow keys move between the items, Escape closes the menu and returns the focus, and choosing an item closes it and runs the action.

A danger item's action is the existing `openDanger(...)` (proposal 2's tier c), so Discard and Delete keep their dialogs. An armed `confirmButton` does not fit into a menu that closes, so Delete of an unwritten test becomes a menu item that opens a small confirmation in the popover ("Delete test? [Delete]"). That is tier b, as today.

Alternative: native `<details>`/`<summary>`. Rejected: no keyboard model for a menu, and it pushes the content down instead of floating.

**D2 - Test page head.** One `recordHead({ title, mark, meta, actions, menu })` in `tests.js`, used by `render` and `renderOffline`:
- the state mark is written into the page's `h1` beside the name, as `pageHelp` does. A `span.sl-exam-state` with `data-tone` holds the word;
- the meta line follows, then one actions line ending in the menu;
- the paragraph with the bracketed notes goes. The notes are already the `title` of Preview and Solution on the board;
- `renameForm` is no longer drawn in the page. The menu's Rename opens a popover anchored at the menu button: a name field and Save, sent through `change({ renamed: true })`. A refusal is told inside the popover;
- `discardSection` and `copySection` become menu items. Copy opens its form in the existing slot, now right below the head;
- Delete is an item while `deleteButton` would show today.

The state comes from a new `testState(test)` in `exam/client/test-timing.js`, next to `testTiming`:
- `draft` when there is no sitting;
- `running` when a sitting is open, an offline one when started and not over;
- `written` when the first sitting (not a make-up) is over, or an offline sitting has started;
- `planned` otherwise.

The tone is `timingTone[testTiming(test)]` for planned and draft. Running is `bad` and written is `good`, as the list's open and done. This keeps the mark's colour equal to the list's row except for a written test with a later make-up: the list colours it by the make-up, while the mark says written. That case is accepted (see Risks).

**D3 - Sittings table.** `sittingsSection` and `offlineSittingsSection` draw a `table.sl-exam-table.sl-exam-test-sittings` with columns when, duration, who, state and actions. Each `tr` keeps `data-sitting` and `data-state`. The actions cell holds today's `sl-exam-sitting-actions` content unchanged, so the classes of Live view, Change, Delete and Reschedule stay. The per-sitting message (`sittingLine`) goes into a second `tr.sl-exam-sitting-message-row` with one cell across all columns. That row is hidden while it is empty.

The make-up row:
- **Online:** missing = roster − `test.written` − participants of a planned make-up that is not over. It is shown when the first sitting is over, missing is not empty and no make-up is planned that is not over. "Plan make-up" calls `drawSittingForm(test, null, false, true)` and scrolls the form into view.
- **Fallback:** when there is no such row, the existing button `sl-exam-sitting-makeup` stays below the table for retakes.
- **Offline:** no make-up row, as the spec says. The offline make-up button stays as it is.

**D4 - Paper heading.** In `paperSection`, the group's `h3` is drawn only when `test.twoGroups`. The line `sl-exam-paper-group-head` stays.

**D5 - Live head in two lines plus actions.**
- **Line 1:** badge, state, window with the remaining time, latest end, and the server clock in small type.
- **Line 2:** test link, course and duration (`sl-exam-quiet`).
- **Action line:**
  - the extensions;
  - Class screen;
  - Start (offline);
  - a spacer;
  - End now (`margin-inline-start: auto`).
- **Save status:** right-aligned on line 2.

The ids and classes of the spans (`sl-exam-live-badge`, `-state`, `-window`, `-ends`, `-clock`) stay, so `drawWindow` and the class screen are unchanged. The screen view keeps its own layout.

**D6 - Extensions as "+5 min".** The control is a `button.sl-exam-live-extend-writing` labelled "+5 min writing time". The start window has its own "+5 min start window", and offline has "+5 min". Each sends `{ minutes: 5 }`. Another amount goes into one shared `input[type=number].sl-exam-live-extend-minutes` with the visible unit "min" (`formField` with `beside`). It stands behind a small "Other…" toggle and offers the same buttons with that amount. The hidden/visible rules of today stay per control.

`discardControl` is removed from `windowControls`. `discarded()` stays for the stream event and the 404.

**D7 - One-line rows.** The `row()` cells become:
- **Student:** the name, with the candidate and retake marks as today.
- **Status.**
- **Time left.**
- **Clean:** the bar and percentage in one line. `fillFocus` keeps the focus log figure for the details and puts it in the tooltip.
- **Sign:** `signMark(participant)`. The signs are those of `fillSuspicious` and `fillTick` plus refused browsers, as `{ key, text, now, ms }`. The mark shows the first by (now, then ms, then order) and "+n" for the rest, and its `title` lists all with their `explain(key)` texts. `data-suspicious` and `data-down` stay on the cell, so `flagRow` and the stripe keep working.
- **Grade:** as today.
- **Browser:** the short bound browser, with the waiting and unknown states.
- **Note:** a `button.sl-exam-live-note-mark` with `aria-pressed`-like filled state and the note as `title`.
- **Menu:** `menu()` with Details, Unbind browser (the `release` action), Note, and Delete attempt for an admin.

Details opens a `tr.sl-exam-live-details` below the row, with one cell across all columns. It holds the existing `fillSuspicious`/`fillTick`/`fillFocus` output and the bound and refused browsers' full strings, every figure with its explanation as today. The row is not a popover, because it must stay readable on touch and while the figures tick. The details row moves with its row in `sort()`. One details row is open at a time, and Escape or Details again closes it. `tick()` and `silence()` refill the details row while it is open.

CSS: `.sl-exam-live-table td { white-space: nowrap }`, with the name cut by ellipsis at about 22ch.

**D8 - The note in a popover.** `noteCell` keeps one `textarea` per participant with `saveOnChange` and the `busy`/`show` logic. The textarea now lives in a popover opened from the mark or the menu, not in the cell. `place()` keeps the mark cell instead of the note cell. The popover is anchored at the mark cell, with `leave: true` and `returnFocus` on the mark. While it is open, `sortHeld` is true: `noteFocused()` checks the popover's textarea, and a `focusout` from it re-sorts. An update that arrives refreshes the mark (`dataset.noted`, `title`). The field follows only while it is not busy, as today.

**D9 - Order, flagged and filters.**
- `flagged(participant)`: the status is writing and one of `signNow(participant)`, `hadSign(participant, silentFor)` or `focusLevel(share) !== "good"` holds.
- `rank`:
  - flagged 0;
  - writing 1;
  - not started 2;
  - submitted 3.
- Within a rank, `orderKey` then the server's order, as today.
- **Filter chips:** `summarize()` renders the chips (`button.sl-exam-live-filter[aria-pressed]` with `data-filter`). The chosen filter is kept in `this.filter`, and each row gets `hidden` when it does not match. The line "n of m shown" is shown only while a filter other than All is chosen. Rows are hidden, not removed, so `place` and the note popover keep working. A hidden row's details close. The filter is not stored.
- **Chip line:** the chips stand on one line with the help control (the legend from today, now in `helpToggle({ id: "live-legend" })`) and the list/plan mode switch at the right.
- **Sticky header:** the table is not inside a horizontal scroll frame, so `thead th { position: sticky; top: var(--sl-exam-bar-bottom) }` works against the page. Up to 700 px the table is hidden anyway.

**D10 - Cards up to 700 px.** The same `tr` elements are laid out as cards by CSS:
- `display: grid` on `tr`, the `thead` hidden, and each cell given its grid area: name and time left on top, sign and clean share below;
- status, grade and browser are hidden on a card, the note mark and menu stay at the top right, and the details row spans the card.

This keeps one DOM, one order and one update path. The action line wraps, and End now goes to its own line at the end (`order` in a flex line). Bar plus chips must fit the first screen, so the chips become a horizontal scroller.

Alternative: separate card markup. Rejected: two render paths for every live update.

**D11 - List of tests.**
- `TestList.group` with `group.tests.length === 0` and not `single` renders one `div.sl-exam-tests-course-empty` line: the course link, "no test yet" and the New test link (and New offline test when offered). Projects follow as before.
- `exam.bar.tests` and `exam.pages.tests` become "Tests and projects" / "Tests und Projekte".
- `projectForm` and the project copy form use a new key `exam.projects.nameLabel` ("Name of the project" / "Name des Projekts").

**D12 - The solution page's stack overflow: reproduce first.** The deck is built server-side (`solutionSlides` in `exam/routes-tests.js`) and shown by `wrapInReveal`. The overflow was seen only under the shot harness, which blocks other hosts. Task 1.2 opens the page three ways and records the console:
- in the harness;
- in the harness with the host block lifted;
- in a normal browser against the test instance.

If it happens only with the block, it is noted in `AI/parked-proposals.md` and nothing changes. If it happens without the block, the stack is read and the fix is added to this change as a task, with a check.

## Risks / Trade-offs

- [Flagged rows move between groups as signs come and go, so rows jump] → `sort()` keeps its 10 s cadence and holds while a button is hovered or the note popover is open. A current sign already tints the row red today, so a move is not a surprise.
- [The written test with a later make-up: the mark says "written" in green, while the list shows the row amber for the make-up] → The mark tells what the test is, and the list tells what comes next. The sittings table shows the make-up right below.
- [Signs are one click deeper (Details)] → The sign mark names the worst one, and its tooltip lists all. The amber stripe and red tint are unchanged.
- [Discard is gone from the live view, so during an open sitting the teacher must go to the test page] → Discarding mid-sitting is rare. The live view links the test in its second line, and the test page offers it under ⋯ while the first sitting is open.
- [About 250 test references move] → Helpers come first (tasks 1.3), against today's markup, as in proposals 3 and 4.
- [The note popover on a touch screen covers the rows below] → It is anchored at the mark cell and placed to the left where the right has no room. Escape and a tap outside close it.

## Migration Plan

Client-only. Deploy as usual, and roll back by reverting. Stored state: the remembered help states get one new id, `live-legend`. Nothing else changes.

