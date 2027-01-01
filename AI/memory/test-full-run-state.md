---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2026-12-31T12:00:00.000Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2026-12-29, after competence-content-mark, with `TMPDIR` on disk: 2691 of 2691, nothing cancelled. Unit 1892/1892, browser 358/358, without identity provider 25/25, exam module 416/416. The unit report of `test/exam-gradebook.test.js` is cut off in some runs (again on 2026-12-29: 1861 instead of 1892, the file alone 110/110; suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** evaluation-bar-width (CSS fix without an OpenSpec change, 2026-12-29; unit tests and the group "online tests: writing" green); competence-lane-colours (applied 2026-12-30; unit tests 1879/1879 and both competence browser groups green, layout measured in Firefox). slide-tests and course-done-earlier (both applied 2026-12-30 in one session; unit tests 1941/1941; browser groups "graded work from planning" with the new subgroups "test slides" and "done earlier", "curricula and lesson plans" and both competence groups run; layout of "Still to assess" and of the panel's "Done earlier" measured in Firefox). subject-curriculum (applied 2026-12-30; unit tests run; browser groups "curricula and lesson plans" with the new test of the first page, "graded work from planning", "the lesson log as the reader's guide" and both competence groups run; the new pages looked at in Chromium screenshots at desktop and phone width, not measured in Firefox). class-curriculum (applied 2026-12-31; unit tests 1997/1997; browser: the new file `test/exam-board.test.js` 5/5, `test/exam-ui.test.js` 13/13, groups "the module bar", "finding a teacher by name", "curricula and lesson plans", "graded work from planning" and both competence groups run; the board rendered in headless Firefox from a static copy; archived 2027-01-01, specs synced, task 10.2 "run the whole suite" still open).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
