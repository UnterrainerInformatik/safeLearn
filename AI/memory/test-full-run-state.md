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

**Last full run:** 2026-12-20, full `npm test` after handout-named-bricks: unit 1566/1566, exam module in the browser 328/328, shared browser lane 328/328, without identity provider 21/21. 0 failed, 0 cancelled.

**Changes since (no full run yet):**
- homework-from-lesson-plan (applied 2026-12-20, archived 2026-12-20; unit group and the browser blocks "curricula and lesson plans", "online tests: writing" and the column-dialog tests green)
- homework-due-element-and-matching (applied 2026-12-20, archived 2026-12-20; unit group 1586/1586 and the browser group "curricula and lesson plans" 27/27 green)
- submission-window-by-dates (applied 2026-12-21, archived 2026-12-21; unit group 1588/1589 with 1 skipped and the browser block "the submission platform against a fake GitHub" 4/4 green). A full run on 2026-12-21 does not count: the lane "exam module in the browser" could not log in (port 8080 held by Gerald's overmind-gui dev server, 294 cancelled). Besides that: unit 1605/1607 (exam-references "is possible for a test whose sitting has ended", a race when start and end of a sitting fall in the same millisecond), shared browser lane 329/332 (3 forecast tests in "curricula and lesson plans", which fail just the same on 72fa3e2 before this change - probably date-dependent, today 2026-12-21). Rerun of all browser lanes on 2026-12-21 with the test port on 8093: shared lane 328/328, without identity provider 21/21, exam lane 328/332 (the same 3 forecast tests, plus a heartbeat timing flake in "online tests: the live view", 49 s instead of 45-47 s, green 20/20 alone).
- undo-notice-waits-for-redraw (applied 2026-12-21, archived 2026-12-21; unit group 1621/1621 with 1 skipped, the forecast checks 4/4 three times, the browser group "curricula and lesson plans" 27/27 and exam-ui.test.js 13/13 green). Also fixes the check "a planned homework (homework-from-lesson-plan)", which failed on any day whose second open lesson of the course is today.
- planning-ui-foundations (applied 2026-12-21, not archived; unit group 1615/1616 - the one failure the load-dependent timing check in exam-seating.test.js, 26/26 alone -, the browser group "curricula and lesson plans" 32/32 and exam-ui.test.js 13/13 green). Touches css/exam.css broadly (the grid's own table rules, field border tokens in light and dark, 32 px targets), frame.js (notice layer, Ctrl+Z, keepUnsent) and the field border of every module page: worth a full run.

Used for the question before a full run in [[test-runs-targeted-first]].
