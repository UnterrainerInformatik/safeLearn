---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2027-01-02T15:00:00.000Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2027-01-02, after block-page-offers (commit `381ea30`), with `TMPDIR` on disk: 2942 of 2942, nothing failed or cancelled. Unit 2119/2119, exam module 429/429, browser 369/369, without identity provider 25/25; about 25 min. It covered `curriculum-lines`, `subject-blocks`, `line-takeover` and `block-page-offers`. The run before: 2027-01-01 after photo-import-without-admin, 2812 of 2812. The unit report of `test/exam-gradebook.test.js` is cut off in some runs (2026-12-29: 1861 instead of 1892, the file alone 110/110; suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code. A run of 43 min does not fit one Bash call (limit 10 min): start it detached (`setsid nohup sh -c 'npm test > log 2>&1; echo "exit $?" > done'`) and wait for the `done` file.

**Changes since (no full run yet):** `course-not-done` (applied and archived 2027-01-02; unit tests 2137/2137, the board browser file 12/12 and four groups of the exam file 84/84 ran; migration 072 is new). `legal-competence-floor` (applied 2027-01-02; no migration; unit tests 2158/2158, the board browser file 12/12, the new `test/exam-coverage.test.js` 6/6 and the groups of the exam file it touches ran).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
