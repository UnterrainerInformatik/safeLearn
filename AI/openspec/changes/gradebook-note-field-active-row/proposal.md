## Why

When grading a column with feedback, the teacher types the points and then wants to read or write the student's note. Today the note field in the active column is about 20 characters wide and one line high. It only grows when the note field itself is focused. While the cursor is in the points field of the same row, a longer note shows as a cut-off single line. Gerald asked on 2026-12-08 for the field to be twice as wide, and to be open and tall as soon as its row is marked.

## What Changes

- The note fields of the active column are about 40 characters wide instead of about 20.
- In the marked row (`A row can be marked`: clicking into any field of the row marks it), the note field of the active column is expanded: it shows its text up to six lines high, the same height the focused field reaches today. Rows that are not marked keep the one-line field.
- The focused note field keeps its behaviour (grows with its text up to six lines, scrolls beyond). A focused field always belongs to the marked row, so the two rules agree.
- Arrow-key movement, saving and the marks of inactive columns stay unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities
- `gradebook-sheet`: requirement "The active column opens its notes, every other column shows only a mark" — field width about 40 characters, and the marked row's note field shows up to six lines.

## Impact

- `css/exam.css` (note field width; expanded rule for `tr.is-marked`), `exam/client/gradebook.js` (`growNote` fallback for browsers without `field-sizing`: also size the field when its row becomes marked or its column opens).
- Browser checks for the sheet (`test/`), `docs-exam-module.md` if it states the width.
- No server, API or data change.
