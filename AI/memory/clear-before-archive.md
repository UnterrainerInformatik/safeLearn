---
name: clear-before-archive
description: "Before /opsx:archive Gerald clears the context; don't start archiving in the apply session, report readiness instead"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 3fdde451-da7f-4348-8cb1-5482af258aae
  modified: 2026-12-18T17:56:12.502Z
---

After an apply, Gerald runs `/clear` before `/opsx:archive`. When he asks "archive?" in the apply session, do not start archiving: confirm that everything is committed and pushed (safeLearn and secureLectures) and that the change is ready, so he can clear and archive in a fresh session.

**Why:** 2026-12-18 I started the archive right after applying curriculum-and-lesson-plan; he stopped it with "wir clearen vor archive, schon vergessen?". The archive gets a fresh context, not the bloated apply context.

**How to apply:** at the end of an apply, finish with commit, push and the secureLectures merge, then say the change is ready to archive after `/clear`. Related: [[commit-push-after-apply-archive]], [[apply-whole-change-at-once]].
