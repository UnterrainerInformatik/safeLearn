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

**Last full run:** 2026-12-20, full `npm test` after quick-lesson-log: unit 1559/1559, exam module in the browser 325/325, shared browser lane 328/328, without identity provider 21/21. 0 failed, 0 cancelled.

**Changes since (no full run yet):**
- project-runs-in-lesson-log (applied 2026-12-20; unit group 1567/1567 and the browser group "curricula and lesson plans" 23/23 green)
- handout-named-bricks (applied 2026-12-20; unit group 1562/1562 after two expectation fixes, 5 targeted exam browser tests green, highlight measured in Firefox + Chromium headless)

Used for the question before a full run in [[test-runs-targeted-first]].
