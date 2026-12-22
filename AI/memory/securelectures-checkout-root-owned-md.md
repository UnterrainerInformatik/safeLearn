---
name: securelectures-checkout-root-owned-md
description: "Fixed 2026-12-17: md/ in the secureLectures checkout on the /mnt/data machine belonged to root and broke merges; merge there normally again, worktree only if it recurs"
metadata:
  type: project
---

Fixed on 2026-12-17: Gerald changed the owner of `/mnt/data/source/HTL/secureLectures/md` and pulled, so the checkout is current and merges normally again.

**Why:** Until then `md/` belonged to root (my guess: created by a container mount). On 2026-12-16 a merge aborted there with `Permission denied` and left changed files behind while HEAD stayed put.
**How to apply:** Merge in the checkout as usual. If `stat -c %U md` says root again, merge in a temporary worktree instead (`git worktree add --detach <scratch> origin/master`, merge `public/master`, `git push origin HEAD:master`, remove the worktree) and tell Gerald. See [[commit-push-after-apply-archive]], [[securelectures-sync-order]].

**Recurred 2026-12-22:** `md/` (empty, created 06:18) belongs to root again; a merge that brought a new page under `md/navigation-tests/` aborted. secureLectures tracks no `md/` files at all, so a new upstream test page has to be left out of the merge there (`git rm --cached -r md` before committing); without it the root-owned folder does not get in the way.
