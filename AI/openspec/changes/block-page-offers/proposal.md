Source: AI/open-proposals.md, entry **Angebote gegen geplante Seiten** (that entry alone; the entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** with its "Später, ohne Zuschnitt" stays there)

Use cases: `AI/use-cases/` UC-T4 ("A block holds offers, but every page in it counts as planned matter"), UC-T5, UC-T3; the decision "Material in a shared block" and the open question "Offers and what is owed" in `AI/use-cases/gaps.md`. Gerald's answers of 2027-01-02: the line chooses, as it does for blocks; a page that is not used stays visible in the panel, is named as an offer and can still be dragged into a lesson; it counts neither as not planned nor in what a block is held by; it creates no graded work and asks for no test; every teacher adds pages as before.

## Why

A teacher adds slides of their own to a shared block as an offer for everybody (another style, a Lernstrecke), and colleagues need not pull them into their planning. Today nothing tells such an offer from what the school expects: every page and online test of a block counts for every course that is taught the block, so one colleague's added page makes every course say "1 noch nicht eingeplant" and turns a block a class held wholly into "7/8 offen". `subject-blocks` let a line choose its blocks; what a line cannot do yet is choose among the pages of a block.

What a course owes in competences is not part of the question any more: since `curriculum-lines` a course owes what the blocks of its line cover, and a tick on a page adds nothing.

## What Changes

- **A page or an online test stands in its block as part of the standard or as an offer.** Whoever adds it says which; every teacher adds, as today. Everything a block holds when this arrives is part of the standard, so nothing changes until somebody adds an offer.
- **A line takes an offer and leaves a page of the standard out**, per block, and takes each back. Nothing is removed by it: the item, its note, its ticks, lessons held and assessments stay.
- **A class does the same for itself**, which cuts it loose from its line as every change of its own does. A copy of a line carries what the line takes and leaves.
- **What a line uses counts, and nothing else**: for a course, a page its class's line does not use is not told as not planned yet, is no part of what a block is held by on the board and in the comparison of a takeover, creates no graded work and asks for no test.
- **It stays in sight**: the lesson log's panel shows such a page in its block, named in words as an offer not taken or as left out, and it can still be placed into a lesson.
- **The page of a grade** shows, with a line chosen, which pages that line uses, and takes and leaves there; it adds a page as an offer.
- **MCP**: the reads say per item `offered` and `used`; tools add a page as an offer, change what it is, and take and leave for a line and for a class.

Not in this change: a course's mark "not done, on purpose" beside "Done earlier" (one class leaves a deepening out without being cut loose, UC-M3); whether a page is known as optional when it is planned; the warning for a legal competence without a competence and the AV's list; the forecast of coverage (UC-M5); two regulations side by side; FV as a role of its own; a lesson plan that follows a line (gap 10). None of them is needed for this part: a class that wants one page less than its line is planned for itself, as it is for a block.

## Capabilities

### New Capabilities

- `block-page-offers`: pages and online tests of a block as part of the standard or as offers, who changes that, how a line and a class take and leave them, what follows for the courses of a class, and how it is shown.

### Modified Capabilities

- `class-curriculum`: the held filling of a brick counts the pages and online tests the class's line uses.
- `line-takeover`: a block is open in the comparison by the pages and online tests the compared line uses.
- `mcp-planning-tools`: the reads carry `offered` and `used` per item; tools for offers and for taking and leaving pages.

## Impact

- **Database**: migration `071`: `curriculum_item.offered` (0 = part of the standard) and a table for what a line takes and leaves among the items of a block. It writes no row; no stored data changes.
- **Server**: `exam/curriculum.js` (items with `offered`, the whole write), `exam/class-curriculum.js` or a module beside it (use per item, taking and leaving), `exam/lines.js` (copy, cut loose, the way back), `exam/course-scope.js`, `exam/plan.js`, `exam/planned-setup.js`, `exam/forecast.js`, `exam/competences.js` (presentations still to assess, covered earlier), `exam/class-board.js` (held filling, comparison), `exam/references.js` (a corrected path), `exam/undo.js`, the routes of plan and board, `exam/mcp-tools/planning.js` and `programmes.js`.
- **Client**: `exam/client/curriculum.js` (the page of a grade), `exam/client/plan.js` (the panel), `exam/client/class-curriculum.js` (the numbers of a brick follow the server), translations in both language files.
- **Docs**: `AI/use-cases/` (UC-T4, UC-T5, `gaps.md`), `AI/architecture.md`, `docs-mcp.md`, `docs-exam-module.md`.
- **Instances**: no step at deploy. On htl.dev nothing changes until somebody adds an offer or leaves a page out.
