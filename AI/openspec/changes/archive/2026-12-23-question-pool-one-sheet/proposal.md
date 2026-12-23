## Why

On the question browser the first question starts at 543 of 900 px once a course is chosen: four lines of controls stand above the list, the form that finishes the work ("A test for 4BHIF WMC") comes first, and eight questions are in view. The list spends 190 of its 660 px on two columns that read "0× –" almost everywhere, repeats the category path in every row, and the tree breaks its names over three lines. Gerald asked on 2026-12-23 for a redesign; a static preview of it was built and checked in Chromium and Firefox the same day.

## What Changes

- **One sheet.** Tools, tree, list, preview and the test's line share one frame, parted by hairlines, and the sheet ends at the lower edge of the window. The nested frames of the test's form and of the preview go.
- **One line of tools over all columns.** Search, the type as a switch of the marks the rows carry (all, SC, MC, T/F, Text), the filters, how many questions the list shows, and New question beside Import questions.
- **The test is the foot of the sheet.** The line names the course and carries the switch between all and the chosen questions. While nothing is chosen it says how to choose; from the first chosen question it offers the name, online or on paper, Create test, and adding to an unwritten test. Choosing for a group of a test on paper uses the same line.
- **A head per category in the list.** Every category the list shows has a head with its path, how many of its questions are shown, and adding all of them - or removing them. The path in each row goes, and so does the line "Add all displayed".
- **No columns of zeros.** The columns "Used" and "Last used" go. A question that was used says how often at the end of its first line; when and where stands in the preview, as today.
- **The tree in one line per category.** A name too long is cut and shown whole when pointed at, the number of questions stands at the right edge, and the menu button moves to the end of the row. **BREAKING** for the rule that it stands before the name.
- **A quieter preview.** The question's name is a label over the question, and its uses are a small section with course and date in two columns.
- **The clicked row no longer sticks** to the top of the list: the head of its category does.

Not part of this change: what the server answers, the MCP tools, the editor, the import, the keys and dragging in the tree, and the preview over the list below 1200 px - they stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `question-pool`: the list's rows and category heads, the type switch, where a question's use shows in the list, adding all of a category, where the switch to the chosen questions stands, and how many questions are in view with a course.
- `question-editor`: where a category's menu button stands and how a long name is shown.
- `exam-ui-conventions`: an action that finishes a choice made in a list may stand in a line at the foot of that list.

## Impact

- `exam/client/pool.js`: the sheet, the tools' line, the list with its heads, the test's line, the preview.
- `exam/client/pool-tree.js`: a row's parts in their new order, the number apart from the name.
- `css/exam.css`: the pool's layout rules replaced; tokens only, no new colour.
- `i18n/de.json`, `i18n/en.json`: labels of the heads and the test's line; the labels of the dropped columns and of "Add all displayed" go.
- `test/exam-pool.js`, the pool's groups in `test/exam.test.js`, `test/exam-css.test.js`: follow the new markup.
- `docs-exam-module.md` with `docs-images/tier3-question-pool.png`, `DESIGN.md`, `AI/architecture.md`.
- No server change, no migration, no MCP change.
