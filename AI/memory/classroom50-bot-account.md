---
name: classroom50-bot-account
description: GitHub user boterainer is the Classroom 50 bot (org owner); its classic PAT is CLASSROOM50_TOKEN in the repo secrets, live since 2026-12-13
metadata:
  type: reference
---

The submission platform (`submission-platform`) writes to Classroom 50 as the GitHub user **boterainer**, owner of the org 2627-WMC. Its classic PAT (scopes `repo`, `read:org`, no expiry as of 2026-12-13) is the Actions secret `CLASSROOM50_TOKEN`, with the variable `SUBMISSION_PLATFORM=classroom50`. Both are set in the safeLearn repo and in guFalcon/secureLectures. Gerald keeps the password; it never goes into any config.

**How to apply:** for every new school-year org (e.g. 2728-WMC), boterainer has to become its owner, or binding a course to it fails. Changing the secret needs a redeploy (`gh workflow run docs-local.yml`). To check the token read-only, call `GET /user` and `/orgs/<org>/memberships/boterainer` from inside the container on babylon5, without printing the token. The demo instance safeLearn has `EXAM_MODULE` off, so the platform has no effect there. Related: [[securelectures-url-htl-dev]].

**Also a test student's account (2026-12-13):** Gerald has few GitHub accounts, so boterainer is also linked as the GitHub account of the test student `student` (stu dent) in the classroom `test`. This is intended. Never exclude the token's own account from the roster sync or the group teams. I did that once in commit 46d10d7 and took it back in 202b334, after it had emptied the test group team.
