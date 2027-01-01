---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2027-01-01T15:00:00.000Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2027-01-01, after class-curriculum, with `TMPDIR` on disk: 2808 checks, 2793 passed, 9 failed, 6 cancelled; all of them green afterwards. Unit 1995/1997 (one stale expectation in `test/mcp-tools.test.js`, the curriculum's `family` in the answer of `set_lesson_plan`, and the test after it as a consequence; fixed in 99990e4, the file 100/100), browser 352/363 (11 in "attachment access", "PDF links and embeds" and "exam-module elements without the module": `setPreferences` got "the identity provider refused the write"; green in a rerun of the groups), without identity provider 25/25, exam module 421/423 (two of "online tests: the live view", the second with a 403 for the teacher on `POST /exam/api/courses/2/tests`; the group alone 22/22). Both browser lanes failed on the demo realm, so an outage there is suspected, not shown. The run before: 2026-12-29, 2691 of 2691. The unit report of `test/exam-gradebook.test.js` is cut off in some runs (again on 2026-12-29: 1861 instead of 1892, the file alone 110/110; suspected: `--test-force-exit` in `tools/test-run.mjs`), so compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** photo-import-without-admin (2027-01-01; unit 2000/2000 and the browser group "students' photos" green with both account sets; touches `test/harness.js`: a fourth account `photoTeacher` outside `knownRoles`).

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
