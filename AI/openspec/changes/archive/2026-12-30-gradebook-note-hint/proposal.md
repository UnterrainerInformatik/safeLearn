## Why

A cell's note in the gradebook sheet opens with the right arrow at the end of a result field, or with a click on the cell's note mark. The mark only exists once the cell holds a note, so a teacher who does not know the arrow has no way to find the first note: an empty cell shows nothing, and the key is told only behind the help control. Gerald found the arrow unintuitive when asking how to comment a short test (2026-12-29). The arrow stays; it needs a sign.

## What Changes

- **An outlined note mark on the empty cell.** A cell without a note shows the note corner as an outline while the pointer is over it or the focus is in its result field. Filled means "holds a note", outlined means "a note goes here". A click on it opens the note popover with the focus in the field; its tooltip reads "Notiz hinzufügen (→)". Its pointer target is small (16 px to 24 px), so a click on the result still lands in the result field. No cell, column or row changes its size.
- **A key hint on the sheet's line.** The line above the sheet, beside the save status, names the keys that apply where the focus is: "→ Notiz" in a result field, "Esc zurück · ↑ ↓ nächster Schüler" in a note field, nothing elsewhere. The line keeps its height and its other items stay in place.
- The sheet's explanation behind the help control names the outlined corner.
- Nothing of this is shown where the sheet cannot be edited.

Not part of this change: any change to the arrow keys, a further shortcut key for notes, a note field that is open for every focused cell, a legend below the sheet, and the notes of the live view of a sitting.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `gradebook-sheet`: "A cell's note opens in a popover at the focused cell" no longer says that an empty cell shows nothing at all; two requirements are added, "An empty cell offers its note" and "The sheet's line names the keys for notes".

## Impact

- `exam/client/gradebook.js`: `notePopover` (the mark's empty state, its name and tooltip), the line above the sheet (the hint and its focus tracking).
- `css/exam.css`: the outlined mark and the hint, with tokens of `css/tokens.css` only.
- `i18n/de.json`, `i18n/en.json`: three new texts, `hintNotes` reworded.
- `test/exam-sheet.js` and the gradebook browser group in `test/exam.test.js`; `test/exam-css.test.js` keeps holding for the new rules.
- No server, database, API or MCP change.
