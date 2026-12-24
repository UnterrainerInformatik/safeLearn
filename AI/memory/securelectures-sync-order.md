---
name: securelectures-sync-order
description: "Syncing a fix into both repos: push safeLearn first, then merge public/master into secureLectures's local master and push — no need to wait for safeLearn's build"
metadata:
  type: feedback
---

When a change needs to land in both repos — see [[securelectures-downstream-role]], it almost always should, since app code belongs upstream — sync them in this exact order:

1. Commit and push to `safeLearn`'s `master` first.
2. In `secureLectures`, merge the base/upstream remote (`public` → `UnterrainerInformatik/safeLearn`) into `secureLectures`'s local `master`, then push `secureLectures`'s `master`.

**Why:** Gerald's own stated workflow (2026-09-11) for keeping the fork's history correctly connected via a merge commit, rather than reapplying the same diff twice as two unrelated commits. That's exactly what happened earlier the same session: the directory-service token-expiry fix was committed directly to `secureLectures` first (live debugging pressure), then had to be manually re-applied to `safeLearn` as a second, disconnected commit — same change, two histories that don't know about each other.

**How to apply:** Step 2 does not need to wait for `safeLearn`'s own CI run to finish — `secureLectures` is a fork of the source, not a consumer of a built artifact, so the merge can happen the moment the push lands. Only `secureLectures`'s own deploy pipeline (triggered by its own push) actually builds and deploys anything.

**Permission (Gerald, 2026-12-24):** `AI/claude/settings.local.json` of safeLearn (reached as `.claude/`, tracked in git, so it goes to every machine) allows the sync. The rules match a command from its start, so use exactly these forms, each as a call of its own, not chained and without `cd`:
- `git -C /mnt/data/source/HTL/secureLectures fetch --all`
- `git -C /mnt/data/source/HTL/secureLectures merge --ff-only origin/master`, then `git -C /mnt/data/source/HTL/secureLectures merge -m "Merge safeLearn: <change>" public/master`
- `git -C /mnt/data/source/HTL/secureLectures push origin master`

**Why:** On 2026-12-24 one long chain starting with `cd` was stopped by the auto mode although rules for the single commands were already there. The older rule `push*` also matches a force push: never use it for one. A push that touches a path of the deploy filter goes live on htl.dev without a question ([[securelectures-deploy-path-filter]]).
