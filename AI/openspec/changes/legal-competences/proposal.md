## Why

`curriculum-competences` gave a curriculum one flat list of competences, and on htl.dev that list now holds the federal Lehrplan's sentences. Those sentences are too coarse to assess against: "Verteilte Systeme entwickeln und testen" covers backend, persistence, deployment and testing, and a tick on it says little. A teacher needs their own, finer competences to tick and to be warned about, while the Lehrplan's sentence stays on record, word for word, as what each of them answers to.

## What Changes

- A curriculum gains a second level above its competences: **legal competences**. A legal competence holds the regulation's sentence verbatim, its Lehrstoff, its source and a semester. It is a reference only: nothing is ticked on it.
- The existing **competence** stays what is ticked on pages, online tests, gradebook columns and results. It now names the legal competence it belongs to, or none (school-autonomous subjects have no legal text). Its table, its ids and every existing tick stay as they are.
- Competences are **ordered and labelled by legal competence**: `1.1`, `1.2`, `2.1`, those without a legal competence last. The label is computed in one place on the server; the pages, the gradebook and MCP show that one.
- Removing a legal competence **never removes** a competence or a tick: its competences stay, without a legal competence. Undo links them again.
- The gradebook keeps warning **per competence**. New is a derived **coverage per legal competence** (all, some or none of its competences assessed), computed and not stored, without a grade and without a percentage. Missing assessments are listed under their legal competence.
- The curriculum's page shows the competences section in **two levels**, with adding, reordering and moving between groups by dragging and by keyboard; the tick columns, the column dialog, the exam popover and the student's record group by legal competence. A legal competence without any competence is told as a gap.
- **MCP**: `get_curriculum` answers `legalCompetences` and each competence's `legalId` and `label`; a new `set_legal_competences` writes them as a whole; `set_competences` takes `legalId`; `list_curricula` counts them; `get_gradebook` answers the coverage.
- **Existing data**: the migration gives every existing competence a legal competence of the same name, description and semester and links the two. On htl.dev the 13 competences of POSE 3, WMC 4 and WMC 5 thereby become 13 legal competences with one competence each, which Gerald then splits.

Not part of this change: a grade or a percentage per competence or per legal competence, anything a student sees of either level, proposing competences inside the core (an assistant proposes them over MCP and the teacher confirms), and shipping the Lehrplan's text with SafeLearn.

## Capabilities

### New Capabilities

None. The legal level is part of `competences`.

### Modified Capabilities

- `competences`: a curriculum holds legal competences; a competence belongs to one or to none and is ordered and labelled by it; the coverage of a legal competence is derived.
- `curriculum`: the competences section has two levels; the tick columns are grouped by legal competence and headed by the labels.
- `gradebook-sheet`: the column dialog, the exam popover, the mark at a student's name and the student's record list competences under their legal competence; the record and the course's line tell the coverage.
- `mcp-planning-tools`: reading answers the legal competences, `legalId` and `label`; a tool writes the legal competences; the competences' tool takes `legalId`.
- `mcp-gradebook-tools`: reading the gradebook answers the legal competences and their coverage.

## Impact

- **Depends on** `curriculum-competences`, which is applied and deployed but not archived. Its delta specs are what this change modifies, so it has to be archived first.
- **Database**: migration `063-legal-competences`: table `legal_competence`, column `competence.legal_id`, a trigger that keeps both in one curriculum, and the backfill of existing competences.
- **Server**: `exam/competences.js` (legal competences, order, label, coverage), `exam/curriculum.js`, `exam/undo.js`, `exam/routes-plan.js`, `exam/gradebook.js` and `exam/routes-gradebook.js` (coverage in the payloads).
- **Client**: `exam/client/curriculum.js`, `exam/client/competences.js`, `exam/client/gradebook.js`, `exam/client/brick-keys.js`, `css/exam.css`, `i18n/en.json`, `i18n/de.json`. The UI is designed and built with /impeccable inside `DESIGN.md`.
- **MCP**: `exam/mcp-tools/planning.js`, `exam/mcp-tools/gradebook.js`, `exam/mcp-tools/shared.js`, the server's instructions, `docs-mcp.md`.
- **Docs and skills**: `docs-exam-module.md`, `AI/architecture.md`, the five core skills that mention competences, and the Lehrplan skill in the instance's Nextcloud skills folder.
- **Tests**: a migration test, unit tests of the rules, MCP tests, browser checks in Chromium and measurements in Firefox.
- **Instance (after the deploy, which waits for Gerald's word)**: Gerald splits the competences and completes Lehrstoff, source and semesters himself.
