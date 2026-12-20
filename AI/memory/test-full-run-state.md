---
name: test-full-run-state
description: State of the last full npm test run and the OpenSpec changes applied since then without a full run; update after every apply/archive and every full run
metadata:
  node_type: memory
  type: project
  originSessionId: 8f25b76a-8188-4115-b1a6-e93e22f2c52f
  modified: 2026-12-20T07:34:49.392Z
---

Keep this file current at all times, because after a `/clear` nothing else knows it:
- After every apply/archive that is not followed by a full run: add the change's name to "Changes since".
- After a full run that has finished: rewrite "Last full run" (date, counts, failures) and empty "Changes since". The names may be forgotten once a full run has gone through after them.
- A run that is still going or was stopped does not count: then the list stays.

**Last full run:** 2026-12-20, after held-entries and course-lesson-teachers, put together from two runs with no app change between: unit 1527/1527 (full `npm test` in the morning), then after the harness port fix all three browser lanes via `--group browser`: exam 323/323, shared lane 328/328, without identity provider 21/21. 0 failed, 0 cancelled.

**Changes since (no full run yet):**
- quick-lesson-log (applied 2026-12-20; unit files touched and the browser group "curricula and lesson plans" run green)

Used for the question before a full run in [[test-runs-targeted-first]].
