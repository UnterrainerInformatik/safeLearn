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

**Last full run:** 2026-12-23, full `npm test` after question-pool-one-sheet: exit 0, no failure - exam module in the browser 359/359, shared browser lane 330/330, without identity provider 22/22, unit 1705/1705. The unit lane reported 43 tests too few (1748 expected): only 47 of the 90 of `test/exam-gradebook.test.js` appeared, without any message. Run alone three times the file gave 90/90, and the unit run before it on the same code 1748/1748. Cause not proven; suspected is `--test-force-exit` in `tools/test-run.mjs` cutting a file's report off under load. So compare the counts with the last run, not only the exit code.

**Changes since (no full run yet):** reader-theme-foundation (affected groups run and green on 2026-12-23), reader-lesson-guide (unit group 1784/1784 and affected browser groups on 2026-12-23), reader-lesson-log-entry (2026-12-24: affected browser groups green - guide suite, reader-settings, navigation-tree, views, anonymous; unit group 1788 of 1791 on a machine under heavy foreign load, 1795 expected: the reds were timing checks, two green when rerun, "200 questions ... within five" also red on the unchanged commit under that load and green later with its whole file 40/40, which also held the 4 missing tests)

Used for the question before a full run in [[test-runs-targeted-first]].
