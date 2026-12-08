---
name: skills-core-vs-instance
description: "Which skills go in safeLearn's skills/ (UI for the backend) and which stay instance skills in Nextcloud (ABA, grading, Classroom)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 9b420171-a665-4d6b-80f0-9781dee712dd
  modified: 2026-12-08T11:10:06.044Z
---

Core skills in safeLearn's `skills/` are the "UI for the backend": they create or use what safeLearn serves (presentations, exercises, tests, questions, handouts, translation, and also the photo import). Specific skills stay out of safeLearn and live as instance skills in the Nextcloud folder `secureLectures-skills`: `check-da-aba`, `grade-da`, `grade-tests`, `download-classroom`. Gerald confirmed this on 2026-12-08, after I had briefly copied the specific skills into safeLearn.

**Why:** safeLearn is the generic product. ABA, DA grading and Classroom are particular to HTL Leonding and htl.dev.

**How to apply:** For a new skill, first ask whether it serves safeLearn's backend (core) or a school-specific process (instance). Never move instance skills into the repo. See [[securelectures-skills-mount]] and [[securelectures-downstream-role]].
