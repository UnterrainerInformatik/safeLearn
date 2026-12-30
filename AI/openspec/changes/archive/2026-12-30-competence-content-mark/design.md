## Context

`CompetenceTicks` draws one sign under each column's label from the items the page holds.

## Decisions

- **D1. Learning content is every page that is no planned graded work**, whatever its kind. An online test's derived ticks do not count: they come from content that counts itself.
- **D2. One sign, the graver gap wins.** The column is 32 px wide; the words name both gaps.
- **D3. Shape and colour.** `circle-alert` in `--sl-exam-error` against `triangle-alert` in `--sl-exam-warning`.
