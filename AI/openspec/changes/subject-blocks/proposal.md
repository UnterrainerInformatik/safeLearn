Source: AI/open-proposals.md, entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** (its part **`subject-blocks`: Blöcke außerhalb des Standards** alone; the parts on `line-takeover` and "Später, ohne Zuschnitt" stay there)

Use cases: `AI/use-cases/` UC-F3, UC-T3, UC-O3 (its first half: `Podman` instead of `Docker`); gaps 1 and 3 and the decisions in `AI/use-cases/gaps.md`; Gerald's answers of 2027-01-01 (a deepening is part of a block and not a block of its own, so it is not in this change; a block left out stays visible; an offered block is taken by placing it; no stored pair of "this instead of that"; every teacher adds an offered block and removes it while nobody uses it; leaving out changes nothing that was held or assessed).

## Why

A block exists only in the school's standard, and adding one is the admin's. A teacher who teaches `Podman` instead of `Docker` can neither add `Podman` nor leave `Docker` out: every line and every class is taught every block of the school, and every page of `Docker` is told as not planned yet. `curriculum-lines` gave each teacher a line with its own places and competences; what a line cannot do yet is choose its blocks.

## What Changes

- **Offered blocks**: a curriculum holds, beside the blocks of the school's standard, blocks that the school does not teach. An offered block is a block like any other (title, the grade and semester it is meant for, items, needs); it stands at the side until a line or a class takes it.
- **Every teacher adds an offered block**, renames it, moves it and removes it; removing is refused while a line or a class takes it. The school's standard stays the admin's, and the admin makes an offered block one of the standard and the other way round.
- **A line takes an offered block** by placing it, and gives it back.
- **A line leaves a block of the school's standard out**, and teaches it again. Nothing of the block is removed: its items, what it covers in the line, the ticks, held lessons and assessments stay.
- **A class does the same for itself**, which cuts it loose from its line as every change of its own does (`curriculum-lines`). A copy of a line carries what the line takes and leaves.
- **What a line does not use is not taught to its classes**: a course is not shown the block, its pages do not count as not planned, no graded work is created from it, and the course owes nothing for it.
- **A competence that no used block covers is told as missing**, on the curriculum's first page and on the board, with the blocks that would cover it. It is a statement, never a refusal. "`Podman` instead of `Docker`" is stored nowhere as a pair: the competences `Docker` covered are missing until `Podman` covers them.
- **A need for a block that is not used is told** on the board.
- **The board** shows the offered blocks of a subject at the side of its row, lets a line or a class take one by dragging it into a semester, and keeps a mark in the place of a block left out.
- **MCP**: tools to add, change and remove an offered block, to move a block into and out of the school's standard, and to take and leave a block for a line and for a class; the reads say what is offered, what is used and what is missing.

Not in this change: deepenings and offers on the level of pages (which pages of a block a course plans, and "not done, on purpose"); a change of line with a date and the comparison per legal competence (`line-takeover`); a block proposing what it covers; the warning for a legal competence without a competence; FV as a role of its own.

## Capabilities

### New Capabilities

- `subject-blocks`: offered blocks of a curriculum, who changes them, how a line and a class take a block and leave one out, what follows for the courses of a class, and what is told as missing.

### Modified Capabilities

- `curriculum`: a block stands in the school's standard or is offered; the frame that is the admin's alone holds the blocks of the school's standard, and every teacher adds and changes offered blocks.
- `curriculum-grades`: the first page shows the offered blocks in a row of their own and lets every teacher add one; "no block covers" becomes "no block the line uses covers" and names the blocks left out.
- `class-curriculum`: the board shows offered blocks at the side of a subject's row and a mark for a block left out, and takes and leaves blocks for a line and for a class.
- `mcp-planning-tools`: tools for offered blocks and for taking and leaving; the reads carry `offered`, `used` and what is missing.

## Impact

- **Database**: migration `069`: `curriculum_block.offered`; a table for what a line leaves out; the triggers of `line_block` that refuse a place equal to the school's hold for blocks of the school's standard alone. No stored data changes: every block of today stands in the school's standard.
- **Server**: `exam/class-curriculum.js` (`placesOf` says per block whether it is offered and used; taking, leaving), `exam/curriculum.js` (offered blocks, rights, into and out of the standard), `exam/lines.js` (copy, cut loose, the way back), `exam/course-scope.js`, `exam/competences.js` (carriers, owed, missing), `exam/class-board.js`, `exam/forecast.js`, `exam/plan.js`, `exam/planned-setup.js`, `exam/undo.js`, the routes of plan and board, `exam/mcp-tools/programmes.js` and the curriculum tools.
- **Client**: `exam/client/class-curriculum.js` (tray, marks, taking and leaving, missing), `exam/client/curriculum.js` (row of offered blocks, the grade's page), translations in both language files.
- **Docs**: `AI/use-cases/` (UC-F3, UC-T3, README, `gaps.md`), `AI/architecture.md`.
- **Instances**: no step at deploy. On htl.dev nothing changes until somebody adds an offered block.
