Source: AI/open-proposals.md — **Frage eines geschriebenen Tests korrigieren (für den Nachtermin)**

## Why

On 2026-12-08 Gerald decided that a make-up sitting gets the same questions as the first sitting. When a question turns out to be wrong or too hard after the first sitting, he wants to correct it at once, and the correction has to reach the grading. Today it cannot. Once an attempt has started, the test's snapshot is fixed: a pool edit no longer reaches the test (`online-test`), and the only correction left is an admin taking the question out of the test altogether (`removeWrittenQuestion`, which rescores every attempt).

Gerald decided the shape on 2026-12-13:
- The question is corrected **in the pool**, with the editor that exists. There is no editor for a test's snapshot.
- The written test takes the correction as a **new version** of the question. Every attempt that starts afterwards gets the new version. The attempts already written keep the version their students saw.
- For the attempts that have the earlier version, the teacher chooses how it counts: as graded, graded again by the corrected solution, or counted as correct for everybody. Its weight can be set apart from the new version's, e.g. 7 to 10, so a flawed question counts less for those who had it.
- Any teacher of the course may do this, not only an admin.

## What Changes

- **A written test sees a corrected pool question.** On the page of a test that has attempts, a question whose pool question has changed since the snapshot is marked "changed in the pool", with an action to take over the correction.
- **Taking over a correction adds a version.** The test holds a new copy of the question as the pool now has it, with the same place in the test. Attempts that start from then on get the new version instead of the earlier one. Attempts already started, including those still being written, keep theirs. If no attempt holds the earlier version yet, it is simply replaced.
- **The earlier version's treatment.** Taking over asks how the earlier version counts for the attempts that have it:
  - **as graded**: by its own correct answers;
  - **by the corrected solution**: by the new version's correct answers, answer for answer. Offered only when both versions have the same type and the same number of answers;
  - **as correct**: it scores for every attempt that has it.

  The treatment can be changed later. Every submitted attempt holding that version is scored again, and the gradebook follows.
- **Each version has its own weight.** The new version takes the earlier one's weight, and the teacher may change it until an attempt holds it. The earlier version's weight stays changeable for good, from 0 to 10; 0 means it no longer counts for those attempts. An attempt's points are measured against the total weight of the questions it holds, which it already stores (`question_count`).
- **Every view shows the version an attempt had.** The test page lists a question's versions with how many attempts hold each one. The review, the live view's grade, the board solution's shares and the results read the version of each attempt.
- **Taking out a question takes out all its versions** (the admin's existing correction).
- **MCP.** `get_test` reports a question's versions and whether its pool question has changed. A new changing tool takes over a correction with treatment and weights, through the same checks as the browser route.

## Capabilities

### New Capabilities
- `written-test-correction`: taking over a pool correction into a written online test as a new version; the earlier version's treatment and weight; how the test page, the review, the board solution and the results show the versions; taking out a versioned question; the MCP tool.

### Modified Capabilities
- `online-test`: a written test's snapshot stays fixed *except* for a correction taken over explicitly (`A test is assembled by hand and snapshots its questions`, `A test can be changed only until it is first written`); grading counts each attempt's points out of the weight of the questions it holds and applies a version's treatment (`Grading is server-side and all-or-nothing`); a superseded version's weight is changeable and may be 0 (`Each question of an online test carries a weight`).
- `mcp-tools`: the test tools take over a correction (`Tests and sittings can be listed, created and run`).

## Impact

- **Schema**: migration 040 rebuilds `test_question` with a version link (the version it supersedes), the earlier version's treatment, and uniqueness only among the current versions. The closed-year triggers are dropped and recreated, as in 024. The weight check allows 0 for a superseded version.
- **Server**: `exam/tests.js` (pool comparison, taking over, the treatment and weight of a version, `removeWrittenQuestion` over all versions, `testQuestions`), `exam/attempts.js` (a new attempt gets the current versions only; `questionScores` applies the treatment), `exam/routes-tests.js` (new teacher routes), the review, the board solution and the result views reading per version.
- **Client**: `exam/client/tests.js`, the test page: the mark, the take-over dialog, the version list, the weight and treatment of an earlier version. i18n keys in both BabelEdit files.
- **MCP**: `exam/mcp-tools/` (`get_test` output, new tool), `/ai` page listing.
- **Tests**: `test/exam-tests.test.js`, `test/exam-attempts*`, `test/mcp-tools.test.js`, a migration check.
- No change to offline tests (on paper), to the pool editor, or to tests not yet begun (they follow the pool as before).
