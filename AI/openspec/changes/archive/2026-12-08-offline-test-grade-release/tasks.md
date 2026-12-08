## 1. Data

- [x] 1.1 Add `exam/migrations/029-offline-test-release.sql`: `ALTER TABLE test ADD COLUMN released_at TEXT`, then set `released_at` to the migration time for every row with `kind = 'offline'` (design D1), with a header comment in the style of 020/028
- [x] 1.2 Make sure `createOfflineTest` and `copyTest` in `exam/tests.js` leave `released_at` NULL (a copy of a released test starts unreleased)

## 2. Release on the server

- [x] 2.1 Add `setRelease(db, testId, released)` to `exam/tests.js`: refuses an online test with `exam.errors.tests.releaseOnlyOffline`, keeps the first time on a repeated release, sets NULL on withdrawal (design D4)
- [x] 2.2 Add `PUT` and `DELETE /tests/:id/release` to `exam/routes-tests.js` behind `seen(req, "test", …)`, answering the test as `getTest` does
- [x] 2.3 Add `released` and `releasedAt` to the test payload (`getTest`) and to the sheet's column payload (`testFields` in `exam/gradebook.js`)
- [x] 2.4 Filter in `resultsOf` (`exam/gradebook.js`): load the `assessment_id`s of the course's unreleased offline tests, drop their entries before `withNotes` and their notes before the join, so categories, proposal and winter contribution are computed without them (design D2). Document there that every student-facing route must go through this filter
- [x] 2.5 Add the error key and the new labels and tooltips to `i18n/en.json` and `i18n/de.json` (same keys, BabelEdit format): state "Not released" / "Released on …", "Release all", "Take back release", the armed "Click again to take back", the header tooltip

## 3. Client

- [x] 3.1 Sheet (`exam/client/gradebook.js`): amber header tint plus closed-eye mark with tooltip on an unreleased offline column; state line and release / take-back buttons in the column dialog, below the factor A:B (design D6)
- [x] 3.2 Sheet: notice line above the sheet per unreleased offline test of the shown semester with at least one result, naming the test and the count of hidden results, with its own "Release all" button; line and header tint disappear after release without a reload
- [x] 3.3 Test page (`exam/client/tests.js`): state line beside the test's name with the same buttons, for offline tests only
- [x] 3.4 Correction table of a test on paper: the same state line and buttons above the table
- [x] 3.5 Take-back as a two-click button, armed on the first click like "Suggest groups from the seating plan" (design D5); release in one click
- [x] 3.6 Styles in `css/exam.css` for the mark and the state line, light and dark

## 4. Checks

- [x] 4.1 Server checks in `test/exam-offline.test.js` (and `test/exam-paper.test.js` for a test on paper): a result and a note in an unreleased test do not reach `GET /api/my/results` and do not move the student's proposal, while the teacher's sheet and record count it; after `PUT …/release` they do; a result entered after the release shows at once; `DELETE …/release` hides them again; a student and a teacher in student view are refused both routes; an online test is refused
- [x] 4.2 Migration check: an offline test created before 029 is released afterwards, a new and a copied one are not
- [x] 4.3 Browser check: the header mark and its tooltip on an unreleased column, no notice while the column is empty, the notice with the count once results are typed, release from the notice removes notice and mark without a reload, release from the column dialog works too, take-back needs the second click, the student's Exams page shows the result only after release
- [x] 4.4 Register the new migration and the new behaviour in `test/coverage-map.json` (guards and the "what" text of the offline check)
- [x] 4.5 Run the affected checks first, then the full `npm test` once at the end

## 5. Docs

- [x] 5.1 Update `AI/architecture.md` (feature table row for offline tests, the release flag) and `docs-exam-module.md` where offline results and the student's results are described
