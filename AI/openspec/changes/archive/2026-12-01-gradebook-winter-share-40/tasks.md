## 1. Default

- [x] 1.1 In `exam/classes.js`, change `createCourse`'s parameter default `winterShare = 50` to `40`. Add a comment that the effective default lives here and the column's SQL `DEFAULT 50` (migration 004) is never used by an insert (design D1). Verify that `copyCourse` still passes the source's `winterShare` unchanged (D3).

## 2. Tests

- [x] 2.1 In `test/exam-gradebook.test.js`, rename and change the default check to "a new course starts at a winter share of 40 %" and expect `40`. Verify it fails before 1.1 and passes after it.
- [x] 2.2 In `test/exam-gradebook.test.js`, make the year-grade fixtures that assume 50 (`twoSemesters` and the override/midpoint test) set `winterShare: 50` explicitly, so `0.75`, `0.82` and `(0.95 + 0.7) / 2` stay as they are (D4). Leave the migration-004 check ("a course starts at 50 %") untouched (D2). Verify with `node --test test/exam-gradebook.test.js`.
- [x] 2.3 Add a unit check that `copyCourse` from a source at 50 produces a copy at 50, not 40, either in `test/exam-year-change.test.js` beside the existing copy check or as an extension of it. Verify with `node --test test/exam-year-change.test.js`.
- [x] 2.4 In `test/exam.test.js`, find the year-view check "combined by the winter share", whose course is created over the API without a share. Make it `PUT` `winterShare: 50` before asserting 0.82, or recompute the expectations for 40 (0.4·0.94 + 0.6·0.70 = 0.796, still grade 2). Grep the file for other assertions that rely on a freshly created course being at 50 and adjust them the same way. Verify by running those checks specifically.
- [x] 2.5 Update the `what` text in `test/coverage-map.json` if an entry mentions the 50 % default. Verify by grepping it for `50 %`.

## 3. Verification

- [x] 3.1 Run the full `npm test` once at the end and confirm it passes. A new course created from the bar's dialog shows 40 on the course page.
