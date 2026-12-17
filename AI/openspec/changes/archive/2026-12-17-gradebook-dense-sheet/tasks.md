## 1. Baseline and test helpers

- [x] 1.1 Pull. Then run `SHOTS_FILTER='gradebook'` with `node AI/ui-review/shots/driver.mjs shots.mjs` and `probe.mjs`, and keep the "before" numbers: rows and result columns visible at 1440×900, header height, sticky right edge, table width with and without an active column, and what is reachable at 390 px
- [x] 1.2 Add browser-test helpers `openGradeCell(page, student)`, `setOverride(page, student, grade)`, `openCellNote(page, student, column)` and `releaseFromNotice(page, column)`. Move every check that drives `.sl-exam-override`, `.sl-exam-notes-toggle`, `.sl-exam-notes-row`, per-cell `.sl-exam-note` or `.sl-exam-release-notice` to these helpers, still against today's markup, and run those checks green

## 2. Popover building block

- [x] 2.1 `exam/client/frame.js`: `popover({ anchor, content, onClose, returnFocus })`. Absolutely positioned in the anchor's scroll frame, beside the anchor and flipped at the frame or screen edge, one per frame, closed by Escape and by an outside click, focus returned on close by key (D2)
- [x] 2.2 `css/exam.css`: `.sl-exam-popover` in the module style, light and dark, with a shadow and no layout effect on the table

## 3. Grade cell

- [x] 3.1 `leading()`: drop proposal and override, keep name, Matura toggle and (year view) winter, then grade (D1)
- [x] 3.2 Row builder: one sticky `td.sl-exam-grade` with a button holding the effective grade, the proposal's percent, the override dot with its text alternative, and the private-note and feedback marks. Accessible name and `title` with the proposal, the override and the texts. `–` without a proposal
- [x] 3.3 Grade popover: the proposal line, the override select and the private note and feedback textareas with their labels, saved through `saveOnChange` as today. On save, update the cell, the marks and the row tone without a reload. In a read-only sheet show text without fields
- [x] 3.4 Remove the notes toggle, the notes row (`sl-exam-notes-row`, `sl-exam-notes-panel`) and their CSS. Make sure the arrow handler never lands on the grade cell

## 4. Cell notes in a popover

- [x] 4.1 Stop rendering a textarea per cell. Keep the note text in the row data, with a `button.sl-exam-note-mark` (≥ 24 × 24) where a note exists (D3)
- [x] 4.2 Open the note popover on focus of a result field whose cell holds a note, on right-arrow at the end of a result field, on a click of the mark, and on a click of an online-test cell. One textarea with `saveOnChange` to the cell's note endpoint, `growNote` up to six lines, placed right of the cell or else left
- [x] 4.3 Arrow handler: right and left between result field and note field, up and down between the same column's note fields (opening the next popover, first or last line rule), Escape back to the result field, close when the cell loses focus
- [x] 4.4 Remove `openNotes`, `fitNote` and `fitMarkedNotes` and the active-column state and CSS. The note mark updates after a save or a removal

## 5. Header, frame and scrolling

- [x] 5.1 `columnLines`: name (left out when named by date), then the date and `/max` small below. CSS line-clamp 2 at about 12ch, no fixed header height. The unreleased header is tinted with a "hidden" label (D6)
- [x] 5.2 Sheet frame: `max-height` from `--sl-exam-bar-bottom`, `overflow: auto`, `thead` sticky at `top: 0` inside it. Remove whatever lets the leading header cells cover the page title (D4)
- [x] 5.3 `stickyColumns`: publish `--sl-sticky-left` and `--sl-sticky-top` on the frame, with a `ResizeObserver` on the `thead`. CSS `scroll-padding` from them (D5)
- [x] 5.4 Scripted focus moves (arrows, Enter, the save status's way to a refused field, popover return) use `focus({ preventScroll: true })` and then `scrollIntoView({ block: "nearest", inline: "nearest" })`
- [x] 5.5 Up to 700 px: only `data-sticky="0"` sticks. The name cell renders full and short ("Aigner L."), and CSS picks by width. The accessible name stays full, and the badge is hidden at 390 px (D9)

## 6. Head of the page

- [x] 6.1 `releaseNotices` → one summary button with counts plus a disclosure list of today's per-column lines with "Release all". `data-column`/`data-test` go on the lines. Without a closed year, a release updates the line, header mark and counts in place (D7)
- [x] 6.2 Actions line: save status, release summary, "Weights". "Grading scale" only on an embed, next to "Open as page" (D8)
- [x] 6.3 i18n in `i18n/en.json` and `i18n/de.json` (BabelEdit, same keys): `exam.gradebook.configSheet` → "Weights" / "Gewichtung", plus new keys `releaseSummary`, `releaseSummaryOne`, `gradeCellLabel`, `overridden` (if not reused), `notePopover`, `gradePopover` and the short-name pattern

## 7. Student page and year view

- [x] 7.1 `GradebookStudent.render`: render the whole-year section only when the record has a summer entry (result or note), a year override, a private note or feedback (D10)
- [x] 7.2 Year view: the winter column stands before the grade cell, and an overridden winter grade keeps its mark

## 8. Verification

- [x] 8.1 Browser checks for the grade cell: override set and removed, row tone, marks after saving private note and feedback, one popover at a time, Escape returns focus, closed year without fields, arrows never reach the grade cell
- [x] 8.2 Browser checks for cell notes: the sheet's width is unchanged with the cursor in a noted column, right arrow into the note, down to the next note, Escape back, a note on an online-test cell, removing a note clears the mark
- [x] 8.3 Browser checks for the header and scrolling: the name visible and clamped, the full name on hover, the header below the bar after scrolling 700 px, the page title uncovered at the top, Shift+Tab ×5 and right arrow to the last column leave the field fully visible
- [x] 8.4 Browser checks for the release notice (one line for three columns, counts after one release, list order, closed year without buttons) and the actions line (no Grading scale on a page, present when embedded)
- [x] 8.5 Browser checks for 390 px (`Aigner L.`, only the name sticks, two result columns beside it) and for the student page (no whole year in November, shown after a summer result or year feedback)
- [x] 8.6 Acceptance: at 1440×900 the WMC sheet (22 × 15) shows ≥ 12 rows and ≥ 10 result columns, measured in a check
- [x] 8.7 Update `AI/ui-review/shots/shots.mjs` and `probe.mjs` selectors. Run them again and compare with sketch 1 and the numbers from 1.1
- [x] 8.8 Run the affected checks, then the full `npm test` once
