## 1. Sheet

- [x] 1.1 Add `isPointsTest(column)` (manual test or short test, `maxPoints !== null`, not paper, not read-only) in `exam/client/gradebook.js`
- [x] 1.2 In `resultCell`'s editable branch, add a `.sl-exam-points-grade` span for such columns, filled with `gradeOn(stored.value, this.scale)` and the `testResultTitle` hover, empty without a result; refresh it in `onSaved`
- [x] 1.3 Make a click on the grade text focus the points field, with `mousedown` default prevented
- [x] 1.4 In the read-only branch, show the grade for such columns with the points on hover (`cellText` with the scale)

## 2. Styles

- [x] 2.1 In `css/exam.css`, collapse the points field of such cells in rows without `.is-marked` (still focusable) and show the grade in its place
- [x] 2.2 In `tr.is-marked`, show the field and the grade small after it; check light and dark mode

## 3. Checks and docs

- [x] 3.1 Browser check in `test/exam.test.js`: an unmarked row shows the grade with points on hover, the marked row shows the points field and grade, a save updates the grade, the down arrow moves into the next row's points field, a percent column is unchanged
- [x] 3.2 Update `docs-exam-module.md` where it describes the sheet's cells
- [x] 3.3 Run the targeted sheet checks, then the full `npm test` once
