## 1. Before the work

- [x] 1.1 Read `AI/use-cases/` (UC-T3, UC-T4, UC-T5, UC-M3) and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 List every reader that counts or lists the pages and online tests of a block (`course-scope.js`, `plan.js`, `planned-setup.js`, `forecast.js`, `competences.js`, `curriculum.js`, `class-board.js`, `routes-board.js`, `mcp-tools/planning.js`, `mcp-tools/programmes.js`, `client/plan.js`, `client/curriculum.js`) and note for each whether it needs the used items or all of them (design 4)
- [x] 1.3 Check how `setCurriculum` matches existing blocks and items, and how the Undo of item changes and of `withLineChange` is built, against design 2, 3 and 6; note what differs before writing code

## 2. Data model

- [x] 2.1 Write `exam/migrations/071-block-page-offers.sql`: `curriculum_item.offered` with the trigger that refuses it on a text item and a divider; `line_item_use` with its unique indexes and the triggers that refuse a block of another curriculum; the trigger on a change of `offered` that drops the rows of open lines and turns those of closed lines (design 1 to 3)
- [x] 2.2 Migration test in `test/`: an updated database answers every count as before and holds no row; the triggers refuse and tidy as designed, in both directions of `offered`, for an open and a closed line

## 3. Use on the server

- [x] 3.1 `itemUseOf` beside `placesOf`: per block the pages and online tests with `offered`, `used`, `reason`; the same page twice in one block; the school and a course without a line use the standard (design 4)
- [x] 3.2 `setLineItemUse` through `withLineChange`: take, give back, leave out, use again, all or nothing over a list; refuses a page the block does not hold and a closed line; cuts a class loose (design 6)
- [x] 3.3 `exam/lines.js`: `copyHeld` copies the rows, `lossOf` names the pages a way back loses; `exam/undo.js`: Undo for the four changes, also for the one that cut a class loose
- [x] 3.4 `exam/curriculum.js`: `addItems` with `offered` and, on the page of a grade, the take for the line shown in one transaction; `updateItem` changes `offered` and answers who used the page; `moveItem` carries the rows into another block; `removeItem` leaves them
- [x] 3.5 `setCurriculum`: `offered` per item, kept for a page the block holds already when left out; accepted from every teacher
- [x] 3.6 `exam/references.js`: a corrected path is corrected in `line_item_use` too
- [x] 3.7 Unit tests for the scenarios of `block-page-offers`: "A block holds pages of the standard and offers", "Every teacher adds an offer and changes what an item is", "A line takes an offer and leaves a page out", "A class takes and leaves pages for itself"

## 4. Routes

- [x] 4.1 Routes in `routes-plan.js` and `routes-board.js`: add as an offer, change what an item is, take and leave for a line and for a class; the reads of a curriculum, a grade and a lesson log carry `offered`, `used`, `reason`
- [x] 4.2 Route tests for an admin, an owner, a teacher who is not one, the teacher of the subject in a class and a student

## 5. What follows for a course

- [x] 5.1 `exam/course-scope.js`: `itemIds`, `paths`, `setupIds` hold what the line uses; `unusedItems` with the reason (design 4)
- [x] 5.2 `exam/plan.js`, `exam/planned-setup.js`, `exam/forecast.js`: the panel's data, graded work and its refusal with the words for a page not used, taking over from a lesson plan, test slides; a lesson plan's own page counts the standard
- [x] 5.3 `exam/competences.js` and `exam/curriculum.js`: "covered earlier" ignores graded work and test slides on pages not used; the presentations still to assess and the block heads follow the line shown
- [x] 5.4 `exam/class-board.js`: `heldItemsOf` per line for the held filling, by the line that shows each semester, and for the comparison of a takeover; a block without a used page has no held filling (design 5)
- [x] 5.5 Unit tests with one fixture (`Docker` with seven pages of the standard and two offers, one a homework; `Maier` takes one and leaves a page out; a class on `Maier`, a class on `Standard`, a class without a line) run through every reader noted in 1.2: the scenarios of `block-page-offers`, "Only what the line uses counts for a course", of `class-curriculum`, "A key date tells what a class has held and assessed", and of `line-takeover`, "What a class had is compared with what a line expects"

## 6. The lesson log's panel

- [x] 6.1 `exam/client/plan.js`: an item not used stands in its block, set apart, with the words for an offer not taken and for left out; `unplannedIn`, the sum, the narrowed view and "done earlier as a whole" skip it; it drags into a lesson and is ticked there; the link to the page of the grade
- [x] 6.2 Browser checks for the panel's scenarios of `block-page-offers` ("Only what the line uses counts for a course", "The panel and the page of a grade name what a line does not use")

## 7. The page of a grade

- [x] 7.1 `exam/client/curriculum.js`: per item whether it is an offer and whether the line shown uses it; "Nehmen", "Zurückgeben", "Weglassen", "Wieder verwenden" for who may change the line, with the step that says a class is planned for itself; "Als Angebot hinzufügen", and making an item an offer or part of the standard, for every teacher; Undo and the announcements; the block's head counts what the line uses
- [x] 7.2 The presentations still to assess follow the line shown without a reload after a take or a leave
- [x] 7.3 Translations for every new text in both language files, with the same keys, reusing the words of the board where they fit
- [x] 7.4 UI pass with the skill `impeccable` on the item's state and controls and on the panel's unused items, in the light and the dark scheme and at 390 px, by keyboard and with a screen reader's names; keep the look of the curriculum's pages; measure the changed layout headless in Firefox as well
- [x] 7.5 Browser checks for the scenarios of the page of a grade, and the board check "An offer nobody took" of `class-curriculum` in `test/exam-board.test.js`

## 8. MCP

- [x] 8.1 `get_curriculum`, `get_class_curriculum`, `get_lesson_log`, `compare_class_line`: `offered`, `used`, `reason`, and the numbers counted as the pages count
- [x] 8.2 `set_line_pages` and `set_class_pages`; `offered` per item in the whole write
- [x] 8.3 Descriptions, the server's instructions (tools that change data), the `/ai` page, `docs-mcp.md`; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools`
- [x] 8.4 Check the core skills under `skills/` for a text on adding pages to a block or on what is not planned yet, and fit it

## 9. Docs and check

- [x] 9.1 `AI/use-cases/`: UC-T4 and UC-T5 ("Today" and "Missing"), UC-T3, UC-M3 (what is still missing: the course's mark), `gaps.md` (the decision "Material in a shared block", the open question "Offers and what is owed" answered)
- [x] 9.2 `AI/architecture.md` and `docs-exam-module.md`: offers among the pages of a block, `line_item_use`, `itemUseOf` as the place where the use of a page is decided
- [x] 9.3 Run the unit tests and the browser groups of the curriculum, the board and the lesson log; add `block-page-offers` to `AI/memory/test-full-run-state.md`; ask Gerald before a full `npm test`, naming the changes since the last full run
- [x] 9.4 `openspec validate block-page-offers --strict`

## 10. Rollout

- [ ] 10.1 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [ ] 10.2 On htl.dev, over MCP: read `WMC`, the lesson log of one course and the board of one class and compare with before the deploy (no offer, every page used, the same numbers of what is not planned yet and of what is held)
