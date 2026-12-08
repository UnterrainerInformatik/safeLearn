## Why

A teacher grades a homework, a short test or a test typed into the sheet student by student, and every grade reaches the student the moment it is saved. Only an offline test can be held back until it is complete and then released (`offline-test-grade-release`). Gerald wants to work the same way for every graded test and homework: enter the grades, then, at the end, release that one column on purpose. On 2026-12-08 he named the kinds: offline tests (as now), homework, short tests and tests. Participation stays visible at once because it is ad hoc. Projects stay visible because they are graded over five weeks and cannot wait for each other. Online tests stay as they are because they are graded all at once with their attempts.

## What Changes

- Every gradebook column of kind test, short test or homework can be released or not released. This covers the columns entered by hand and the columns of offline tests alike. Until its column is released, a student receives nothing of it: no result, no note, no share in the fractions, the proposal or the year grade.
- A new column of these kinds starts not released, whether it is created in the sheet, over MCP (`create_column`) or with an offline test. Every column that exists before the update counts as released, and an offline test keeps the release state it has.
- Participation rounds, presentations, projects with their `+`/`−` columns and online tests have no release. Their results reach the student as soon as they are saved, as today.
- Release and its withdrawal work exactly as for offline tests today: "Release all" with one click, "Take back release" with a second click, never one student or one group alone. The column's dialog shows the state and the buttons for every column that has a release. The test's page and the correction table of an offline test keep theirs.
- The sheet shows a yellow notice above the sheet for **every** column of the semester shown that is not released, also for one without results, with "Release all" in it. Today a column without results gets only the header mark. The header of each such column carries the amber tint and the closed-eye mark, as an offline test's does today.
- MCP: a new tool `release_column` releases a column by its id or takes the release back. It is refused with `409` for a kind without a release. `release_test` stays and does the same for an offline test's column. `get_gradebook` reports for each column whether it is released. The results workflow on the `/ai` page becomes `create_column` → `set_results` → `release_column`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `gradebook-sheet`: new requirement "A test, a short test or a homework reaches its students only once released", covering the release state, the notice for every unreleased column, the header mark and the dialog.
- `gradebook`: "A student sees their own results live, and only their own" hides every unreleased column, not only an offline test's.
- `offline-test`: "An offline test's results reach its students only once the teacher releases them" refers to the column's release; its notice is shown also while the column holds no result.
- `mcp-gradebook-tools`: "The LLM can release an offline test's results" becomes the release of any column that has one, with `release_column`.

## Impact

- Database: migration 031 adds `assessment.released_at`, sets it for every existing column of the three kinds, and copies each offline test's release state into its column.
- Server: `exam/gradebook.js` (`createColumn` starts unreleased, a new `setColumnRelease`, the column payload carries `released`/`releasedAt` for every column with a release, the filter in `resultsOf` reads the column), `exam/tests.js` (`setRelease`, `getTest` and the creation and copy of an offline test go through the column), `exam/routes-gradebook.js` (`PUT`/`DELETE /exam/api/assessments/:id/release`).
- Client: `exam/client/gradebook.js` (`unreleased`, `releaseNotices`, `releaseField` for every column with a release, a notice without results), `exam/client/release.js` (release by column), `css/exam.css` if the notice needs a variant, `i18n/de.json` and `i18n/en.json`.
- MCP: `exam/mcp-tools/gradebook.js` (`release_column`, `released` in `get_gradebook`, descriptions of `create_column` and `set_results`), `middlewares/mcp/ai-page.js`, `docs-mcp.md`.
- Docs: `docs-exam-module.md`.
- Tests: `test/exam.test.js` (sheet, dialog, notice, student view), `test/mcp-tools.test.js`, the server checks of the student results API.
- Order: apply after `mcp-column-tools` is archived, because `create_column` comes from that change.
