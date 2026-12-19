---
name: test-runs-targeted-first
description: Always ask Gerald before running the full npm test; between small changes test only what the change touches
metadata:
  node_type: memory
  type: feedback
  originSessionId: 39dbc8f6-0271-4790-9d8b-458f39bb03d8
  modified: 2026-12-18T11:00:00.000Z
---

**Ask before every full run** (`npm test`, and `npm run test:browser`, which is most of it), also at the end of an apply. Say what it would cover: how many changes came in since the last full run, see the line below. Gerald answers yes, or "not yet". On "not yet", finish without it: commit, push and merge as usual ([[commit-push-after-apply-archive]]) and say plainly in the report that the full suite has not run.

Without asking: `npm run test:unit` (about 90 s) and the browser groups a change touches (`node --test --test-name-pattern="<group>" test/exam.test.js`, under a minute each). After a red check, rerun only the affected ones. `npm run test:changed` picks whole files, so for most changes under `exam/` it is the whole exam suite: ask for that too.

**Why:** Gerald on 2026-12-18: changes are often very small, several come in a row, and one full run after about four of them is enough. There is no other trigger than asking. Already on 2026-11-11 a suite that ran twice was too much. Picking groups of `exam.test.js` by coverage was measured and dropped, see the comment under "Tests" in `AI/open-proposals.md`.

**How to apply:** This goes before "run `npm test` once" in a change's tasks.md: ask at that task. A fresh apply may suggest the run more strongly when it touches the harness, login, `app.js`, migrations or shared client files. Before treating a failure as real, check [[flaky-content-checks]].

**Last full run:** 2026-12-19, after the archive of picker-kind-tags (no code change since planning-bricks): 2,196 checks, 2,185 pass, 0 failed, 11 cancelled - one describe of `anonymous.test.js` could not start its server (`EADDRINUSE` on 8091, see [[flaky-content-checks]]); the file alone right after 21/21. Unit 144 s, exam lane 890 s, other browser files 568 s, anonymous 121 s. Update this line after each full run.
