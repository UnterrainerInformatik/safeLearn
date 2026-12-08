## 1. Data and server

- [x] 1.1 Migration `exam/migrations/031-column-release.sql`: `assessment.released_at TEXT`; set it to now for existing `test`/`shorttest`/`homework` rows; copy `test.released_at` into each offline test's column (D1)
- [x] 1.2 `exam/gradebook.js`: export `releaseKinds`; `createColumn` leaves `released_at` NULL; `columnFromRow` carries `released`/`releasedAt` for every column of a release kind (D2, D5, D6)
- [x] 1.3 `exam/gradebook.js`: `setColumnRelease(db, columnId, released)` - refuses other kinds with `409` `exam.errors.gradebook.releaseKind` and a closed year; release keeps the first time, taking back sets NULL; answers the column (D3)
- [x] 1.4 `exam/gradebook.js`: `unreleasedColumns` reads `assessment.released_at` for the release kinds; `resultsOf` comment updated (D4)
- [x] 1.5 `exam/tests.js`: `setRelease` goes through `setColumnRelease` on the test's column and keeps `test.released_at` in step; `getTest` reads the column's state; creating and copying an offline test leaves the column unreleased (D3, D5)
- [x] 1.6 `exam/routes-gradebook.js`: `PUT`/`DELETE /exam/api/assessments/:id/release` behind the course-teacher guard
- [x] 1.7 `i18n/de.json`, `i18n/en.json`: `exam.errors.gradebook.releaseKind`; notice texts for a column with and without results; dialog texts named by column (D6)

## 2. Sheet

- [x] 2.1 `exam/client/release.js`: `releaseColumn(columnId)`; `releaseLine`/`releaseAllButton` take a column id or a test id (D6)
- [x] 2.2 `exam/client/gradebook.js`: `unreleased(column)` = `column.released === false`; `releaseNotices` for every unreleased column of the semester in sheet order, with the no-results text when `results` is 0; `data-column` on each notice, `data-test` kept for an offline test
- [x] 2.3 `exam/client/gradebook.js`: `releaseField` in the dialog of every column with a release, via the column route; no buttons in a closed year
- [x] 2.4 `css/exam.css`: check that the notice and the header tint need no change for hand-entered columns

## 3. MCP

- [x] 3.1 `exam/mcp-tools/gradebook.js`: `release_column` (`columnId`, `released`), annotations as `release_test` (D7)
- [x] 3.2 Descriptions: `get_gradebook` (`released`/`releasedAt`), `create_column` and `set_results` (starts unreleased, release with `release_column`)
- [x] 3.3 `middlewares/mcp/ai-page.js`: results workflow `create_column` → `set_results` → `release_column`; `docs-mcp.md`: row for `release_column`

## 4. Docs

- [x] 4.1 `docs-exam-module.md`: releasing a test, short test or homework column, the notice for every open column, kinds without a release; student results paragraph and the offline test's "Releasing the results" adjusted

## 5. Tests

- [x] 5.1 Server: migration keeps existing columns released and offline tests' states; a new homework/short test/test column starts unreleased; release refused for participation, presentation, project and `+`/`-` columns, in a closed year and for a student
- [x] 5.2 Server: the student results API shows no result, no note and no share in the proposal of an unreleased homework, and shows them after the release; participation is shown at once
- [x] 5.3 Browser (`test/exam.test.js`): notice for an empty new column, for a column with results, one notice per open column, "Release all" from the notice removes notice and header mark without reload; dialog release and two-click take-back on a homework column
- [x] 5.4 Browser: the existing offline-test release checks still pass; "Nothing entered yet" now expects a notice
- [x] 5.5 `test/mcp-tools.test.js`: `create_column` → `set_results` → `release_column` for a homework; `get_gradebook` reports `released`; `release_column` on participation refused with `409`; `release_test` unchanged
- [x] 5.6 Run the affected checks, then the full `npm test` once at the end (no second run in parallel)
