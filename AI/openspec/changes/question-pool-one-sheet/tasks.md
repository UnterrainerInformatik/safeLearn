## 1. The sheet

- [x] 1.1 Give `test/exam-pool.js` readers for what the checks will need: a category's head (path, count, its add button), the type switch, the test's line (status, whether the form is offered), and a row's use. Keep the existing readers' answers where the facts stay.
- [x] 1.2 Rebuild the pool's frame per design D1: tools, body of tree, list and preview, the test's line; the sheet's height from its own top, kept in step with the window and the module bar. Replace the pool's layout rules in `css/exam.css`, tokens only. Verify at 1440 × 900 and 1920 × 1080 that the page does not scroll and nothing overflows sideways.
- [x] 1.3 Put search, the type switch (design D5), the filters, the number shown, New question and Import questions into the tools' line. Verify that the type switch combines with search and category, that "Not reviewed (n)" still appears only while there is one, and that the empty pool still leads to its first category or an import.

## 2. The list

- [x] 2.1 Draw one `tbody` per category with its head per design D3, widths from a `colgroup`, the table's own head hidden from view only. Drop the path from the rows. Verify the heads across categories, for one category, for a category with subcategories (its own questions first, under its own head), and in the view of the chosen questions.
- [x] 2.2 Move "add all" to the heads, with the number it adds and its turn to "remove all"; remove the line "Add all displayed". Verify the six scenarios of `All displayed questions are chosen at once`, and that without a course the heads offer nothing.
- [x] 2.3 Drop the columns "Used" and "Last used"; end a used question's first line with its number and the last day as tooltip (design D4). Verify a used and an unused question, and that "the class had it" is unchanged.
- [x] 2.4 Let the clicked row scroll with the list (design D8); the head of its category sticks instead. Verify that moving a question by dragging its row and by Ctrl+X still works with the new table.

## 3. The test's line

- [x] 3.1 Turn the assembly panel into the line at the foot per design D2, with the switch All | Chosen (n) in it and the form offered from the first chosen question. Verify: nothing chosen, one chosen, online and on paper with the paper fields, adding to an unwritten test, the reminder about questions not reviewed, a refusal shown in the line.
- [x] 3.2 Use the same line when choosing for a group of a test on paper: Save group and Cancel at all times. Verify saving a group, an emptied group, and Cancel.
- [x] 3.3 Verify without a course: no line, and the first question stands as high as with a course.

## 4. The tree

- [x] 4.1 Reorder a category's row per design D6: fold, name cut to one line with its full text as tooltip, number at the right edge, menu button at the end. Show the button on hover, focus, with its menu open, and always where the device cannot point. Verify the 80-character name five levels deep at a panel of 280 px, and that the menu still opens above the button where there is no room below.
- [x] 4.2 Verify what stays: choosing, folding, the popup for a new and a renamed category, a refusal at its category, dragging a category and a question, every key of the "?" help.

## 5. The preview

- [x] 5.1 Restyle the preview per design D7: no frame, the name in the small heading size, the review notice as a tinted box with a full border, the uses under a rule with course and date in two columns. Verify a choice question, a free-text question, a question not reviewed with "Mark as reviewed" moving on to the next one, and uses in classes the teacher does not see.
- [x] 5.2 Keep the preview over the list below 1200 px inside the sheet, and the stacking below 1000 px with the test's line at the window's lower edge (design D9). Verify the three width scenarios of `Teachers browse the pool by category with a preview`.

## 6. Words and looks

- [x] 6.1 Add the labels of the heads and the test's line to `i18n/de.json` and `i18n/en.json` in the BabelEdit format and delete the ones no longer used. Verify that both files hold the same keys.
- [x] 6.2 Check both themes: chosen, marked, not reviewed and retired rows stay distinguishable, the heads and the test's line read on their surface, and colour is never the only sign.
- [x] 6.3 Measure in Firefox headless: the list spans its column with one short question at 1920 px, the sheet ends at the window's lower edge, and the heads stick.

## 7. Wrap-up

- [x] 7.1 Bring the pool's checks in `test/exam.test.js` and `test/exam-css.test.js` to the new markup through the readers of 1.1, and add checks for the new scenarios: heads, adding per head, the test's line, ten questions in view with a course, the tree's long name.
- [x] 7.2 Update `docs-exam-module.md` (the browser's paragraph, New question, the ⋯ button, Import questions) and retake `docs-images/tier3-question-pool.png`; update `DESIGN.md` where it names the pool, and `AI/architecture.md`.
- [x] 7.3 Run the unit tests and the pool's browser groups; ask Gerald before a full `npm test`.
