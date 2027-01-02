Source: AI/open-proposals.md, entry **Prognose der Abdeckung: welche gesetzliche Kompetenz eine Klasse heuer nicht mehr abdeckt** (that entry alone; the entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** with its "Später, ohne Zuschnitt" stays there)

Use cases: `AI/use-cases/` UC-M5 ("A class will not cover a GK": the forecast, and the second half of the AV's list), UC-T5 (what still has to be done in a class), UC-M3 (a slower class). In `gaps.md` the decision "The AV is told ... when a class will not have covered a GK by the end, as a warning during the year". Gerald's decisions of 2027-01-02 for this change: a legal competence (GK) is covered once one of its competences (KK) is assessed; taught and assessed are told apart, the first as a warning, the second as a mild note; the forecast reaches to the end of the current school year, and what is open from earlier years stands apart, only from years the instance holds; a course without a lesson plan (Stoffplanung) says so and nothing is estimated; it stands on the page Coverage, in the subject's sheet on the class's board, in the lesson log and in a read-only MCP tool.

## Why

Whether a class will leave a legal competence uncovered is known too late today: the board says "open" only once a semester is over, and the page Coverage checks the plan, not the class. The lesson log already counts the lessons of the lesson plan that no longer fit into the semester, but not which legal competence that costs. That link is missing, and with it a warning while something can still be done.

## What Changes

- **A forecast per class and subject**, for the current school year, derived when shown. Each legal competence the class is taught this year is in one state: **covered** (one of its competences is assessed), **still to assess** (taught or planned, nothing assessed yet), **not taught any more** (nothing assessed, nothing held, and no coming lesson holds it), or **open without a forecast** (the course chose no lesson plan).
- **The warning says why**, per block: its lessons find no room, they are over without being marked as held, its pages are not done on purpose, or they are planned nowhere.
- **Open from earlier years** is told apart, from school years the instance holds.
- **The page Coverage** gets a section "Classes this school year" (*Klassen in diesem Schuljahr*) above the subjects' lines, for the AV.
- **The teacher** reads the same in the subject's sheet on the class's board and as a notice in the lesson log's row of head.
- **MCP**: a read-only tool `check_coverage_forecast`.
- **It only informs**: nothing is refused, stored or sent.

Interfaces, by the rule "UI unless the teacher does it with an LLM anyway": the AV and the teacher look at it without an assistant, so it is on pages; an assistant that replans a lesson log needs the same answer, so it is a tool too. Nothing runs on its own.

Not in this change: an estimate for courses without a lesson plan; the years after this one (the plan's side is `legal-competence-floor`); whether another subject covers a legal competence; a forecast per student; two regulations side by side; FV as a role of its own. None of them is needed for the forecast to stand.

## Capabilities

### New Capabilities

- `coverage-forecast`: which legal competences a class covers by the end of the current school year: the states and their reasons, what is open from earlier years, and where teachers read it.

### Modified Capabilities

- `legal-competence-floor`: the page Coverage holds the section of the classes beside what is below the floor, and its opening sentence tells the two apart.
- `mcp-planning-tools`: the read-only tool `check_coverage_forecast`.
- `exam-navigation`: the words *Forecast* / *Prognose*, kept out of the planning records' texts, name the coverage forecast and nothing else.

## Impact

- **Database**: none. No migration, and reading the forecast writes nothing.
- **Server**: a new module `exam/coverage-forecast.js` over `exam/plan.js` (a read of what the coming lessons hold), `exam/forecast.js` (`layForecast` names the lessons without room), `exam/class-board.js` (held), `exam/takeover.js` (assessed per legal competence over a class's lines), `exam/competences.js` and `exam/floor.js`; `exam/routes-board.js`, `exam/routes-plan.js`; `exam/mcp-tools/programmes.js`.
- **Client**: `exam/client/floor.js` (the section), `exam/client/class-curriculum.js` (the sheet), `exam/client/plan.js` (the notice); styles; both language files.
- **Docs**: `AI/use-cases/`, `AI/architecture.md`, `docs-exam-module.md`, `docs-mcp.md`, the `/ai` page.
- **Instances**: no step at deploy. On htl.dev only `WMC` and `POSE` hold lines, so only their courses are told; the courses without a lesson plan say so.
