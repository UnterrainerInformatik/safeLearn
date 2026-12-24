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

**Changes since (no full run yet):** reader-theme-foundation (affected groups run and green on 2026-12-23), reader-lesson-guide (unit group 1784/1784 and affected browser groups on 2026-12-23), reader-lesson-log-entry (2026-12-24: affected browser groups green - guide suite, reader-settings, navigation-tree, views, anonymous; unit group 1788 of 1791 on a machine under heavy foreign load, 1795 expected: the reds were timing checks, two green when rerun, "200 questions ... within five" also red on the unchanged commit under that load and green later with its whole file 40/40, which also held the 4 missing tests), reader-topic-tabs with the smooth scroll of the Content list (2026-12-24: unit group 1800/1800; browser green - guide suite, calendar, timetable, curricula and lesson plans, anonymous, content checks navigation, navigation-tree, obsidian-syntax, views, search, search-keyboard, reader-settings, legibility), reader-course-colours (2026-12-24: unit group alone 1807/1807; browser green - guide suite, classes and courses, anonymous, content checks navigation, navigation-tree, views, rendering, presentation, search, search-keyboard, session-lifecycle, exam-embedding, admin-pages, reader-settings, legibility; curricula and lesson plans with one red under load beside another suite, "what changed since the last visit" - the check reads the weeks right after the click on the filter without waiting, probably a race - green when rerun alone), reader-course-switch (2026-12-24: unit group green, 1800 reported of 1807 because the report of `test/exam-gradebook.test.js` was cut off again beside three browser lanes, that file alone 90/90; browser green - guide suite 25/25, anonymous, content checks navigation, navigation-tree, views, search, search-keyboard, reader-settings, legibility), exam-one-question-forward (2026-12-24: unit group green, 1799 reported of about 1821 because the report of `test/exam-gradebook.test.js` was cut off again beside two browser lanes, that file alone 90/90; browser green - online tests: writing 28/28, the live view 21/21, a restart, an admin's corrections, correcting a question; offline tests, handout variables, printing, weights and paper, question editor, the module's actions; the interface in the reader's language, two of its checks red since reader-lesson-log-entry because they did not know the menu's "Start with", expectation repaired; `test/exam-ui.test.js` 13/13)

**Decided by Gerald on 2026-12-24:** no full run after reader-course-colours; the next changes are applied first, one full `npm test` at their end.

Used for the question before a full run in [[test-runs-targeted-first]].

Two browser groups side by side by hand need what `tools/test-run.mjs` sets: the exam file with `SAFELEARN_TEST_{STUDENT,TEACHER,ADMIN}_USER=student2/teacher2/admin2`, the content file with `SAFELEARN_TEST_EXAM_PORT=8090`. Without it they change each other's preferences and fail (seen 2026-12-24).
