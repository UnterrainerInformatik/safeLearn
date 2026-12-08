## Context

The active column is opened by `openNotes` (`exam/client/gradebook.js`), which sets `is-note-open` on that column's cells. `markRows` (`exam/client/frame.js`) sets `is-marked` on the clicked or focused row's `tr`. The note field (`.sl-exam-note`) is `20ch` wide and `1lh` high in an open cell. Only `:focus` grows it (`field-sizing: content`, max `6lh`). `growNote` sizes it from JavaScript on focus, input and blur where `field-sizing` is missing (Firefox).

## Goals / Non-Goals

**Goals:** Expand the note field from the row marking alone, without a redraw or any extra state.

**Non-Goals:** Notes in other tables (results pages, live view `sl-exam-live-note`). Any change to marks, arrow keys or saving.

## Decisions

### D1 The expanded field follows `tr.is-marked`, not `:focus-within`
The rule is `.sl-exam-sheet tr.is-marked .is-note-open .sl-exam-note`, with the same sizing the `:focus` rule has today (`field-sizing: content; height: auto; min-height: calc(1lh + 6px); max-height: calc(6lh + 6px); overflow-y: auto`). The `:focus` rule stays for the case where a row is not marked yet.
*Alternative*: `tr:focus-within`. Rejected: the spec speaks of the marked row, and the marking survives a click on a row's name cell, which has no focus.

### D2 Width `40ch` for every open note field
Only the width changes; the one-line height of unmarked rows stays. The active column gets wider, and the sheet already scrolls sideways (sticky name and grade columns stay).

### D3 Fallback sizing on marking
`growNote` today reacts to the field's own focus. Where `field-sizing` is missing, it must also run when the row is marked or the column opens. `openNotes` and the row marking call one function, `fitMarkedNotes(table)`. It sizes the note field(s) of the marked row in the open column and resets the others. With `field-sizing` support it does nothing.

## Risks / Trade-offs

- [The marked row gets taller and the rows below shift down while moving with the arrow keys] → The height is capped at six lines, which is the same jump the focused field causes today. A one-line note does not change the height at all.
- [Wider column on narrow screens] → The sheet scrolls sideways. Only one column is open at a time.
