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

**Last full run:** 2026-12-22, full `npm test` after time-off-in-lesson-plan and assessments-from-planning: unit 1704/1704, exam module in the browser 346/346, shared browser lane 330/330, without identity provider 22/22. 0 failed, 0 cancelled.

**Changes since (no full run yet):** brick-sets-date (applied and archived 2026-12-22; unit tests and the browser group "curricula and lesson plans" green); planning-anchors-checked (applied 2026-12-22; unit tests and the browser groups "curricula and lesson plans" and "graded work from planning" green; touches the shared menu in `exam/client/frame.js`)

Used for the question before a full run in [[test-runs-targeted-first]].
