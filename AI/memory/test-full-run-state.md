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

**Last full run:** 2026-12-24, after exam-reopen-after-submission, put together from two runs: the first `npm test` lost its browser lanes to Chrome crashes (`/tmp` full, see [[flaky-content-checks]]), so the browser files ran again with `TMPDIR` on disk. Unit 1829 of 1830 (the red one a timing check under load, "200 questions ... within five", its file alone 40/40); browser files with login 722 of 747, no failed check, 25 cancelled by one group's setup; without identity provider 25/25. The 25 were the lesson log guide suite, whose setup touched the days off of a closed year; repaired in the test, then green together with the group that closes the year, 32/32. The browser files were not run as a whole again after that repair. The unit report of `test/exam-gradebook.test.js` has been cut off in some runs (suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** grade-mean-categories (applied 2026-12-28; `npm run test:unit` 1852/1852, browser groups gradebook, grades as a mean, dense sheet, paper, year change, offline tests, interface language 69/69).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
