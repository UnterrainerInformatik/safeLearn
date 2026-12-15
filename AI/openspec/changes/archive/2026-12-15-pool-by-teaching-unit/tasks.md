## 1. Server

- [x] 1.1 Sort `listQuestions` in tree order (design D4). Verify with a case in `test/exam-pool.test.js` holding two topics with two units each and a question directly on a topic.
- [x] 1.2 Add `usedInClassOn` for `?course=` (design D5). Verify with tests: a use in another course of the same class counts, another class does not, the latest date wins, and a course the teacher does not see is refused.

## 2. Pool browser

- [x] 2.1 Add "Add all displayed (n)" / "Remove all displayed (n)" in the assembly and in the group panel (design D1, D2). Verify in the browser checks: a category, a search, a type filter, retired shown, online and paper mode, two categories in a row, no course.
- [x] 2.2 Add the view of only the chosen questions (design D3). Verify in the browser checks: choice from two categories, unchoosing in the view, leaving by category and by search.
- [x] 2.3 Show the use in the chosen class in the row. Verify in the browser checks with a used and an unused question.
- [x] 2.4 Add the texts in German and English to the translation files. Verify that the translation check passes with equal keys.

## 3. Docs and release

- [x] 3.1 Describe the new controls in `docs-exam-module.md` and the order in `docs-mcp.md`. Verify that the docs checks pass.
- [x] 3.2 Run the targeted checks, then the whole `npm test` once. Verify that it passes.
- [ ] 3.3 Commit and push, merge into secureLectures and push. Verify that a deploy run starts for HEAD and that htl.dev shows the button.
  - 2026-12-15: deployed, the new order answers over MCP and the container holds the new client. Open: look at the button on htl.dev.

## 4. Structure on htl.dev

- [x] 4.1 Gerald reviews `mapping.md`. Verify that he approves explicitly.
- [x] 4.2 Compare the pool with `mapping.md` right before the move. Verify that every question has exactly one row and that questions added since are listed too.
- [x] 4.3 Copy the exam database on babylon5 with `.backup`. Verify with an integrity check of the copy.
- [x] 4.4 Create the categories in the order of `mapping.md` (design D6). Verify with `list_categories` against the table.
- [x] 4.5 Move the questions per unit. Verify that each unit's count matches the table and the sum is unchanged.
- [x] 4.6 Delete the emptied old categories from the leaves up. Verify that only `POSE 3`, `WMC 4`, `WMC 5` and `Allgemein` stand at the top.
- [x] 4.7 Check the planned and the written tests. Verify that test 19 (4BHIF, 21 December) still holds its 7 questions and that no written test is newly marked as changed in the pool.
  - 2026-12-15: 142 questions (2 retired ones included) moved, 107 categories created, 33 deleted. All 17 tests hold the same questions, the 2 marks "changed in the pool" were there before. Copy: `exam-backups/pre-pool-units-2026-12-15.sqlite`.
