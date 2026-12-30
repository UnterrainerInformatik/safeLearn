## Why

On a curriculum's page the competence columns are separated by a hairline between two legal competences only, so over a long page it is hard to see which column a tick box belongs to. Gerald asked for lightly coloured columns, one colour group per legal competence (2026-12-30).

## What Changes

- Each legal competence gets a hue; the columns of its competences stand on a light ground of that hue from the head down through every block.
- Two neighbouring groups never share a hue. The group without a legal competence, and a curriculum without legal competences, stay on the plain page.
- The hairline between groups and the labels stay: colour is never the only sign.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `curriculum`: a new requirement for the ground of the competence columns.

## Impact

`exam/client/competences.js`, `css/exam.css`, `DESIGN.md`, `docs-exam-module.md`, `test/exam.test.js`. No server, database, API or MCP change. The UI work is done with the `impeccable` skill.
