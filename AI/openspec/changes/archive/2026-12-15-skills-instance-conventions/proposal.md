Source: AI/open-proposals.md ("generate-*-Skills: Dateinamen nach einem Muster der Instanz")

## Why

The core skills name and place their output by fixed rules (`Ex - <Thema>.md` in `<working folder>/generate-exercise/`). Since 2026-12-15 secureLectures keeps its material as `TOPICS/<year>/<Topic> (NN) <Title> (<KIND>).md`, and after the change `pool-by-teaching-unit` its question pool mirrors these units. Skills that do not know this create files in the wrong place under the wrong name, do not find the earlier decks they should build on, and propose question categories nobody looks in. The layout belongs to the instance, the skills are core, so the skills have to learn it from the instance.

## What Changes

- **The instance states its conventions.** An optional file `CONVENTIONS.md` in the instance's skills folder says where material lies, how files are named, what kinds there are, and how the question pool is laid out. The new read-only MCP tool `get_conventions` returns it. The server instructions tell the client to read it before writing material.
- **The core skills follow them.** Every skill that writes or looks for material reads the conventions first and uses their location and names for input and output. Without conventions, or without a connection, today's folders and names stay the default.
- **Scripts stop insisting on fixed names.** The check and build scripts accept a file wherever it lies and whatever it is called. The details some of them read from the name (class, date, group, number) are taken from the document or an option instead.
- **Questions per unit.** `generate-online-test-questions` gains the case "questions for a unit": it reads all decks of the unit, writes 4 multiple-choice questions by default, and puts them into the unit's category. Asked for several units or a whole topic, it writes one set per unit.
- **secureLectures content.** `CONVENTIONS.md` is written for secureLectures. The instance skill `grade-tests` and the instruction pages in `TOPICS/` are brought in line with the new names.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `skill-distribution`: the instance's conventions, and that core skills follow them.
- `mcp-endpoint`: the instructions on connect mention the conventions.

## Impact

- `middlewares/mcp/skills.js`, `middlewares/mcp/index.js`, `middlewares/mcp/ai-page.js`, `docs-mcp.md`, `AI/architecture.md`.
- All material skills under `skills/`: `generate-presentation`, `generate-exercise`, `generate-handout`, `generate-homework`, `generate-test`, `generate-shorttest`, `generate-online-test-questions`, `translate-material`, and their scripts.
- The secureLectures skills folder in Nextcloud: `CONVENTIONS.md`, `grade-tests`. Pages in `TOPICS/`.
- Installed copies update themselves by their version on the next connect.
- Depends on `pool-by-teaching-unit` for the pool layout it describes.
