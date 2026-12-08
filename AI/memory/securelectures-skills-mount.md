---
name: securelectures-skills-mount
description: "secureLectures instance skills come straight from Gerald's Nextcloud folder on babylon5 via SKILLS_HOST_DIR (permanent live sync)"
metadata:
  node_type: memory
  type: project
  originSessionId: 9b420171-a665-4d6b-80f0-9781dee712dd
  modified: 2026-12-08T11:06:21.252Z
---

The secureLectures instance skills (`check-da-aba`, `download-classroom`, `grade-da`, `grade-tests`) are mounted read-only from the Nextcloud data folder `/mnt/APPS/nextcloud/data/psilo/files/secureLectures-skills` on babylon5. Since 2026-12-08 the repo variable `SKILLS_HOST_DIR` in guFalcon/secureLectures points there. Before that it pointed at the empty `/app/data/secure-lectures/skills`, and htl.dev served only the core skills. The corpus is different: it is a Nextcloud external storage (`/secureLectures`, group HTL) on `/app/data/secure-lectures/md`.

**Why:** Gerald wanted a permanent sync, not a copy. An edit in the Nextcloud folder shows up at the next `list_skills`, with no restart.

**How to apply:** If instance skills are missing on htl.dev, first check `gh variable list` (SKILLS_HOST_DIR) and the folder on babylon5. A change to the variable takes effect only after a deploy (`gh workflow run docs-local.yml`). See [[securelectures-deploy-path-filter]].
