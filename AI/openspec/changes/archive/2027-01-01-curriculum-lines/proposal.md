Source: AI/open-proposals.md, entry **Vorlagen: eine Ebene zwischen Schule und Klasse** (its parts on a line's places, competences, owners, copy, the class that follows and cuts loose, the board's selector and the MCP tools; the parts on blocks outside the school's standard and on a change of line with a date stay there)

Use cases: `AI/use-cases/` UC-F3, UC-T1, UC-T3 (the link from a block to a competence), UC-M1, UC-M2, UC-O1; decisions in `AI/use-cases/gaps.md` and Gerald's answers of 2027-01-01 (one change for the link and the lines; ticks on pages stay for tests, within what the block covers; a class says that it plans for itself and can go back; one arrow).

## Why

Every teacher has a line of their own through a subject: an order of the blocks and the competences (Kernkompetenzen) they cover the regulation with. The instance knows one line per subject, the school's, held by the admin, and a class can only store single departures from it. So a teacher with three classes enters the same change three times, a new colleague cannot be handed a line to start from, and what a block covers is nowhere said: it is guessed from the ticks on its pages.

## What Changes

- **A line per subject**: a curriculum holds named lines (German "Vorlage"). A line has owners (one or several teachers), can be copied, and holds three things: where it places blocks when that is not where the school does, its competences, and which competences each block covers.
- **BREAKING: competences belong to a line, not to the school.** The school's standard holds the legal competences and the blocks with their places, and no competences. One line per curriculum is the default line, the proposal everybody starts from; the admin chooses which.
- **A block covers competences directly**, in a line. What a block carries on the board, what a course owes and what is assessed of a block follow from these links, and no longer from ticks on pages.
- **Ticks on pages and online tests stay, for tests**: they say what a test or a column made from a page assesses. They belong to a line, and a page can be ticked only for what one of its blocks covers in that line.
- **A class follows a line**, per subject, by an explicit choice; the line of the teacher the timetable names is only proposed. While it follows, it gets every change of the line.
- **BREAKING: the first change made for a class alone cuts it loose**: the class then holds a copy of the line and follows no more. The board says so ("eigene Planung seit …, kopiert von …") and offers the way back to a line, which drops the class's own changes. This replaces the class's layer of single departures (`class_block`, `class_competence`, a class's own competences, "struck").
- **The board gets a third kind of view**: the school's standard, a line, or a class. One arrow leads from the school's place to the place shown, whoever moved the block.
- **Rights**: every teacher creates and copies lines; owners and admins change a line; the teacher of the subject in a class chooses the class's line and changes the class's copy. The school's standard stays the admin's.
- **MCP**: tools to list, create, copy, change and delete lines, to set a line's places, competences, links and ticks, and to choose a class's line; the existing competence and class tools are fitted to the model. A small tool changes a curriculum's name and full name without sending the whole curriculum.
- **What is stored today is carried over**: each curriculum's competences become its first line, which is its default line; each block covers what is ticked on its pages and online tests today; a class that departs today (live: `5chif` in `WMC`) gets a copy with its departures.

Not in this change: blocks that stand in no standard and a line that takes one block and leaves another; a change of line with a date and the comparison per legal competence; offers against planned pages; warnings for a legal competence without a competence; two regulations side by side.

## Capabilities

### New Capabilities

- `curriculum-lines`: the lines of a curriculum, what a line holds, who owns and changes it, how a class follows one, cuts loose and goes back, and how today's data is carried over.

### Modified Capabilities

- `class-curriculum`: the board shows the school's standard, a line or a class; a class no longer stores single departures; moving, rights, the sheet and the entering of competences follow the line shown; what a block carries is what it covers.
- `competences`: competences belong to a line; ticks on pages belong to a line and are limited to what the block covers; a column assesses the competences of its class's line; the class's layer of competences goes.
- `curriculum`: the curriculum's pages edit the competences of the line shown, by whoever may change it; a page's tick boxes offer what its blocks cover.
- `curriculum-grades`: the curriculum's pages show the competences and ticks of a chosen line; what is told as carried follows the links; what a course owes follows its class's line.
- `mcp-planning-tools`: the competence and class tools work on lines; new tools for lines and for a curriculum's names.
- `gradebook-sheet`: a column's dialog holds the competences of the line its class follows; a tick for a competence that line does not hold stays stored and is not shown.
- `mcp-gradebook-tools`: reading the gradebook answers the competences of the class's line; an id of another line is refused.

## Impact

- **Database**: one migration: `line`, `line_owner`, `line_block`, `line_competence`, `line_block_competence`, `class_line`, `curriculum.default_line_id`; `competence` keeps identity alone; `competence_page` and `competence_setup` get the line; `class_block` and `class_competence` go. Gradebook ticks (`assessment_competence`, `test_competence`, `result_competence`) keep their rows.
- **Server**: `exam/competences.js`, `exam/class-curriculum.js`, `exam/class-board.js`, `exam/course-scope.js`, `exam/curriculum.js`, `exam/gradebook.js`, `exam/undo.js`, `exam/planned-setup.js`, `exam/references.js`, the routes of board and plan; a new module for lines.
- **Client**: the board (`exam/client/class-curriculum.js`), the curriculum's pages (`exam/client/curriculum.js`), the gradebook's competence dialogs; translations in both language files.
- **MCP**: `exam/mcp-tools/planning.js`, `exam/mcp-tools/programmes.js`, the server's instructions; core skills under `skills/` that name the changed tools.
- **Instances**: htl.dev holds competences in `WMC` (27) and `POSE` (15) and one class that departs; the migration reports what it carried over.
- **Docs**: `AI/architecture.md`, `AI/use-cases/` ("Today"/"Missing" and `gaps.md`), `docs-testing.md` where fixtures change.
