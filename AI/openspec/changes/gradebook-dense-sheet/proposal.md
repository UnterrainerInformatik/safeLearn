Source: AI/open-proposals.md ("4 · Notenbuch")

## Why

At 1440×900 the gradebook shows no student row above the fold. Over it stand the actions line, one yellow notice per unreleased column and a header 250 px high that is mostly empty. Below it the four leading columns (name, proposal, override with the notes button, grade) take ~600 px, which leaves ~440 px for the results: five of twenty columns. The column header shows only date and maximum, so the teacher hovers to find out which test a column is. When the column with the cursor opens its note fields, the table grows from 2,059 to 2,587 px. Once the page scrolls, the header is gone and a grey block covers the page title. A cell reached by keyboard is half hidden under the sticky columns, and at 390 px no result can be reached at all. The bar and the start page around the sheet were reworked in proposal 3, so the sheet itself is next.

## What Changes

- **Above the sheet, one line:**
  - The actions line keeps the save status and one button, renamed from "Config sheet" to **"Weights"** (de: „Gewichtung“). On a page, the "Grading scale" button is dropped, because the bar's tab already leads there. An embedded sheet has no bar, so it keeps both buttons.
  - **One release notice instead of one per column.** It reads "2 columns hidden from students · 28 results" and opens a list with one line per column and its own "Release all". The header mark of each unreleased column stays.
- **Column header:** the column's **name is shown**, at most two lines and cut off beyond that, with date and maximum small below it. The header is as high as its content. **BREAKING** (spec): this reverses the rule "the name only on hover".
- **One grade column instead of proposal, override and grade:**
  - The cell shows the effective grade large and the proposal's percentage beside it.
  - A dot marks an overridden grade.
  - Two small marks show that a private note or feedback exists.
  - Choosing the cell opens a **popover** with the proposal, the override, the private note and the feedback, all saved as they change.
  - The notes row that opened under the student goes away. This saves ~250 px.
- **Cell notes in a popover:** only the cell with the cursor opens its note field, as a popover anchored at the cell. The active column no longer opens a 40-character field for every student. Arrow keys reach it as before: right at the end of the value, down and up between students. **BREAKING** (spec): this reverses "no popup for a note" and "the active column shows a note field for every student".
- **The header stays in view while the page scrolls down**, below the bar, and no longer lies over the page title.
- **A cell reached by keyboard is always fully visible.** Scrolling keeps it clear of the sticky columns and the sticky header, on every side.
- **Below 700 px only the name column stays in place**, with names shortened to "Aigner L.". The grade column scrolls with the results.
- **A student's page in a course** shows the "Whole year" section only once the summer holds something.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `gradebook-sheet`: the following requirements change.
  - The leading columns become name and grade (and, where they apply, the Matura toggle and the winter grade).
  - The semester's override, private note and feedback move into a popover at the grade cell.
  - The column header shows the name.
  - Cell notes open as a popover for the focused cell only.
  - One summary notice replaces one notice per unreleased column.
  - The header stays below the bar while scrolling, and a focused cell is kept fully visible.
  - Below 700 px only the name sticks, shortened.
  - A student's page shows the whole year only once it holds something.
- `year-grade`: the year view's leading columns show the winter grade beside the one grade column, not beside the proposal, override and grade.

## Impact

- `exam/client/gradebook.js`: `render` (actions line, notices), `leading`, `sheet` (headers), the row builder (leading cells, grade cell, notes toggle and notes row), the cell builder and the note-field handling (`openNotes`, `focusNote`, `fitNote`, `growNote`, `fitMarkedNotes`), the arrow-key handler, and `GradebookStudent.render`.
- `exam/client/frame.js`: `scrollingTable` and the sticky-column offsets, which the module's other tables share. Their behaviour is unchanged.
- `css/exam.css`: the gradebook sheet, its headers, sticky offsets, the popovers, the release summary and the ≤700 px layout.
- `i18n/en.json`, `i18n/de.json`: renamed and new keys (BabelEdit format).
- Browser checks in `test/exam-gradebook.test.js`, `test/exam-ui.test.js` and `test/exam-foundation.test.js` that drive `.sl-exam-override`, `.sl-exam-notes-toggle`, `.sl-exam-notes-row`, `.sl-exam-note` and `.sl-exam-release-notice`.
- `AI/ui-review/shots/shots.mjs` and `probe.mjs`: selectors for the new grade cell and the popovers.
- No server or API changes: overview, results, notes, override and release keep their endpoints.
