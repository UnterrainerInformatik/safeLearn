## Context

An online test holds a copy of its questions in `test_question` and `test_answer`. Until the test begins, every pool write refreshes that copy (exam-questions-follow-pool D1). From then on it is the snapshot. A new attempt places **every** `test_question` row of its test (`exam/attempts.js`, the attempt start), in a shuffled order, with a token per answer. `attempt.question_count` stores the total weight of the attempt's questions at its start. `questionScores` grades each placed row against its `test_answer.correct` flags, and `scoreAttempt` sums the weights.

`removeWrittenQuestion` (admin only) already does a correction of a written test: one transaction that changes the snapshot, then `question_count` and `score` are set again for every attempt and the gradebook follows on read. This change follows the same pattern.

Constraints found in the code:
- `test_question` has `UNIQUE (test_id, handout_group, position)` and `UNIQUE (test_id, handout_group, question_id)`. Two versions of one pool question in the same place break both. SQLite cannot change a UNIQUE in place, so the table is rebuilt as in 011, 023 and 024, with the closed-year triggers of `test_question` and `test_answer` dropped and recreated.
- `weight` has `CHECK (weight BETWEEN 1 AND 10)`. An earlier version needs 0.
- `attempt.score` and `question_count` are `INTEGER`. With whole-number weights per version (D4) they stay whole numbers.
- `response` and `attempt_token` reference `test_answer` ids. A version therefore never rewrites the answers of an earlier version; it adds its own rows.
- The closed-year triggers refuse any write to `test_question` of a closed year. A correction in a closed year is refused the same way.

## Goals / Non-Goals

**Goals:**
- A correction made in the pool reaches the attempts that start after the teacher takes it over, and only those.
- The teacher decides how the earlier version counts and how much it weighs. Every result follows at once.
- Any teacher of the course can do it in the browser, and over MCP.

**Non-Goals:**
- No editor for a test's snapshot. The pool editor stays the only place a question is edited.
- No automatic takeover: a pool edit never changes a written test by itself.
- Offline tests (on paper) are not covered: their results are entered by hand.
- No change to tests not yet begun.

## Decisions

### D1 — A version is a new `test_question` row that supersedes the earlier one

Migration 040 rebuilds `test_question` with two new columns:
- `supersedes INTEGER REFERENCES test_question (id)`: the version this one replaced, NULL for an original.
- `treatment TEXT NOT NULL DEFAULT 'graded' CHECK (treatment IN ('graded', 'corrected', 'credited'))`: how this row counts. It is read only once the row is superseded.

A row is **current** when no row supersedes it. The two UNIQUE constraints become partial unique indexes over current rows only: `WHERE id NOT IN (SELECT supersedes …)` is not allowed in an index, so the migration also adds `superseded INTEGER NOT NULL DEFAULT 0 CHECK (superseded IN (0, 1))`, set when a newer version is added, and the indexes are `UNIQUE (test_id, handout_group, position) WHERE superseded = 0` and `UNIQUE (test_id, handout_group, question_id) WHERE superseded = 0`. The weight check becomes `CHECK (weight BETWEEN 1 AND 10 OR (superseded = 1 AND weight = 0))`.

The new row takes the earlier row's `position`, `handout_group`, `answer_lines` and, by default, its `weight`. Its answers are copied from the pool as `snapshot` does (`copyAnswers`), and its images are linked (`linkImages`).

*Alternative considered:* a separate `test_question_version` table. Rejected: every reader of `test_question` (attempt, review, board, results, preview, images) would need a second path. With rows, an attempt simply references the row it holds, and most readers already go through `attempt_question`.

### D2 — New attempts place only current rows

The attempt start selects `… FROM test_question WHERE test_id = ? AND superseded = 0`, and `question_count` is the total weight of those rows. Attempts already started keep their `attempt_question` rows. An attempt still being written therefore keeps writing the earlier version.

When no `attempt_question` references the earlier row, taking over replaces it instead (spec: "Nobody has had the question yet"): the earlier row and its answers are deleted, and the new row is inserted as an original (`supersedes` NULL). The test then holds no versions.

### D3 — Treatment is applied in `questionScores`

For each placed row, `questionScores` reads `superseded` and `treatment`:
- `graded`: as today.
- `credited`: scores 1.
- `corrected`: compares the chosen answers' **positions** with the positions of the correct answers of the current version at the end of the chain. With several corrections, `corrected` always means "by the latest solution". Taking over offers `corrected` only when type and answer count match. If a later correction breaks that match, the server falls back to `graded` for that row and the test page shows the fallback.

`scoreAttempt` sums `scored × weight`, and a weight of 0 adds nothing. Setting the attempt's total again is the same statement `removeWrittenQuestion` already uses: the sum of the weights of its placed rows. `correctShares` (board solution, results per question) counts a row only over the attempts that hold it, instead of over all submitted attempts, so a version is never counted as blank for attempts that never saw it.

### D4 — Weights stay whole numbers; "70:100" is 7:10

Gerald's example "alt-neu 70:100" is expressed with the existing 1..10 weights: earlier version 7, new version 10. No fractional points are needed, `score` and `question_count` stay `INTEGER`, and the student keeps seeing "x/y" in whole numbers. 0 for an earlier version takes it out of both points and total for its attempts, which is what removing it from those attempts would do.

### D5 — "Changed in the pool" is a content comparison

A current row is marked when its pool question (`question_id` not NULL, still a choice question) differs in type, names, texts, answers (count, order, texts) or correct flags. No pool version number is stored on the snapshot. The comparison also works for every test written before this change, and an edit that changes nothing visible does not mark it. Texts are compared after the same sanitization `snapshot` applies, so they are compared as stored.

### D6 — Routes, rights and announcements

New teacher routes, behind the same `seen(req, "test", id)` check as the other test routes (any teacher of the course):
- `POST /api/tests/:id/questions/:testQuestion/correction` with `{ treatment, earlierWeight?, weight? }`: takes over the correction. `:testQuestion` is the current row. Refused when the row is not current, not marked, or when `corrected` is chosen without a match.
- `PUT /api/tests/:id/questions/:testQuestion/version` with `{ treatment?, weight? }` for a superseded row.

Both run in one transaction with the rescoring and are `announced(...)` like `removeWrittenQuestion`, so open live views and students' result pages refresh. The admin route that takes a question out walks the chain: every row with the same place deleted, every attempt's gap closed, as today per row.

### D7 — MCP

`get_test` adds per question `versions: [{ id, treatment, weight, attempts }]` and `changedInPool: boolean`. A new tool `correct_test_question` (changing data, not destructive: every treatment can be changed back) calls the takeover. `set_question_version` sets treatment and weight of an earlier version. Both go through the router's checks like every MCP write tool (`mcp-tools`: same checks as the browser route).

## Risks / Trade-offs

- **The table rebuild touches every test in production** → it follows the proven 024 pattern (foreign keys off, ids kept, reference check before commit). A migration check (`test/exam-migrations*`) asserts that ids, weights and every attempt's score survive.
- **Readers that iterate a test's rows without going through attempts** (test page, preview, handout, board, `correctShares`, `imageRefs`, closed-year usage) → each one is listed in tasks and gets `superseded = 0` or a per-attempt join. A content check over all readers of `test_question` is part of the tasks.
- **Grades of released columns change** → intended. A correction is a grading decision, and the students' result pages refresh through the announcement.
- **`corrected` after a second correction that changes the answer count** → falls back to `graded` and is shown as such. This is visible, never silent.

## Migration Plan

Migration `040-written-test-versions.sql`, `-- foreign_keys: off`: drop the six closed-year triggers, create `new_test_question` with the new columns and the partial indexes, copy the rows with their ids (`superseded = 0`, `treatment = 'graded'`, `supersedes` NULL), drop, rename, recreate the triggers. Existing results do not change, since no row is superseded. Rollback: no version exists until the feature is used, and the old code ignores the new columns as long as no row is superseded.

## Open Questions

None. The decisions were made by Gerald on 2026-12-13 (in the pool, new version, treatment chosen per correction, separate weights, teachers of the course, pool always).
