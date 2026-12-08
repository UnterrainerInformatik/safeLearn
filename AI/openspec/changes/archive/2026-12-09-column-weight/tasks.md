## 1. Data

- [x] 1.1 Add `exam/migrations/033-column-weight.sql`: `weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200)` on `assessment` and on `test`
- [x] 1.2 Read `weight` in `columnFromRow` and `onlineColumns`, attach it to every entry in `courseEntries` (online entries included)

## 2. Computation

- [x] 2.1 Make `categoryFractions` in `exam/grading.js` a weighted mean (`weight ?? 100`), drop categories whose weights sum to 0, update the module comment
- [x] 2.2 Unit tests in `test/exam-gradebook.test.js`: 90 % homework (0.763), all at 100 % unchanged, 0 % column drops the category, 200 % column, 50 % online test (0.667)

## 3. Server rules

- [x] 3.1 Add `columnWeight` validation (whole number 0..200, refused on `projectmark`) with i18n errors `weightRange` and `weightNotCounted`
- [x] 3.2 `createColumn` takes an optional `weight`; `updateColumn` takes `weight`, also for a paper column while name/date/maximum still get `409`
- [x] 3.3 `setOnlineWeight` and route `PUT /tests/:id/weight` (offline test refused with `409`)
- [x] 3.4 Gradebook tests: online weight set and refused, create with/without weight, update, out-of-range and fractional refused with `400`, project marks refused, paper column accepts weight but still `409` on maximum

## 4. Sheet and student view

- [x] 4.1 Weight row in the sheet's `<tfoot>`: sticky label over the leading columns, one number field per column (`%`, 0..200), saved as it changes with saving/saved/refused marking; empty cell for project marks; online tests save through `PUT /tests/:id/weight`
- [x] 4.2 Accent for weights ≠ 100; header hover adds "counts 90 %"
- [x] 4.3 Keep the weight fields out of the arrow-key navigation; past school years show them read-only
- [x] 4.4 Student's own results show "counts 90 %" beside a result in a column with weight ≠ 100
- [x] 4.5 i18n keys in `i18n/de.json` and `i18n/en.json`
- [x] 4.6 Browser check: set a homework column to 90 and an online test to 50 in the weight row, fields saved and accented, hover and proposal follow, down arrow from the last student stays out of the row

## 5. MCP

- [x] 5.1 `weight` on the create-column and update-column tools in `exam/mcp-tools/gradebook.js`, `columnId` also `test-<id>` (weight only, rest `409`), returned columns include it
- [x] 5.2 MCP tests for setting, creating with and refusing a weight, and for an online test's column

## 6. Wrap-up

- [x] 6.1 Update `AI/architecture.md` (gradebook computation: column weights)
- [x] 6.2 Run the affected tests, then the full `npm test` once
