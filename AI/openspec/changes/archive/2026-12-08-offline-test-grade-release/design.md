## Context

An offline test is a `test` row with `kind = 'offline'`, its column an `assessment` row linked from `test.assessment_id` (migration 013). Results of a test with handouts are `manual_entry` rows typed in the sheet. Results of a test with questions are computed from `paper_grade` rows by `paperResults`. Both reach every reader through `courseEntries` (`exam/gradebook.js`). The student's own view is a single function, `resultsOf`, behind `GET /api/my/results`. It calls `courseEntries(db, course, scale, key)`, joins the student's notes with `withNotes(entries, courseNotes(db, course, key))`, and computes the proposals with `semesterProposal`, which also feeds the winter contribution to the year grade. The teacher's views (`courseOverview`, `studentRecord`, `evaluateColumn`, the sheet data, the MCP tools) call `courseEntries` and `courseNotes` on their own paths and never go through `resultsOf`.

## Goals / Non-Goals

**Goals:**
- One filter, in one place, decides what of a test a student sees. A student cannot reach an unreleased result by any other route.
- Releasing changes no result. It is a flag that only the student's view reads.

**Non-Goals:**
- No release for online tests or for ordinary manual columns.
- No release per student or per group, ever. The test is released as a whole with "Release all", because the papers of one test are corrected against each other: a mistake found on the last paper can change every result (user decision).
- No notification to students when a test is released. They see it on their next look, as with any result.
- No scheduled release ("release on Friday at 14:00").

## Decisions

**D1 — `test.released_at`, nullable, on the test.**
Migration 029 adds `released_at TEXT` to `test` and sets it to the migration time for every existing row with `kind = 'offline'`, so every result students see today stays visible (spec: "An existing test after the update"). `createOfflineTest` and `copyTest` insert NULL. Online tests keep NULL and nothing reads it for them. A timestamp rather than a boolean, because the test's page and the dialog say "released since …", and NULL already means not released. It lives on `test`, not on `assessment`, for the same reason as the factor A:B (offline-test-group-factor D1): the release belongs to the test, and the column reaches it through `test.assessment_id`. Alternative considered: a flag on `assessment`, usable later for any manual column. Rejected because no other column has asked for it, and every guard for offline tests already lives in `tests.js`.

**D2 — Filtered in `resultsOf`, before notes and proposals.**
`resultsOf` loads the set of `assessment_id`s of the course's unreleased offline tests (one query: `SELECT assessment_id FROM test WHERE course_id = ? AND kind = 'offline' AND released_at IS NULL`). It drops entries whose `columnId` is in the set before `withNotes`, and drops notes whose column is in the set before they are joined. Because `semesterProposal` receives the filtered entries, the categories, the proposal and the winter contribution are computed without the test (spec `gradebook`). `courseEntries` and `courseNotes` stay unchanged, so every teacher's view keeps counting all results. Alternative considered: a `released` option in `courseEntries`. Rejected because `courseEntries` is shared by every view, and an option there would be one parameter away from leaking into or hiding from the wrong one. `resultsOf` is the only place that answers a student.

**D3 — Teacher in student view.**
A teacher in student view who opens their own results goes through `resultsOf` with their own identity, and has no results anyway. Nothing special is needed. A teacher looking at a student uses `studentRecord`, which shows everything (spec: teachers see all).

**D4 — Release by its own route, not through `updateColumn`.**
`PUT /exam/api/tests/:id/release` sets `released_at = now()` and `DELETE /exam/api/tests/:id/release` sets it to NULL. Both use the usual course-teacher guard (`seen(req, "test", …)`) and refuse an online test with `exam.errors.tests.releaseOnlyOffline`. `PUT` on a released test keeps the first time (idempotent), and `DELETE` on an unreleased one is a no-op. The test's payload (`getTest`) and the sheet's column payload (`testFields`) gain `released` (boolean) and `releasedAt`. Alternative considered: a `released` field in the column dialog's `updateColumn`, like the factor A:B. Rejected because release is also offered on the test's page and in the correction table, which talk to the test routes, not the column routes. One route for all three places keeps it one rule.

**D5 — Two-click withdrawal like the group suggestion.**
The "Take back release" button arms on its first click (its label turns into "Click again to take back", for a few seconds) and sends `DELETE` on the second, as "Suggest groups from the seating plan" does (`offline-test`). Release itself is one click (the user's request). Release is the safe direction: nothing is lost, and the teacher can take it back.

**D6 — Where it shows.**
- The sheet's header of an unreleased offline column is tinted amber (the module's "attention" tone, as the amber stripe of the live view) and carries a closed-eye mark beside the name, with the tooltip "Not released: students do not see these results yet." A small icon alone is easy to miss in a wide sheet (user feedback). The column dialog shows the state and the button below the factor A:B.
- Above the sheet, between the module bar and the category headings, one notice line per unreleased offline test of the semester shown with at least one result: "„POS Langtest 1“ is not released: 12 results are not visible to the students yet. [Release all]". It uses the amber tone, cannot be dismissed, and its button calls the same `PUT …/release`. Afterwards the sheet redraws its column payload, so the line and the header tint go together. The count comes from the column payload: `testFields` gains `released`/`releasedAt`, and the sheet already knows the column's result count (`columnFromRow(row, results)`); for a test on paper it counts complete results only. A test without results gets no line, because there is nothing to release yet and the line would only be noise right after creating the test. "Release all" means every result of that one test, for every student and both groups. Each unreleased test gets its own line, because each test is finished on its own schedule.
- The test's page shows the state beside the test's name ("Not released" / "Released on 03.12.2026, 14:05", in the locale's format, `locale-formats`) with the button.
- The correction table shows the same line and button above the table.
All three re-read the test after the request, so a release in one place shows in the others on the next load.

## Risks / Trade-offs

- [The teacher forgets to release, and students never see a test] → The header mark stays in the sheet as a reminder. A teacher closing the semester with an unreleased test still sees it marked in the sheet.
- [The teacher's proposal and the student's shown proposal differ while a test is unreleased] → Intended. The override and the semester grade are the teacher's. A student never sees the teacher's proposal for a semester with an override anyway.
- [Withdrawing a release takes back results students have already seen] → Behind a second click, and meant only for mistakes. It cannot make a student forget, and the UI says nothing to suggest otherwise.
- [A future student-facing route reads `courseEntries` directly and skips the filter] → The filter is named and documented in `resultsOf`, and a server check asks the student's results API for an unreleased test's result. A new student route must go through `resultsOf` or apply the same filter.

## Migration Plan

Migration 029 is additive: one nullable column and one `UPDATE` for the existing offline tests. Rollback is to drop the code; the column is ignored by the old code. Deploy to safeLearn, then merge into secureLectures as usual. After the deploy on htl.dev every existing offline test shows as released; only tests created afterwards start unreleased.
