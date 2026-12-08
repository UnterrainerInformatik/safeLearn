## Context

The release exists for offline tests only (`offline-test-grade-release`). It lives on the test, `test.released_at` (migration 029). `setRelease` in `exam/tests.js` writes it, behind `PUT`/`DELETE /exam/api/tests/:id/release`. `resultsOf` in `exam/gradebook.js` is the only function that answers a student. Through `unreleasedColumns`, it drops every entry and note of an unreleased offline test's column before the proposals are computed. The sheet's column payload (`columnFromRow`) carries `released`/`releasedAt` only for a column with a `test_id`. On the client, `unreleased(column)` checks for a `testId`. `releaseNotices` shows a notice only for a column with results, and `releaseField` in the column dialog talks to the test routes.

An offline test's column is an `assessment` row of kind `test` or `shorttest` (`offlineColumnKinds`). The kinds that get a release are exactly test, shorttest and homework, so every column that needs a release is an `assessment` row of one of these kinds. Online tests are not `assessment` rows: `onlineColumns` builds them from the test and its attempts, so they cannot carry a release by accident. A column's kind cannot be changed after it is created (`updateColumn` takes name, date, maximum and factor only).

## Goals / Non-Goals

**Goals:**
- One place stores a release, and one filter in `resultsOf` decides what a student sees, for offline tests and hand-entered columns alike.
- An offline test behaves exactly as before, except that its notice now shows also while its column is empty.

**Non-Goals:**
- No release for participation, presentations, projects, `+`/`−` columns or online tests (user decision, see proposal).
- No release per student or group, no scheduled release, no notification to students. This follows the offline test's non-goals.
- No change to the grade display in the sheet. Showing the grade for homework and columns in percent is a separate change.

## Decisions

**D1 — The release moves to the column: `assessment.released_at`.**
Migration 031 adds `released_at TEXT` to `assessment`. It sets the column to the migration time for every existing row of kind `test`, `shorttest` or `homework`, then copies `test.released_at` into the column of every offline test, which can be NULL. So no student loses a result they see today, and an unreleased offline test stays unreleased. Other kinds keep NULL, and nothing reads it for them. Alternative considered: a second flag on `assessment` for hand-entered columns beside `test.released_at`. Rejected because two flags would need two filters and two client paths that say the same thing. The column is what the student sees, so the release belongs there. This reverses offline-test-grade-release D1, whose stated reason ("no other column has asked for it") no longer holds.

**D2 — Which kinds have a release: one constant.**
`releaseKinds = ["test", "shorttest", "homework"]` is exported from `exam/gradebook.js` beside `entryKinds`. Server, payload and MCP read it. `offlineColumnKinds` is a subset of it, so every offline test's column has a release without a special case.

**D3 — One server function, two routes into it.**
`setColumnRelease(db, columnId, released)` in `exam/gradebook.js` does three things. It refuses a kind outside `releaseKinds` (`409`, `exam.errors.gradebook.releaseKind`) and a closed year (`exam.errors.years.closed`). It sets `released_at = now()` only if it is NULL, so releasing again keeps the first time. To take a release back it sets NULL. New routes `PUT`/`DELETE /exam/api/assessments/:id/release` call it behind `seen(req, "assessment", …)` and answer the column as the sheet reads it. `setRelease` for a test keeps its route and its refusal of an online test, and calls `setColumnRelease` on `test.assessment_id`. It also writes `test.released_at` in step, so that a rollback to the old code still reads the right state (see Migration Plan). `getTest` reads `released`/`releasedAt` from the column. Alternative considered: dropping the test routes and having the test's page call the column route. Rejected because the test's page and the correction table know the test rather than its column, and the routes are part of the MCP and offline-test contract.

**D4 — The filter reads the column.**
`unreleasedColumns(db, courseId)` becomes one query: `SELECT id FROM assessment WHERE course_id = ? AND kind IN (releaseKinds) AND released_at IS NULL`. Everything else in `resultsOf` stays: entries and notes of those columns are dropped before `withNotes` and `semesterProposal`. The comment that every student route must go through `resultsOf` stays and names the new rule.

**D5 — New columns start unreleased.**
`createColumn` inserts NULL for every kind. Only the three kinds read it, so for them it means "not released". The offline test's `insertTest` and `copyTest` create their column with NULL too, which is the same rule as today. So the sheet, `create_column` and offline tests all start unreleased without a parameter. Alternative considered: an option "release at once" when creating a column. Rejected because the notice and "Release all" are one click away, and a second path would undermine "enter, then release".

**D6 — The sheet: every unreleased column, one notice each.**
- `columnFromRow` puts `released`/`releasedAt` on every column whose kind is in `releaseKinds`, not only on a test's column. `unreleased(column)` becomes `column.released === false`.
- `releaseNotices` lists every unreleased column of the semester shown, in the sheet's column order, whether `results` is 0 or not (user decision 2026-12-08). The text with results stays as it is now, generalised from "test" to "column". A column without results gets its own text: "„SEW Test 2“ is not released yet: no results entered so far." Both carry "Release all". The notice's data attribute becomes `data-column` (the column id). For an offline test it also keeps `data-test`, so existing checks and styles keep working.
- `releaseField` in the column dialog is shown for every column with a release. It calls the column route. `exam/client/release.js` gets `releaseColumn(columnId)` and a `releaseLine` that takes either a test id or a column id, so the test's page and the correction table keep their test calls unchanged.
- The header's amber tint and closed eye already follow `unreleased(column)`, so they need no other change.
- i18n keys move from `exam.offline.*` to `exam.gradebook.release*` where the text names a column. The offline-specific texts of the test's page stay.

**D7 — MCP.**
`release_column` (`columnId`, `released` default true) gets the same annotations as `release_test` and calls `setColumnRelease` on the seen column. `release_test` stays as it is. `get_gradebook` returns the column payload, so it carries `released`/`releasedAt` from D6 without extra code. Its description says what the two fields mean. The descriptions of `create_column` and `set_results` say that a test, short test or homework column starts unreleased and that students see the results only after `release_column`. The `/ai` page's results workflow names the three steps. `docs-mcp.md` gets the row for `release_column` (`PUT`/`DELETE /exam/api/assessments/:id/release`).

## Risks / Trade-offs

- [A teacher used to results showing at once forgets to release a homework, and the students never see it] → The yellow notice stands above the sheet for every open column, also an empty one, and cannot be dismissed. The behaviour change goes into `docs-exam-module.md`.
- [On secureLectures, columns created after the deploy no longer reach students by themselves] → Intended, and requested by the only teacher using it. Every existing column counts as released, so nothing visible disappears.
- [A new empty column adds a notice at once, so the area above the sheet grows with many open columns] → Intended (user decision). One line per column, in sheet order, so the list is the to-do list of what still needs releasing.
- [`test.released_at` and `assessment.released_at` drift apart] → Only `setRelease` writes `test.released_at`, always together with the column, and nothing reads it any more. A later change can drop it.
- [A future student route reads `courseEntries` directly] → Unchanged from the offline test's design: the filter lives in `resultsOf`, and the server check of the student results API now also asks for an unreleased homework.

## Migration Plan

Migration 031 is additive: one nullable column, one `UPDATE` for existing columns of the three kinds, and one `UPDATE` copying each offline test's state into its column. To roll back, drop the code. The old code reads `test.released_at`, which `setRelease` keeps in step. A homework released only through the new column route is invisible to the old code, but it is visible anyway, because the old code knows no release for homework. Deploy to safeLearn, then merge into secureLectures as usual. Apply this change after `mcp-column-tools` is archived, because `create_column` comes from there.
