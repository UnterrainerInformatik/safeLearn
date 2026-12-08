## Why

Within a category every column counts the same: a category's fraction is the plain mean of its results (`categoryFractions` in `exam/grading.js`). A teacher cannot say "this one homework counts only 90 %" - for example because it was shorter, easier or partly done in class - without bending the results themselves. The only weights today are per category (config sheet) and the factor A:B between the two groups of an offline test.

## What Changes

- Every column that counts (online test, manual test, short test, presentation, project, participation round, homework, and the column of an offline test on paper) gets a **weight** in whole percent, from 0 to 200, defaulting to 100.
- A category's fraction becomes the **weighted mean** of its results: Σ(weight × value) / Σ(weight). With every column at 100 % nothing changes for any existing course. A category whose present results all weigh 0 % counts as having no results and is left out like an empty one.
- The sheet gets a last row **weights**, below all students: one field per column, saved as it changes like the override. It works the same for online tests, whose header stays a link to the test; no column dialog changes.
- A weight other than 100 % stands out in that row and is named in the header's hover details; a student sees the weight beside their result in that column.
- The MCP tools that create a column and change a column's settings take an optional `weight`; the latter also takes an online test's column (`test-<id>`, as the gradebook lists it), for its weight only.
- A project's `+`/`−` column, which counts nowhere, refuses a weight.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `gradebook`: the category fraction is the mean of its entries weighted by their columns' weights, not the plain mean.
- `gradebook-sheet`: a column carries a weight, edited in a weight row at the sheet's end and shown to the student.
- `mcp-gradebook-tools`: creating a column and changing a column's settings take a weight; an online test's column takes a weight and nothing else.

## Impact

- Database: migration `033-column-weight.sql` adds `weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200)` to `assessment` (hand-entered and offline-test columns) and to `test` (online tests).
- `exam/grading.js` (`categoryFractions`), `exam/gradebook.js` (`createColumn`, `updateColumn`, column and entry reads), `exam/tests.js` (online test weight), `exam/routes-gradebook.js` (new body field, one route for an online test's weight), `exam/client/gradebook.js` (weight row, hover, student view), `exam/mcp-tools/gradebook.js`, `i18n/de.json` + `i18n/en.json`.
- Tests: unit tests for the weighted category mean, gradebook tests for the weight and its refusals, browser check for the weight row.
- No change for existing courses: every column starts at 100 %.
