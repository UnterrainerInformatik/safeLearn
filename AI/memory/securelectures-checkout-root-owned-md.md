---
name: securelectures-checkout-root-owned-md
description: "On the /mnt/data machine the secureLectures checkout has a root-owned empty md/, so a merge that adds md/ files aborts half-way; merge in a temporary worktree instead"
metadata:
  type: project
---

In `/mnt/data/source/HTL/secureLectures` the folder `md/` belongs to root (empty, dated 2026-11-23; my guess: created by a container mount). On 2026-12-16 `git merge origin/master` aborted there with `unable to create file md/test-exam-homework-handout.md: Permission denied` and left 82 modified and 14 new files behind while HEAD stayed put.

**Why:** The checkout was 62 commits behind and the fast-forward had to write into `md/`.
**How to apply:** Do the sync without that working tree: `git worktree add --detach <scratch> origin/master`, merge `public/master` there, `git push origin HEAD:master`, remove the worktree. The local checkout stays behind until Gerald fixes the owner of `md/`. See [[commit-push-after-apply-archive]], [[securelectures-sync-order]].
