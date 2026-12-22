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

**Last full run:** 2026-12-22, full `npm test` on PR #19 merged with master (`b180a64`; with planning-quiet-editing and offline-test-named-by-handout): unit 1650/1650, exam module in the browser 339/339, shared browser lane 330/330, without identity provider 22/22. 0 failed, 0 cancelled.

**Changes since (no full run yet):**
- time-off-in-lesson-plan, applied 2026-12-22 (unit group 1651/1651; browser group "curricula and lesson plans" 33/33 green; looked at in Chromium, at 390 px and in Firefox headless)
- assessments-from-planning, applied 2026-12-22 (unit group 1701/1704 plus the three failed files green in a targeted rerun; browser groups "curricula and lesson plans", "graded work from planning", start page, online and offline tests, projects, module actions, submission platform 90/90; content modules navigation-tree, admin-pages, permissions, exam-embedding; looked at in Chromium, icons measured in Firefox headless)

Used for the question before a full run in [[test-runs-targeted-first]].
