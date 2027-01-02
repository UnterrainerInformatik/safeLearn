Source: AI/open-proposals.md, the part **Zwei Verordnungen nebeneinander** of the entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** (that part alone: "FV als eigene Rolle" stays in the entry, and the entry stays for it)

Use cases: `AI/use-cases/` UC-F1 (a new regulation arrives); `AI/use-cases/gaps.md` gap 7, part of gap 8, and the open question "Versions of the regulation", whose proposal this change replaces. Gerald's decisions of 2027-01-02: each line (Vorlage) belongs to one regulation; the table of lessons is versioned too, in this change; the table (per programme) and the legal competences (per subject) each have a starting year of their own, and one step creates both for a large package; only an admin starts a regulation, with a starting year, as a copy of the legal competences there are; an amendment that holds for everybody at once is edited in place as today; everything there is becomes the first regulation, and nothing changes for today's classes.

## Why

A new regulation enters ascending by year: for up to four years two curricula are taught in one school, by the year a class started in. Today a subject holds one set of legal competences and a programme one table of lessons, so entering the new one changes it for every class at once, also for those that finish under the old one.

## What Changes

- **A subject holds regulations**, each with the starting year it holds from and its own legal competences. A class reads the one of the year it started in; nobody enters anything for a class.
- **A line belongs to one regulation**, and each regulation has its own default line. Copying a line into another regulation keeps its competences, blocks, links and ticks, and hangs each competence under the copy of its legal competence. Assessments count in both, because the competences are the same.
- **A programme holds tables of lessons**, each with its starting year: subjects, their order and their weekly lessons.
- **One step for a large package**: on a new page of the programme an admin names the starting year and ticks the table of lessons and the subjects that get new legal competences; each is created as a copy. A single subject or the table alone goes the same way. The page shows the starting years of the table and of every subject side by side.
- **Told before it is done**: starting a regulation names the classes it changes something for and the other programmes that share a ticked subject.
- **The pages say which regulation they show** as soon as there are two: the curriculum's pages, the board of a programme (with a choice of the starting year), Coverage. With one regulation nothing looks different.
- **Comparison across regulations**: a takeover and the coverage forecast match legal competences of two regulations where one is the copy of the other.
- **MCP**: tools to start, change and delete a regulation; the tools that write legal competences and a programme name which one they write once there are several.

Interfaces, by the rule "UI unless the teacher does it with an LLM anyway": starting a regulation is a short admin step, so it is on a page and over MCP. Entering the new texts and the new weekly lessons stays as it is today: legal competences on the curriculum's page or over MCP, a table of lessons over MCP.

Not in this change: FV as a role of its own; a guided redistribution of competences (the rest of gap 8); a second school's standard (the blocks and their places stay one set per subject, and a line places a block elsewhere where the new regulation needs it); copying a line from one subject to another; reading a regulation from a file.

## Capabilities

### New Capabilities

- `regulations`: regulations of a subject and tables of lessons of a programme with their starting years; which one holds for a class; starting, changing and deleting them; the page that shows them side by side; how two regulations are compared.

### Modified Capabilities

- `competences`: legal competences belong to a regulation of the curriculum; names and the limit count within it.
- `curriculum-lines`: a line belongs to a regulation; a default line per regulation; copying into another regulation; a class chooses among the lines of its regulation.
- `curriculum-grades`: the first page shows one regulation and offers the others.
- `study-programmes`: a programme holds one or more tables of lessons.
- `class-curriculum`: the board shows the table and the regulations of a starting year, or of the class.
- `legal-competence-floor`: a line is held to the legal competences of its regulation; Coverage names the regulation.
- `line-takeover`: the comparison matches legal competences across regulations.
- `mcp-planning-tools`: the tools for regulations, and which regulation or table a write means.

## Impact

- **Database**: one migration. New tables for a curriculum's regulations and a programme's tables of lessons; `legal_competence`, `line` and `programme_subject` name theirs; the default line moves to the regulation. `legal_competence` and `programme_subject` are rebuilt, every id stays. Each curriculum and programme gets its first one, without a starting year.
- **Server**: a new module `exam/regulations.js`; `exam/competences.js`, `exam/lines.js`, `exam/programmes.js`, `exam/class-curriculum.js`, `exam/class-board.js`, `exam/curriculum.js`, `exam/floor.js`, `exam/coverage-forecast.js`, `exam/takeover.js`, `exam/gradebook.js`, `exam/undo.js`, `exam/routes-board.js` and the curriculum's routes, `exam/mcp-tools/`.
- **Client**: a page for a programme's regulations; the band and line chooser of the curriculum's pages; the board's tools; Coverage; translations in both languages.
- **Docs**: `AI/use-cases/`, `AI/architecture.md`, `docs-exam-module.md`, `docs-mcp.md`, the `/ai` page.
- **Instances**: the migration runs at deploy; no step by hand, and no page or answer changes until an admin starts a second regulation.
