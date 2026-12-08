## 1. Service

- [x] 1.1 `exam/gradebook.js`: `deleteColumn(db, id, expected)` - with `expected = { results, notes }`, count inside the transaction what goes (a project's mark columns included) and throw `ConflictError("exam.errors.gradebook.deleteCountChanged", { results, notes })` on a mismatch; without `expected` behave exactly as before (D2)
- [x] 1.2 `i18n/de.json` and `i18n/en.json`: `exam.errors.gradebook.deleteCountChanged` naming the actual counts (D3)

## 2. Tools

- [x] 2.1 `exam/mcp-tools/gradebook.js`: `create_column` (`writes`) - `courseId`, `kind` (enum over `entryKinds`, each kind explained in the description: homework, participation = `plusminus`, a project's `+`/`-` column = `projectmark` with `projectId`), `date`, optional `name`, `maxPoints`, `projectId`; handler calls `createColumn` on the seen course (D1). Description: check `get_gradebook` first, tests come from `create_test`
- [x] 2.2 `exam/mcp-tools/gradebook.js`: `delete_column` (`destroys`) - `columnId`, `results`, `notes`; handler calls `deleteColumn` with the counts; description says a project's counts include its mark columns and that this cannot be undone (D2, D4)
- [x] 2.3 `get_gradebook`'s description: hand-entered columns come from `create_column`, tests from `create_test`

## 3. Tests

- [x] 3.1 `test/mcp-tools.test.js`: `create_column` for every kind; homework with a maximum of 10 and without (percent), then `set_results` into the returned id
- [x] 3.2 `create_column` refusals: maximum for participation, category at 0 %, date outside the year, `projectmark` without or with a foreign project, course of a class not entered in (not found)
- [x] 3.3 `delete_column`: empty column; wrong counts refused with `409` and nothing deleted; project with two mark columns and their results and notes; offline test's column refused with `409`; the browser route still deletes without counts
- [x] 3.4 `delete_column` shows up in the server instructions' list of tools that cannot be undone

## 4. Docs

- [x] 4.1 `docs-mcp.md`: rows for `create_column` (`POST /exam/api/courses/:id/assessments`) and `delete_column` (`DELETE /exam/api/assessments/:id`, destructive, with confirmed counts)
- [x] 4.2 `/ai` page (`middlewares/mcp/ai-page.js`): mention in the results workflow that a missing column (e.g. a homework) is created with `create_column` first
- [x] 4.3 Run the affected MCP checks, then the full `npm test` once at the end
