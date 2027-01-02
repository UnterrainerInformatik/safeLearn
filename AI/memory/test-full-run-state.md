---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2027-01-02T12:00:00.000Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2027-01-01 (second run that day), after photo-import-without-admin, with `TMPDIR` on disk: 2812 of 2812, nothing failed or cancelled. Unit 2000/2000, exam module 424/424, browser 363/363, without identity provider 25/25; about 43 min. The run before: 2027-01-01 after class-curriculum, 2793 of 2808 (the failures pointed at an outage of the demo realm and were green in reruns). The unit report of `test/exam-gradebook.test.js` is cut off in some runs (2026-12-29: 1861 instead of 1892, the file alone 110/110; suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** `curriculum-lines` (applied 2027-01-01: unit 2038 green, the browser groups of the board, curricula, competences, legal competences, subject-curriculum, assessments-from-planning and the new lines group green; no full run). `subject-blocks` (applied 2027-01-01: the unit group, the board file with its new offers check, and the browser groups curriculum-and-lesson-plan, assessments-from-planning, curriculum-competences, legal-competences and curriculum-lines; no full run). `line-takeover` (applied and archived 2027-01-01: the unit group 2089/2089, `test/exam-board.test.js` 10/10 with its two new checks - the takeover and assessed earlier in the gradebook -, and the browser groups curriculum-competences, legal-competences and done-earlier of `test/exam.test.js`; the drag check "the mark is no part of what a brick is dragged by" failed once and was green in the rerun; no full run). `block-page-offers` (applied 2027-01-02: the unit group 2119/2119, `test/exam-board.test.js` 11/11 with its new check of page offers, and the browser groups curriculum-and-lesson-plan (43), curriculum-lines, curriculum-competences, assessments-from-planning and legal-competences of `test/exam.test.js`; two checks needed their geometry fitted - a brick's tools hold one more button and a block's foot one more row -, and "the description stands at a competence's card" failed once with a 403 on the subject's read and was green in the rerun; no full run).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
