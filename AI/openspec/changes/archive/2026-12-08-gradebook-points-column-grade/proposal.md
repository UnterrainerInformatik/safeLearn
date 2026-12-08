## Why

When a teacher enters a paper test in points, the gradebook sheet shows only the points in the column: 17 of 24 says nothing about the grade until the teacher works it out against the course's scale. Online tests and computed offline tests already show their grade in the cell. Gerald asked on 2026-12-08 to see the grade for a points test as well, with the points still editable in the row being worked on.

## What Changes

- A manual-test or short-test column with a maximum of points shows, in every row that is not marked, the result's **grade** on the course's scale instead of the points. The points and the percentage are shown on hover.
- In the marked row (`A row can be marked`), the column shows the points field as today, editable, with the grade beside it as read-only text: `17 → 2`.
- The grade is display only. It is computed from the value the result counts as, so a group factor A:B is applied. It follows every save without a reload. Nobody can type a grade into such a column.
- A closed year's sheet and the read-only sheet show the grade with the points on hover.
- Unchanged: columns entered in percent, homework, presentations, participation, projects, online tests and computed offline tests; arrow-key movement, saving and note fields.

## Capabilities

### New Capabilities

### Modified Capabilities
- `gradebook-sheet`: new requirement "A points test shows its grade, its points in the marked row".

## Impact

- `exam/client/gradebook.js` (`resultCell`, `cellText`: grade text beside the points field, shown or hidden by the row's mark), `css/exam.css` (rules for `tr.is-marked`).
- Browser checks for the sheet (`test/exam.test.js`), `docs-exam-module.md` where it describes the sheet's cells.
- No server, API or data change: the sheet already loads the course's scale and each result's counted value.
