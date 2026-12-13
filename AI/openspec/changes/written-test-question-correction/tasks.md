## 1. Schema

- [ ] 1.1 `exam/migrations/040-written-test-versions.sql` (`-- foreign_keys: off`): drop the six closed-year triggers of `test_question`/`test_answer`, rebuild `test_question` with `supersedes`, `superseded`, `treatment`, the weight check allowing 0 only for a superseded row, and the two partial unique indexes over `superseded = 0`; copy rows with their ids; recreate the triggers (design D1, Migration Plan)
- [ ] 1.2 Migration check: ids, weights, answers, `attempt_question` references and every attempt's `score`/`question_count` survive unchanged; a closed year still refuses writes to `test_question`

## 2. Server: versions and grading

- [ ] 2.1 `exam/tests.js`: `changedInPool(db, testQuestionRow)` as a content comparison (type, names, texts, answers in order, correct flags; deleted or free-text pool question → not marked) (D5)
- [ ] 2.2 `takeOverCorrection(db, testId, testQuestionId, { treatment, weight, earlierWeight }, rescore)`: refused unless the row is current and marked, and `corrected` only with the same type and answer count; replaces in place when no attempt holds the row, otherwise inserts the new row in the same place, marks the earlier one superseded with its treatment and weight, copies answers, links images; rescoring of every attempt holding the earlier row, in one transaction (D1, D2)
- [ ] 2.3 `setVersion(db, testId, testQuestionId, { treatment, weight })` for a superseded row: weight 0..10, `corrected` only with a match; the attempts holding it are scored again
- [ ] 2.4 Weight of the current version: `setQuestionSettings` refuses only while an attempt holds *that row* (not "the test has started") for a version added by a correction
- [ ] 2.5 `exam/attempts.js`: the attempt start places only `superseded = 0` rows and totals their weights (D2); `questionScores` applies `credited` and `corrected` (by answer position against the latest version, falling back to `graded` when the match is broken) (D3)
- [ ] 2.6 `correctShares` counts each row over the attempts that hold it (D3)
- [ ] 2.7 `removeWrittenQuestion` removes every version of the question's place (all rows of the chain), closes the gaps and rescores
- [ ] 2.8 Sweep every reader of `test_question` (`grep -n "FROM test_question"` across `exam/`): test page and preview, handout/print, board solution, results per question, image references, usage, live view's grade so far; current rows only where the test is shown, the attempt's own rows where an attempt is shown
- [ ] 2.9 `testQuestions`/`getTest` return per place the current version with `changedInPool`, `attempts`, and `versions` (earlier rows with text, answers, treatment, effective treatment, weight, attempts)
- [ ] 2.10 Unit tests in `test/exam-tests.test.js` for every scenario of `written-test-correction` and the modified `online-test` scenarios: make-up gets the new version, an attempt being written keeps the old one, replace-in-place, each treatment and changing it back, 7:10 totals, weight 0, out of range, mismatch refusal and fallback, removal of a versioned question, shares per version, closed year refused

## 3. Routes

- [ ] 3.1 `exam/routes-tests.js`: `POST /api/tests/:id/questions/:testQuestion/correction` and `PUT /api/tests/:id/questions/:testQuestion/version`, any teacher of the course via `seen`, `announced(...)` so live views and students' results refresh (D6)
- [ ] 3.2 Route tests: a teacher of another course and a student are refused; an admin is not required

## 4. Client

- [ ] 4.1 `exam/client/tests.js`: the "changed in the pool" mark on a written test's question with the take-over action
- [ ] 4.2 Take-over dialog: the three treatments (by the corrected solution disabled with its reason when it does not match), weight of the earlier and of the new version, the number of attempts that hold the earlier version and will be graded again
- [ ] 4.3 Earlier versions beneath the question: text, answers with correct marks, treatment and weight editable in place (saved as they change), number of attempts; the note that attempts with an earlier version are measured against their own total
- [ ] 4.4 Review (`exam-attempt-review`) and the teacher's view of an attempt: correct marks by the treatment in force, with a line for "counts as correct for everybody" / "no longer counts"
- [ ] 4.5 i18n keys `exam.tests.correction.*` in `i18n/de.json` and `i18n/en.json` (BabelEdit format)

## 5. MCP

- [ ] 5.1 `exam/mcp-tools/`: `get_test` returns `versions` and `changedInPool` per question; new tools `correct_test_question` and `set_question_version`, annotated as changing, not destructive (D7)
- [ ] 5.2 MCP tests in `test/mcp-tools.test.js`; `docs-mcp.md` and the `/ai` page list the tools

## 6. Docs and verification

- [ ] 6.1 `docs-exam-module.md` and `AI/architecture.md`: versions of a written test's question, treatment, weights
- [ ] 6.2 Run the targeted tests, then `npm test` once
- [ ] 6.3 Browser check on the demo instance: write a test with two demo students, correct a question in the pool, take it over choosing "by the corrected solution" and weight 7:10, write the make-up with a third student, and check the test page, the review of a first-sitting attempt, the board solution's shares and the gradebook
