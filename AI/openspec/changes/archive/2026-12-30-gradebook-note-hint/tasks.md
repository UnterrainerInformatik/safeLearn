## 1. Outlined mark

- [x] 1.1 `exam/client/gradebook.js`, `notePopover`: replace the mark's `hidden` by an empty state attribute, set on creation and in `onSaved`; give the empty mark the tooltip `noteAdd` and the accessible name `noteAddFor`, the filled one its note's text and `noteMark` as today
- [x] 1.2 `css/exam.css`: show the empty mark only under `td:hover` and `td:focus-within`, 16 × 16 px, drawn as a frame of the same triangle with `--sl-exam-note-dot`; narrow the `:has()` padding rule to marks that are not empty; remove the `[hidden]` rule
- [x] 1.3 Check that the read-only cells (closed year, a student who left) still build no button and show no outline

## 2. Key hint

- [x] 2.1 Add the hint element to the sheet's line after the save status, only where the sheet is open for editing, with a reserved width so the line's items do not move
- [x] 2.2 One `focusin`/`focusout` pair on the gradebook element sets the hint: `keysResult` in an editable result field, `keysNote` in a note field, empty otherwise, without flicker between cells
- [x] 2.3 `css/exam.css`: the hint as secondary text (0.9em token, quiet colour), no live region

## 3. Texts

- [x] 3.1 Add `noteAdd`, `noteAddFor`, `keysResult`, `keysNote` to `i18n/de.json` and `i18n/en.json`; reword `hintNotes` in both to name the outlined corner

## 4. Tests and checks

- [x] 4.1 `test/exam-sheet.js`: helpers for the mark's state (none, outlined, filled) and the line's hint
- [x] 4.2 Browser tests in the gradebook group of `test/exam.test.js` for the scenarios of "An empty cell offers its note": hover, click opens and stores, focus by arrow, click into the result, note left empty, closed year; and the added scenario "An empty cell at rest"
- [x] 4.3 Browser tests for "The sheet's line names the keys for notes": result field, note field, outside the sheet, online test's cell; the line's height and the positions of save status and "Gewichtung" are the same with and without the hint
- [x] 4.4 Measure that hovering and focusing an empty cell leaves the column's width, the row's height and the result's position unchanged, in Chromium and headless in Firefox
- [x] 4.5 Run the unit tests (`test/exam-css.test.js` among them) and the gradebook browser group; ask Gerald before a full `npm test`
- [x] 4.6 Look at the sheet in the browser at the shipped size, light and dark: the outline reads as the note corner, and crossing cells with the pointer does not read as flicker (else add the delay of design.md)
