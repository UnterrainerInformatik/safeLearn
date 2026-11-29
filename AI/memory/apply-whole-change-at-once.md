---
name: apply-whole-change-at-once
description: "During /opsx:apply, don't stop after each task group to ask about /clear and continuing — run the whole small-to-medium change in one go"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 536a6232-e763-49df-b926-505ae93bf5ad
  modified: 2026-11-29T07:39:24.170Z
---

During `/opsx:apply`, do not pause after every sub-phase (task group) to ask Gerald whether to `/clear` and go on. For small to medium changes, one clear + one apply for the whole change is fully enough: work through all tasks in one run.

**Why:** Gerald said so on 2026-11-29 ("Du brauchst mich bei den applies übrigens nicht in jeder Sub-Phase nach clear und apply fragen"). He wants to get through with as few applies as possible, and asking again per phase just costs him round trips.

**How to apply:** Run the whole task list of a change through in one go, then run the tests (see [[test-runs-targeted-first]]), commit and push ([[commit-push-after-apply-archive]]). Pause only for a real blocker or a decision that is his to make. Only for a really large change is it worth suggesting a split, once, up front, not in the middle of it.
