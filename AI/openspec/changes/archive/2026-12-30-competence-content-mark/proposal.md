## Why

The head of a curriculum's competence columns marks a competence without graded work in yellow, but says nothing when no learning content carries it, which is the graver gap: it is not taught at all. Gerald asked for a red exclamation mark there (2026-12-29).

## What Changes

- A competence that no page with learning content carries gets a red circle with an exclamation mark in the head, instead of the yellow triangle.
- The yellow triangle stays for a competence with content but without graded work.
- The words on hover, on focus and for assistive technology name every gap.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `curriculum`: "The ticks stand beside the bricks" tells the two gaps apart.

## Impact

`exam/client/competences.js`, `exam/client/curriculum.js`, `css/exam.css`, `i18n/*.json`, `docs-exam-module.md`, `test/exam.test.js`. No server, database, API or MCP change.
