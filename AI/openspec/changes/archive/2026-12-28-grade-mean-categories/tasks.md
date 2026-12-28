## 1. The curve and the categories

- [x] 1.1 `exam/grading.js`: add `gradeFraction(grade, scale)`, the curve of design D1, exact at its points (design D2); export the set of categories of grades, derived from `entryCategory` (design D3)
- [x] 1.2 `categoryFractions(entries, scale)`: a category of grades is the curve at the mean of its typed grades weighted by the columns' weights, with the fallback of design D3; `proposal` passes the scale; update the file's head comment
- [x] 1.3 Unit tests in `test/exam-gradebook.test.js`: the curve's points and a value between two on 88/75/63/50 and on 90/80/65/50; whole grades 2 to 4 equal their band midpoints; every multiset of up to five grades gives the mean grade rounded half towards the better grade; columns of different weight; a column weighing 0 %; a category of points is unchanged
- [x] 1.4 Correct the existing unit tests that state a 1 as 0.94 or a category of grades as the mean of midpoints

## 2. Results and tests on paper

- [x] 2.1 `exam/gradebook.js`: `normalizeResult` and `entryFromRow` use `gradeFraction`, and the entry carries its typed grade as `typed` (design D3, D4); `winterContribution` keeps `bandMidpoint` (design D6); update the comments that name the band midpoint
- [x] 2.2 `exam/paper-grades.js` `weightedResult`: the curve at the weighted mean of the question grades (design D5); update the file's head comment
- [x] 2.3 Unit tests in `test/exam-paper.test.js`: weights 1, 2, 1 with the grades 1, 2, 5 give 75 %; all ones 100 %; all fours 56.5 %; an incomplete row has no result; the factor A:B on top
- [x] 2.4 Unit tests for the proposal through the database: only ones in participation give 1.00 and pull no other category down; 3 and 5 give a 4; an overridden winter 1 still counts 0.94 in the year grade
- [x] 2.5 Check the answers of the MCP gradebook tools and the student's results for a grade result: shape unchanged, a 1 answers 1.00; adjust `test/mcp-tools.test.js` where it states numbers

## 3. Exam columns in the module

- [x] 3.1 Migration `061`: rebuild `assessment` with the kinds `determinationexam` and `requestexam` and the column `exam_mode`, add `assessment_cover`, `result_cover` and the result's `exam_mode` (design D10); a migration test that every existing column, result and note survives
- [x] 3.2 `exam/gradebook.js`: the two kinds in `entryKinds` and `gradeKinds`, not in `releaseKinds`; `createColumn` and `updateColumn` take `mode` and `categories`, by default counting with every category, refuse an empty list, an unknown category or mode, and refuse both for every other kind; the check for a category at 0 % skips them; `getColumn` and `courseColumns` answer mode and cover; `setResult` and `applyResults` take a result's own mode and categories for an exam and the way back to the column's, and refuse them elsewhere; the results answer their own reach; deleting a column or a result deletes its cover
- [x] 3.3 `entryFromRow` and `exam/grading.js`: exams leave the ordinary entries, `categoryFractions` applies them by mode to the used categories and answers `replacedBy` (design D11)
- [x] 3.4 Unit tests for every scenario of "An exam counts in the categories it covers": nothing but an exam, over poor results, one category replaced, counting with tests, counting with participation, two replacing exams, one exam with different categories per student, a result following its column and going back to it, the classmates, a category at 0 %, an exam weighing 0 %, a change of the mode
- [x] 3.5 The student's own results and a teacher's student record list an exam with its name, date and grade; the record names the exam at a replaced category; nothing of an exam needs a release
- [x] 3.6 `exam/mcp-tools/gradebook.js`: `mode` and `categories` on the tools that create and change a column and, per entry, on the tools that check and enter results, the descriptions, and the answers of reading the gradebook; tests in `test/mcp-tools.test.js` for the scenarios of the MCP delta
- [x] 3.7 Go through every place that lists the kinds or the categories (`home.js`, the evaluation, the year change and the copy of a course, the retention, the skills' texts) and decide for each whether an exam belongs there

## 4. The sheet

- [x] 4.1 `exam/client/gradebook.js`: widen `isPointsTest` to every column typed in points or percent - test, short test and homework, with or without a maximum (design D7); hover text with the percentage alone for a column without a maximum
- [x] 4.2 The read-only sheet draws the grade with the typed value on hover for these columns too
- [x] 4.3 The switch in the column's dialog, the set of switched columns on the page object, the class on the column's cells and the mark with its accessible name in the header (design D8); kept across a change of the semester shown
- [x] 4.4 `css/exam.css`: the rule of the marked row also matches a switched column's cells; the header's mark
- [x] 4.5 i18n in `en.json` and `de.json`: the switch, the header's mark, and the correction table's note (`correctionNote`), which now names the mean grade; `summerCountsRest` stays
- [x] 4.6 The group Exams after the last category: heading with `+` and no weight, shown on every editable sheet, on a read-only one only with a column; its columns as fields for a grade from 1 to 5 with weight row, notes, arrow keys and row colours (design D12)
- [x] 4.7 The dialog of an exam: the kind on creation, name, date, mode, the boxes of the used categories all ticked, the refusal without any; the header's hover with kind, mode and covered categories
- [x] 4.8 An exam cell's popover with the student's mode and category boxes and the way back to the column's, saved as it changes; the cell's mark and its hover where the result differs from its column (design D13)
- [x] 4.9 i18n for the group, the two kinds, the modes, the dialog, the cell's popover and mark and the record's line at a replaced category

## 5. Browser checks

- [x] 5.1 `test/exam.test.js`: correct the checks that state a grade result's or a paper test's percentage under the old rule
- [x] 5.2 A column in percent and a homework in points show the grade outside the marked row, the field with the grade beside it inside, the typed value on hover; arrow keys still reach every field
- [x] 5.3 The switch: on shows every row's typed value and marks the header, other columns stay, off restores, a reload clears it; a participation column's dialog has none
- [x] 5.4 A student with only ones in participation and 100 % elsewhere has a proposal of 100 %
- [x] 5.5 Measure the widened columns headless in Firefox as well as in Chromium, marked row and switched column
- [x] 5.6 Exams in the browser: the empty group on a course without one; a determination exam for one student without other results gives that grade as the proposal and colours only that row; an exam on request counting with the tests moves that student's proposal; the dialog refuses no category; the hover and the record's line; one exam set to different categories for two students in their cells' popovers, with the mark, and back to the column's
- [x] 5.7 Seed data for the checks where needed, for the second demo accounts alike

## 6. Documentation

- [x] 6.1 `docs-exam-module.md`: the two kinds of exam with their modes, defaults and worked examples; how a grade counts (presentations, participation, projects), the curve with the worked numbers for 88/75/63/50, the examples 1 and 2, 3 and 5, 4 and 5; the result of a test on paper; the grade shown in every typed column and the switch
- [x] 6.2 `AI/architecture.md`: the gradebook's computation where it names the band midpoint
- [x] 6.3 `docs-mcp.md` where it lists the column kinds; update `test/coverage-map.json` for the changed and new checks

## 7. Verification

- [x] 7.1 `npm run test:unit`, then the gradebook and paper groups of the browser checks
- [x] 7.2 `openspec validate grade-mean-categories --strict`
- [x] 7.3 Ask Gerald before a full `npm test`, with the number of changes since the last full run
