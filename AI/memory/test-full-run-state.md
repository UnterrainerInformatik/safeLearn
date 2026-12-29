---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2026-12-20T18:35:47.307Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2026-12-28, after grade-mean-categories, with `TMPDIR` on disk: 2629 of 2630, nothing cancelled. Unit 1852/1852, browser 358/358, without identity provider 25/25, exam module 394/395. The red one was the test's own assumption (DBI's colour family depends on the subjects earlier groups create; the new subject "GM" shifted it to WMC's orange); its setup now fixes the family, and `test/exam.test.js` run as a whole again was 395/395. The unit report of `test/exam-gradebook.test.js` has been cut off in some runs (suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** curriculum-competences (applied 2026-12-29; unit and the curriculum and gradebook browser groups green); legal-competences (applied 2026-12-29; unit 1892/1892 after registering the new routes, both competence browser groups 18/18); gradebook-note-hint (applied 2026-12-29; unit 1892/1892, browser groups gradebook, dense sheet, means, writing, competences, year change green); competence-content-mark (applied 2026-12-29; unit green, exam-gradebook report cut off again but 110/110 alone, both competence browser groups 18/18).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
