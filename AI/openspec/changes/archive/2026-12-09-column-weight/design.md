## Context

A semester proposal is computed in one place: `proposal()` in `exam/grading.js`, fed by `courseEntries` in `exam/gradebook.js`. `categoryFractions` sums `value` per category and divides by the count. Hand-entered columns are rows of `assessment`; the computed column of an offline test on paper is an `assessment` too (flag `paper`), whose settings `requireTyped` refuses with `409`. Online tests are not `assessment` rows: their columns are built from `test` rows (`onlineColumns`, id `test-<id>`), their header is a link to the test and they have no dialog. The factor A:B of an offline test is applied to an entry's `value` (`applyFactors`) before the category mean.

## Goals / Non-Goals

**Goals:**
- One weight per column, used only in the category mean.
- Zero effect on existing data: default 100 everywhere.
- One editing place in the sheet for every kind of column, without changing any column dialog or header.

**Non-Goals:**
- Weighting a single student's result (e.g. "for Max this homework counts 50 %"). The weight belongs to the column.
- Changing the per-category weights on the config sheet.

## Decisions

**D1 - Weight is a whole percentage on the row that makes the column.** Migration `033-column-weight.sql` adds `weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200)` to `assessment` and to `test`. A hand-entered or offline-test column reads `assessment.weight`; an online test's column reads `test.weight` (`test.weight` of an offline test stays unused, its column is the `assessment`). Alternative: a separate `column_weight` table keyed by column id - rejected, two nullable joins for one integer. Whole percent matches how the config sheet expresses category weights and avoids float rounding in the UI ("90" not "0.9"). Alternative: a factor 0.0-2.0 as REAL - rejected for consistency with the category weights.

**D2 - Range 0 to 200.** The request is to devalue (90 %), but counting a larger piece double is the same mechanism and costs nothing. 0 % keeps a column for the record without counting it, which some teachers already fake with notes-only columns. Above 200 is almost certainly a typo.

**D3 - The weight multiplies the entry in the category mean, nothing else.** `categoryFractions` becomes Σ(w·v)/Σw with `w = entry.weight ?? 100`. Each entry from `courseEntries` gets its column's `weight`, online-test entries from `onlineColumns`. The `count` stays the number of entries (used for display). A category with Σw = 0 is dropped from the result, so `weightedMean` leaves it out exactly like an empty category. The factor A:B still changes `value` first; the column weight applies afterwards - the two are independent.

Alternative considered: scaling the value itself (`value × 0.9`, i.e. "at most 90 % reachable"). Rejected: that punishes the students instead of making the column count less, and it would change the shown percentage and grade of the column.

**D4 - Year grade follows for free.** `yearProposal` combines semester fractions that come out of `proposal()`, so no separate change.

**D5 - Validation in `gradebook.js`.** A helper `columnWeight(input, row)` refuses non-integers and values outside 0..200 with `InvalidInputError("exam.errors.gradebook.weightRange")`, and refuses any weight on a `projectmark` column with `exam.errors.gradebook.weightNotCounted`. In `updateColumn`, a paper column may change only `weight`: `requireTyped` keeps guarding name/date/maximum, the weight is checked before it. `createColumn` takes `weight` optionally. `columnFromRow` returns `weight`.

**D5b - Online test's weight.** `setOnlineWeight(db, testId, weight)` in `gradebook.js` (same `columnWeight` check, refuses an offline test with `409`), route `PUT /tests/:id/weight` in `routes-gradebook.js` behind `seen(req, "test", …)`. Kept apart from `PUT /assessments/:id`, whose ids are numeric `assessment` ids.

**D6 - UI: a weight row at the sheet's end.** Instead of a field in the column dialog, the sheet's body ends with one more row (in `<tfoot>`, so row marking, row tones and student navigation skip it): the label "Gewichtung" / "Weight" in the sticky leading cells (spanning name, proposal, override, grade), then one narrow number input per column (`%`, min 0, max 200, step 1), saved with `saveOnChange` like the override. Hand-entered and paper columns save through `PUT /assessments/:id` `{ weight }`, online tests through `PUT /tests/:id/weight`. A project's `+`/`−` column gets an empty cell. A value ≠ 100 gets an accent class so a devalued column is visible at a glance; the header's hover title adds "counts 90 %" / "zählt 90 %" then. The arrow-key navigation (`gradebook-sheet` arrow requirement) keeps to the student rows: the weight inputs are not in its field list, Tab reaches them. `readOnlyFor(course.year, …)` already disables every input of a past year, the row included.

Why a row and not the dialog: one place for every kind of column (online tests have no dialog and should keep their header link), all weights visible side by side, and no header change. Alternative considered: a dialog field plus a header marker - dropped after review because online tests would have needed a dialog of their own.

**D7 - MCP.** `update_column`'s `columnId` also accepts `test-<id>`, the id `get_gradebook` lists for an online test; with it only `weight` is accepted, anything else `409`. That way the LLM uses the id it sees, without a detour through `update_test`. `create_column` and `update_column` in `exam/mcp-tools/gradebook.js` get `weight: z.number().int().min(0).max(200).optional()` with a description saying "percent within its category, 100 if omitted"; the server-side check of D5 stays authoritative so the error is the same as in the browser.

## Risks / Trade-offs

- [The weight row sits below 30 students and is out of view] → it is the table's last row, right above the existing explanation line; teachers set weights rarely. If it proves annoying it can be made sticky at the bottom later.
- [A teacher mistakes the weight row for a result row] → label in the sticky cells, `%` suffix, different background like the other non-student rows.
- [Weight 0 on the only result makes a category disappear, which can look like a bug] → spec'd explicitly (behaves like no entry); the hover text shows "counts 0 %".
