Source: AI/open-proposals.md, entry **Untergrenze: mindestens eine Kernkompetenz pro gesetzlicher Kompetenz, Liste für den AV** (that entry alone; the entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** with its "Später, ohne Zuschnitt" stays there)

Use cases: `AI/use-cases/` UC-F1 ("no GK without KK" after a new regulation), UC-F3 (the FV's plan is a line), UC-M5 (its second "Missing": the AV's list of a GK without a KK in a line); in `AI/use-cases/gaps.md` the decisions "The floor: at least one KK per GK in a line" and "The AV is told when a GK has no KK in a line". Gerald's decisions of 2027-01-02 for this change: a page of its own per study programme, reachable from the programme's board and the bar's Planning list, with a read-only MCP tool; every teacher reads it; it runs over all lines and the classes' own plannings, lines no class follows apart at the end; two findings, named apart; nothing is refused, and a counter stands in the band of the curriculum's first page and in the subject's sheet on the board. The AV is an admin (2027-01-01).

## Why

A line needs at least one competence (KK) per legal competence (GK): that is the floor decided on 2027-01-01, and nobody is told when a line falls below it. The finding exists, but only one line at a time: the curriculum's first page tells, per grade and for the line chosen in its band, a legal competence that has no competence. Whoever answers for the regulation in the school (the AV, an admin) has to open every subject with every line to learn whether a legal competence stands empty anywhere, and the classes that are planned for themselves are not reached that way at all.

## What Changes

- **The floor has two findings, named apart**, for a line and for a class's own planning: a legal competence **without a competence**, and a legal competence that has competences of which **no block the line uses covers one** (the same gap one layer down: GK ← KK ← block). Both are derived when shown; nothing is stored.
- **A page "Coverage" (German *Abdeckung*) per study programme** lists the findings over all subjects of the programme: per subject the lines a class follows, the classes planned for themselves, and apart at the end the lines no class follows. A subject without a line and a subject without legal competences are named as such. Every entry leads to where it is mended.
- **Every teacher reads the page**; students are refused. It changes nothing.
- **A counter for the teacher**: the band of the curriculum's first page and the subject's sheet on the board of a line and of a class say how many legal competences are below the floor, and lead to the page. The statement per grade on the first page stays as it is.
- **Nothing is refused**: a line below the floor is still created, copied, followed and made the default line.
- **MCP**: a read-only tool `check_competence_floor` returns the same findings for a programme or one curriculum.

Interfaces, by the rule "UI unless the teacher does it with an LLM anyway": the AV looks at the list without an assistant, so it is a page; an assistant that enters a regulation or builds a line (UC-F1) needs to know when it is done, so it is also a tool. Nothing runs on its own, and nobody is sent a message.

Not in this change: the forecast of coverage and with it "a class will not cover a GK" (UC-M5); whether another subject covers a legal competence; two regulations side by side; FV as a role of its own (the page is every teacher's, so it needs none); the guided redistribution of competences after a new regulation (gap 8); any refusal. Offers among the pages of a block (`block-page-offers`) and the mark "not done, on purpose" (`course-not-done`) do not touch the floor: it hangs on the links of a line, not on pages.

## Capabilities

### New Capabilities

- `legal-competence-floor`: the floor "at least one competence per legal competence" for a line and a class's own planning: its two findings, the page per study programme that lists them, who reads it, and the counter on the curriculum's first page and on the board.

### Modified Capabilities

- `exam-navigation`: the bar's Planning list holds an entry Coverage that opens the page of the chosen class's programme, else of the first programme.
- `mcp-planning-tools`: the read-only tool `check_competence_floor`.

## Impact

- **Database**: none. No migration, no stored data changes.
- **Server**: a new module `exam/floor.js` (the findings of one line, of a curriculum, of a programme) over `exam/competences.js` (`competencesOf`, `carriersOf`, `missingOf`), `exam/lines.js` (lines, followers, the copies of classes) and `exam/programmes.js`; `exam/curriculum.js` (`subjectOf` answers the counts); `exam/class-board.js` (a subject of a line or a class answers the counts); `exam/routes-board.js` (the page and its data); `exam/bar.js` (the entry); `exam/mcp-tools/programmes.js` or `lines.js` (the tool).
- **Client**: a new `exam/client/floor.js` for the page; `exam/client/curriculum.js` (the counter in the band), `exam/client/class-curriculum.js` (the counter in the subject's sheet, the link from the board); styles; translations in both language files.
- **Docs**: `AI/use-cases/` (UC-F1, UC-F3, UC-M5, `gaps.md`), `AI/architecture.md`, `docs-mcp.md`, `docs-exam-module.md`, the `/ai` page.
- **Instances**: no step at deploy. On htl.dev the page and the counters appear at once and tell what the lines hold today; nothing else changes.
