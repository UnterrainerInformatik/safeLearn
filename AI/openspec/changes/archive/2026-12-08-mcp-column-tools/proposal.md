## Why

A teacher's LLM can create online and offline tests over MCP (`create_test`), and an offline test brings its own gradebook column. Every other column has no tool, though. On 2026-12-08 a teacher wanted Claude to set up a homework column and enter its results. Claude could enter results into an existing column (`set_results`), but it could not create the column. The browser creates every hand-entered column through one route, `POST /exam/api/courses/:id/assessments` (`createColumn`). That covers manual tests, short tests, presentations, projects and their `+`/`−` columns, participation rounds and homework. MCP has no counterpart for that route, and none for its delete (`DELETE /exam/api/assessments/:id`), so a column created by mistake cannot be removed either.

## What Changes

- New tool `create_column`: an adapter over `createColumn`. It creates a column of any hand-entered kind: `test`, `shorttest`, `presentation`, `project`, `projectmark` (with its `projectId`), `plusminus` (participation) and `homework`. It takes a name, a date within the course's school year, and optionally a maximum in points for a test, a short test or a homework. It applies the browser's rules: only a category the course uses, no maximum for grade kinds, the name defaults to the date. It returns the column as the sheet reads it.
- New tool `delete_column` (destructive): an adapter over `deleteColumn`. It deletes a column with every result and note, and a project goes with its `+`/`−` columns. The call states how many results and notes go. A different number refuses it, as `discard_test` does. An offline test's column is refused (`409`), because it goes with its test.
- The server instructions name `delete_column` among the tools that cannot be undone. That happens automatically through its `destructiveHint`.
- `docs-mcp.md`: rows for both tools, with their browser routes. `get_gradebook`'s description points to `create_column` for every hand-entered column and to `create_test` for tests.
- Out of scope: the other gradebook routes without a tool (the semester grade override `PUT /courses/:id/grades/:username/:semester`, the exam-participant role `PUT /courses/:id/participants/:username`, the student record and attempt review). Each can be a change of its own.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `mcp-gradebook-tools`: adds creating a hand-entered column of every kind, and deleting one with confirmed counts.

## Impact

- `exam/mcp-tools/gradebook.js`: two new tools. `exam/gradebook.js` stays unchanged, apart from possibly exporting a count helper for the delete confirmation.
- `test/mcp-tools.test.js`: tests for create (every kind, homework with and without a maximum, refusals) and delete (counts, project with mark columns, offline test refused, out-of-scope class).
- `docs-mcp.md`, the `/ai` page's tool list if it enumerates tools, and the i18n file for a new refusal message (BabelEdit format, one JSON per language).
- No migration, no route change, no browser change.
