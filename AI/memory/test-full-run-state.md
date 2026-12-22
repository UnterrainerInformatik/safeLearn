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

**Last full run:** 2026-12-22, full `npm test` after brick-sets-date and planning-anchors-checked: exam module in the browser 347/347, shared browser lane 329/330, without identity provider 22/22, unit 1707/1707. The one red check (legibility, `font-family: inherit` in `css/exam.css`) was fixed right after, legibility alone 16/16 afterwards. Node reported 17 unit checks at the end of `exam-gradebook.test.js` not at all in that run (1724 in the unit run before it); that file alone is green.

**Changes since (no full run yet):** work-name-opens-dialog, planning-page-insights

Used for the question before a full run in [[test-runs-targeted-first]].
