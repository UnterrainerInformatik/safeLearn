## Context

The gradebook tools live in `exam/mcp-tools/gradebook.js`. Each one adapts the service function its browser route calls, behind the `teacher` gate and the class scope (`seen(req, kind, id)`) (mcp-write-tools D1/D4). The sheet creates every hand-entered column through `createColumn(db, courseId, input)` and deletes one through `deleteColumn(db, id)`. Both are already fully validated. `createColumn` checks the kind, that the category is in use, the project of a mark column, the date, the name and the maximum. `deleteColumn` refuses an offline test's column, and a project's delete also removes its mark columns. The browser's delete dialog shows the column's `results` and `notes` before the teacher confirms. Neither function has an MCP tool.

## Goals / Non-Goals

**Goals:**
- `create_column` for every kind in `entryKinds`, identical in effect and refusals to `POST /exam/api/courses/:id/assessments`.
- `delete_column` that cannot remove results the LLM did not know about.

**Non-Goals:**
- Creating tests (`create_test` already does that) or a test's column on its own.
- The semester grade override, the exam-participant role, and the student record and attempt reads. These are noted in the proposal as further gaps.
- Any change to the browser routes or the sheet.

## Decisions

**D1 - `create_column` passes the route's body straight through.** The input schema is `{ courseId, kind, date, name?, maxPoints?, projectId? }`. `kind` is a zod enum over `entryKinds`, so the list of kinds stays in one place, and the description explains each kind in plain words (`plusminus` = participation, `projectmark` = a project's `+`/`-` column). The handler calls `createColumn(db, await seen(req, "course", courseId), input)` and returns its column. Every validation stays in `createColumn`. The tool adds no rule of its own, so tool and sheet cannot drift apart. Alternative considered: one tool per kind (`create_homework`, ...). It was rejected because it means more tools with the same contract.

**D2 - `delete_column` confirms with counts, like `discard_test`.** The input is `{ columnId, results, notes }`. `deleteColumn` gets an optional `expected = { results, notes }`. Inside its transaction it counts what it would delete (own plus mark columns for a project), and if either number differs it throws `ConflictError("exam.errors.gradebook.deleteCountChanged")`. The browser route calls `deleteColumn` without `expected` and stays unchanged. The check sits inside the same synchronous transaction as the delete, so nothing can be entered between check and delete. `get_gradebook` already reports `results` and `notes` per column. For a project, `results` there counts only the project's own results, so the tool description tells the LLM to add up the results of the project's mark columns. The refusal message gives the actual counts, so a wrong guess can be corrected by repeating the call with the stated numbers after naming them to the teacher. Alternative considered: no confirmation, relying only on `destructiveHint`, as `delete_course` does. It was rejected because `delete_course` refuses anything with data, while `delete_column` destroys results.

**D3 - The new refusal message is in both i18n files.** `exam.errors.gradebook.deleteCountChanged` with `{ results, notes }` goes into `i18n/de.json` and `i18n/en.json` under the same key (BabelEdit format).

**D4 - Annotations.** `create_column` is `writes`; `delete_column` is `destroys`. The server instructions list destructive tools from their annotations, so `delete_column` appears there without further code.

## Risks / Trade-offs

- [The LLM creates duplicate columns when it retries] → `create_column` is not idempotent, and the sheet allows two columns with the same name. The description says to check `get_gradebook` for an existing column first.
- [Project counts are miscounted by the LLM] → this is refused safely with `409`, and the message names the real numbers.
