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

**Last full run:** 2026-12-19, after the archive of picker-kind-tags: 2,196 checks, 2,185 pass, 0 failed, 11 cancelled (EADDRINUSE in `anonymous.test.js`, that file alone 21/21 afterwards).

**Changes since (no full run yet):**
- course-lesson-teachers
- held-entries

**Running now:** a full `npm test` started 2026-12-20 at Gerald's request.

Used for the question before a full run in [[test-runs-targeted-first]].
