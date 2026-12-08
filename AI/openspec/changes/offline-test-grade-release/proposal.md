## Why

A student sees the result of an offline test as soon as the teacher types it into the column, or, for a test on paper, as soon as their last question is graded. Correcting a class's tests takes days, so the results trickle out one by one: the first students know their grade while the rest of the stack is still uncorrected, they compare, and the teacher cannot go back over the first ones before anyone sees them. The teacher wants to enter and correct at their own pace and then release the whole test to the class with one click.

## What Changes

- **New:** an offline test carries a release. Until the teacher releases it, nothing of the test's column reaches a student: no result, no note in the column, and the result does not count in the category fractions, the proposal or the year grade the student sees.
- **New:** one click, "Release all", releases every result of the test at once, for every student and both groups. There is no release of a single student's result: the papers are corrected against each other, and a mistake found on the last one can change all of them. It is offered in the column's dialog in the sheet, on the test's page, and in the correction table of a test on paper. Once released, every result of the column is shown to its student at their next look, and every result entered or changed later (a make-up, a correction) is shown at once, as today.
- **New:** a released test can be taken back to unreleased with a second confirming click, for a release made by mistake.
- **New:** the sheet makes a missing release hard to overlook: the header of an unreleased offline column is tinted and marked, with a tooltip, and above the sheet a notice per unreleased test that holds results names the test, how many results the students do not see yet, and carries the release button itself. The test's page and the correction table say whether the test is released and since when.
- **Unchanged for teachers:** the sheet, the overview, a student's record, the evaluation and the MCP tools show and count every result, released or not.
- **Unchanged:** online tests (their result goes with the attempt, `exam-attempt-review`) and every manual column that is not an offline test.
- **Migration:** every offline test that exists when the change is deployed counts as released, so no result a student already sees disappears. Every offline test created afterwards, a copied one included, starts unreleased.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `offline-test`: a new requirement that an offline test's results reach its students only once the teacher has released the test, with the release, its withdrawal and the marks in the sheet.
- `gradebook`: the requirement on a student's own results excludes the column of an unreleased offline test, its notes and its share in the fractions, the proposal and the year grade.

## Impact

- `exam/migrations/029-offline-test-release.sql`: a nullable `released_at` on `test`, set for every existing offline test.
- `exam/tests.js`: `createOfflineTest` and the copy leave `released_at` empty. A new `setRelease(db, testId, released)`.
- `exam/routes-tests.js`: `PUT/DELETE /tests/:id/release`, teacher only.
- `exam/gradebook.js`: `resultsOf` drops the entries and notes of unreleased offline tests before it computes the proposals. The column the sheet gets carries `released`.
- `exam/client/gradebook.js`, `exam/client/tests.js` (test page, correction table): the button, the withdrawal and the marks.
- `i18n/en.json`, `i18n/de.json`: the new labels and tooltips.
- `test/`: server checks of the student's results before and after release, and a browser check of the button and the header mark.
