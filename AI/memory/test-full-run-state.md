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

**Last full run:** 2026-12-22, full `npm test` after planning-quiet-editing (applied, not archived): unit 1636/1636, exam module in the browser 338/338, shared browser lane 329/329, without identity provider 21/21. 0 failed, 0 cancelled.

**Changes since (no full run yet):**
- planning-quiet-editing, follow-up 2026-12-22: the note offer "Add a note" stands in the flow instead of over the brick (CSS only plus spec/design wording; exam-css and exam-brick-contrast 6/6, browser group "curricula and lesson plans" 33/33 green)
- offline-test-named-by-handout, applied 2026-12-22 (unit group 1626/1626; browser groups "offline tests and their handouts" 15/15, "a homework named by its handout" 1/1, "copying a test into a course" 7/7, "the gradebook" 34/34 green; form measured in Firefox headless at 360/520/1280 px)

Used for the question before a full run in [[test-runs-targeted-first]].
