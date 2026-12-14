## 1. Data

- [x] 1.1 Add `exam/migrations/041-homework-handout.sql` with `homework_handout` (`assessment_id` PK cascade, nullable `path`, `visible_from`, index on `visible_from`) and `homework_variable` (CHECKs as `project_variable`), plus the closed-year triggers of `010-year-change.sql` for both (D1). Verify with a migration test: an existing homework reads without a handout, and writes in a closed year are refused.

## 2. Homework handout module

- [x] 2.1 `exam/homework.js`: `getHomeworkHandout`, `setHomeworkHandout` (homework only, first set sets `visible_from` to Vienna today, path validated with `handoutPath`), `setHomeworkVisibleFrom` (within the course's year), `setHomeworkVariables` (refusing `CLASS`/`DATE`/`DUE_DATE`, and `REPO_LINK` while `repoLink` answers), `homeworkVariablesFor`, `homeworkPrintBlockers` (D2). Verify with unit tests for each refusal and for `DATE`/`DUE_DATE` dotted and following a redate.
- [x] 2.2 `servableHomeworkHandout`, `servableHomeworkPaths`, `everyHomeworkHandoutPath` with the D3 conditions. Verify with unit tests per spec scenario: visible at once, from next Monday, after the due date, closed year, another class, a leaver, a renamed file, a missing value.
- [x] 2.3 `homeworkOf(db, username, today)` returning `{ open, earlier }` (D6), replacing `openHomeworkOf`, with its tests moved. Verify with unit tests: without a platform, assignment only (as before), held back by a future visible-from, past due moves to `earlier`, neither handout nor assignment never listed.

## 3. Routes

- [x] 3.1 `exam/routes-handout.js`: student `GET /my/homework/:id/handout`, and the teacher's preview, solution and both prints through `printedSource` (D4); not found for other kinds and for students. Verify with route tests.
- [x] 3.2 `exam/routes-gradebook.js`: `GET/PUT /api/columns/:id/handout` for path, visible-from and variables, teacher of the course only, refused in a closed year, `400` for other kinds. Verify with route tests.
- [x] 3.3 Attachment gate: `servableHandoutPaths` and `everyHandoutPath` in `exam/handout.js` include the homework paths (D5). Verify with a route test: `starter.zip` linked from the handout is served after visible-from, refused before, and refused for an image inside a `#variant-private` block.
- [x] 3.4 Deleting a homework column: the confirmation mentions that the handout's file stays in the corpus, and the cascade removes the rows. Verify with a route test.

## 4. Client and i18n

- [x] 4.1 Homework dialog in `exam/client/gradebook.js`: a handout section with the picker, path (red when unresolved), class-readable warning, visible-from date, variables (auto read-only, missing ones red), preview/print/solution, and the print disabled with its reason (D7), each field saved as it changes. Verify in the browser with the demo course.
- [x] 4.2 `/exam/my`: `homeworkSection` renders `open` with handout and accept links and a collapsed `<details>` with `earlier`, and `/api/my/homework` returns the same shape. Verify in the browser as a demo student, with and without a platform configured.
- [x] 4.3 i18n keys `exam.homework.handout.*` and the `/exam/my` texts in `i18n/de.json` and `i18n/en.json` (BabelEdit format, same keys). Verify with the i18n key check of `npm test`.

## 5. MCP

- [x] 5.1 `exam/mcp-tools/gradebook.js`: `create_column`/`update_column` accept `handout`, `visibleFrom` and `variables` for a homework (applied in the creating transaction), refuse them for other kinds with `400`, and return the handout. `get_gradebook` returns each homework's handout (D8). Verify with MCP tool tests per spec scenario.
- [x] 5.2 Update `docs-mcp.md` and the `/ai` page (`middlewares/mcp/ai-page.js`) with the new arguments. Verify that the page renders them.

## 6. Verification

- [x] 6.1 Browser check against the test server with a demo course:
  - choose a handout with `%%var REPO_LINK%%`, `DATE`, `DUE_DATE` and a custom variable on a homework with an assignment (fake GitHub),
  - fill the value, then a demo student sees it on `/exam/my` and opens it with the accept link filled,
  - move the date into the past, and it appears under earlier homework,
  - a future visible-from hides it.
- [x] 6.2 Run the targeted tests, then the full `npm test` once at the end, and report failures with their evidence.
