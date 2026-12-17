## Context

Motivation: proposal.md. What shapes the approach:

- `GradebookSheet.render` in `exam/client/gradebook.js` draws, top to bottom:
  - the help (`pageHelp` on a page, `helpSection` when embedded), already folded since proposal 1;
  - an actions line with Config sheet, Grading scale, "Open as page" (embedded only) and the save status;
  - `releaseNotices`, one `<p>` per unreleased column;
  - the sheet built by `sheet()`, then the left students' sheet.
- `leading()` gives the leading columns: name, the Matura toggle where offered, winter (summer and year view), proposal, override and grade. The row builder draws them as `data-sticky` cells. The notes toggle (lock and speech bubble) lives in the override cell and opens a `tr.sl-exam-notes-row` under the student (`sl-exam-notes-panel`, two textareas).
- Cell notes: every cell carries a `textarea.sl-exam-note`. While its column is active (`openNotes(table, key)`), the column shows all of them about 40 characters wide; `fitNote`, `growNote` and `fitMarkedNotes` size them. The arrow-key handler (from line ~806) treats `.sl-exam-cell` inputs and `.sl-exam-note` textareas as one grid.
- `stickyColumns(table)` in `exam/client/frame.js` measures the `data-sticky` cells and sets `left` offsets. `scrollingTable` wraps the table in `div.sl-exam-scroll` with `overflow-x: auto`. Because of that wrapper, `position: sticky; top` on the header can only stick inside the wrapper, never to the page. That is why the header disappears when the page scrolls. The probe measured `theadPosition: static/sticky top=auto`.
- `--sl-exam-bar-bottom` is published by `exam/client/bar.js` (`publishBottom`). Up to 700 px the bar is not sticky, and only the top bar's height is published (proposal 3).
- The probe at 1440×900 measured the sheet starting at y = 456, a header 252 px high, sticky columns ending at x = 602, and a table 2,054 px wide in a scroller 1,374 px wide.
- Sketch 1 in `AI/ui-review/sketches.html` shows the target density. Its colours and spacing are not binding.

## Goals / Non-Goals

**Goals:**
- Meet the acceptance numbers in the spec: at 1440×900, at least 12 rows × 10 result columns; at 390 px, at least 2 result columns.
- Keep every keyboard path the sheet has today, including arrows, Enter, the note fields and Tab, with the fields moved into popovers.
- No change to the API, the data or the save behaviour.

**Non-Goals:**
- The student's own results page, the config sheet itself, the column dialog and the grading scale page.
- The other module tables that use `scrollingTable`. They keep their behaviour; only the sheet gets the vertical frame of D4.
- Changing what a teacher may edit, or what a student sees.

## Decisions

**D1 - One grade cell replaces proposal, override and grade.** The row builder draws one `td.sl-exam-grade` (sticky) holding:
- the effective grade in a `<b>`;
- the proposal's percent in a small `<span>`;
- an override dot (`.sl-exam-overridden`, with a text alternative "overridden" so it does not depend on colour);
- the two note marks, private note and feedback.

The marks are the current lock and speech-bubble icons, made smaller and not interactive. The whole cell is a `<button>` that opens the popover, so it meets the 24 px target and has one accessible name, for example "Aigner Lukas: grade 2 (proposal 3, 61 %), overridden, feedback". The `title` carries the same text for hover.

`leading()` drops proposal and override. The year view keeps its winter column (`year-grade`). The Matura toggle stays where it is.

Alternative: keep override as a select in the cell. Rejected: a select costs ~60 px per row, and the sketch moves it into the popover.

**D2 - One popover helper for both popovers.** A small `popover({ anchor, content, onClose, side })` in `exam/client/frame.js`:
- renders an absolutely positioned `div.sl-exam-popover` in the sheet's scroll frame, placed beside the anchor and flipped when it would leave the frame or the screen;
- closes on Escape, on a click outside and when another opens (one at a time per sheet);
- on close by key, returns focus to the given element.

It is not a modal dialog: there is no focus trap, and Tab goes on into the sheet.

Alternatives:
- The native `popover` attribute (top layer). Rejected for now: anchoring needs CSS anchor positioning, which Firefox ESR does not have, and the top layer sits outside the scroll frame, so the popover would not move with a horizontally scrolled sheet.
- `<dialog>`. Rejected: modal, which is wrong for a field between cells.

**D3 - Cell notes: one textarea per open cell, not per cell.** The sheet stops rendering a `textarea.sl-exam-note` in every cell. The cell keeps a note mark (`button.sl-exam-note-mark`, at least 24 × 24, positioned in the cell's corner) when it holds a note. The cell's note text is kept in the row's data.

On focus of a result field whose cell holds a note, or on the arrow, click or mark that asks for the note field, the sheet opens the popover with one textarea:
- `saveOnChange` is bound to that cell's note endpoint as today;
- it is placed right of the cell, or left when there is no room;
- it is never over the same column below the cell.

`blur` of the cell (result field and popover both left) closes it. The arrow-key handler keeps its grid model: the "note field" of a cell is now "open the popover and focus its textarea". Up and down from a note field open the next student's popover. Escape goes to the result field.

`openNotes`, `fitMarkedNotes` and the column-wide note state are removed. `growNote` is kept for the popover textarea.

Alternative: keep a hidden textarea per cell and only restyle the active one as floating. Rejected: 22 × 20 hidden textareas, each with `saveOnChange`, are what made the active column wide to begin with, and they keep the DOM heavy.

**D4 - The sheet's frame scrolls both ways, at most one screen high.** For the header to stick under the bar, the sticky element's nearest scroll container must be the one that scrolls vertically. The sheet's `div.sl-exam-scroll` gets:
- `max-height: calc(100dvh - var(--sl-exam-bar-bottom) - <gap>)` and `overflow: auto`;
- a `thead` with `position: sticky; top: 0` inside it.

Once the page has brought the sheet's top under the bar, the frame fills the screen and its own vertical scroll takes over (scroll chaining). The header then stands right under the bar. Before that it stands in its place, so it cannot cover the title. The grey block over the title, which comes from sticky leading header cells escaping the frame, goes away with it.

Alternatives:
- A cloned header that follows the page's scroll in JS. Rejected: two headers to keep in sync for widths, marks, the `+` buttons and the hover areas.
- `overflow-x: clip` on the frame. Rejected: it removes the horizontal scrolling the sheet needs.

The trade-off (a wheel over the sheet scrolls the sheet first) is listed under Risks.

**D5 - `scroll-padding` from measured sticky sizes.** `stickyColumns` already measures the sticky columns' right edge. It also writes:
- `--sl-sticky-left` (that edge);
- `--sl-sticky-top` (the `thead` height) onto the frame.

The CSS sets `scroll-padding: var(--sl-sticky-top) 8px 8px var(--sl-sticky-left)` on the sheet's frame. The field-focus paths (the arrow handler, Enter, the save status's "go to first refused") call `field.focus({ preventScroll: true })` and then `field.scrollIntoView({ block: "nearest", inline: "nearest" })`, so the browser's own Tab focus and the scripted moves both honour the padding. A `ResizeObserver` on the `thead` keeps `--sl-sticky-top` right when header names wrap differently.

**D6 - Header: name, then date and maximum.**
- `columnLines(column)` returns the name (omitted when the column is named by its date) and a small line with the date and `/max`.
- CSS: `.sl-exam-column-head b` has `display: -webkit-box; -webkit-line-clamp: 2; max-width: 12ch; overflow: hidden`.
- The `th` loses its fixed min-height, and the header row's height comes from its content.
- The weight hint and the unreleased mark stay as they are. The unreleased header is tinted and labelled "hidden", as in the sketch, which keeps the rule "more than a small icon".

**D7 - One release notice with a disclosure list.** `releaseNotices` returns one `div.sl-exam-release-summary`:
- a `<button aria-expanded>` with the text `exam.gradebook.releaseSummary` ("{columns} columns hidden from students · {results} results");
- a list that reuses today's per-column line (`releaseNotice` / `releaseNoticeEmpty` plus `releaseAllButton`).

Releasing one column no longer reloads the whole sheet. The client removes the line, unmarks the header (`sl-exam-unreleased`) and updates the counts. The summary goes when the list is empty. The open state is not stored.

The summary stands on the actions line (D8) at the right of the title row, as in the sketch, and wraps below it on a narrow screen. Its `data-column` / `data-test` attributes move onto the list lines, so the checks that look for an offline test's notice still find it.

**D8 - The actions line.** On a page:
- the save status;
- the release summary;
- "Weights" (`exam.gradebook.configSheet` relabelled; en "Weights", de "Gewichtung"), leading to the course page as today.

"Grading scale" is dropped on a page, because the bar's tab offers it. An embedded sheet keeps Grading scale and "Open as page". The semester picker stays only for the embed, as today.

The course page's own heading keeps its name. Only the button names the part of it the teacher goes there for. If the wording check (`exam-ui-conventions`, one wording for one thing) flags this, the course page's section heading becomes "Weights" too.

**D9 - Up to 700 px.**
- A media query removes `position: sticky` from every leading cell except the name.
- `stickyColumns` only measures `data-sticky="0"` at that width; it already re-measures on resize.
- The name cell renders both forms: the full name, and `short` = last name + first initial ("Aigner L."). CSS shows one of them by width. The accessible name and `title` always carry the full name.

The photo, initials badge and Matura mark keep their place in the name cell. At 390 px the badge is hidden to win width.

**D10 - The student page's whole-year section.** `GradebookStudent.render` maps `["ws", "ss"]` only through those that hold something. Summer counts as holding something when the record has:
- an entry with `semester === "ss"` (result or note);
- or `semesters.ss.override`, `privateNote` or `feedback` set.

The record answer carries all of this already, so no server change is needed.

## Risks / Trade-offs

- [The sheet's frame scrolls on its own, so a wheel or swipe over the sheet scrolls the sheet first and the page only at its end] → The frame is at most one screen high and the content above it is one line now. Scroll chaining hands over at both ends. The check "Scrolling down a long class" covers the result.
- [The popover hides neighbouring cells while a note is open] → It opens only for the focused cell. It stands beside the cell, never below it in the same column. Escape closes it.
- [Teachers lose the view of every note of one column at once] → The note marks stay and show the text on hover, and the student page lists every note. A column-wide view would bring the width back, so it stays out of scope.
- [The override is one click deeper] → The cell is a single button that opens straight onto the override. Setting an override is rare next to entering results.
- [Checks and screenshot scripts address `.sl-exam-override`, `.sl-exam-notes-toggle`, `.sl-exam-notes-row`, `.sl-exam-note` per cell, and `.sl-exam-release-notice`] → Tasks move them to the new elements before the markup changes, as in proposal 3 (a helper first, then the change).
- [`-webkit-line-clamp` on the header] → It is supported by every current engine. Without it the name wraps further, which costs height only.

## Migration Plan

Client-only. Deploy as usual, and roll back by reverting. No stored state changes. The sheet's help state in `localStorage` is unaffected.
