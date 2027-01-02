## 1. Before the work

- [x] 1.1 Read `AI/use-cases/` (UC-M3, UC-T4, UC-T5, UC-O3) and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 List every reader of `course_done_earlier` and of `doneEarlier`/`isEarlier`/`earlier` (`planned-setup.js`, `plan.js`, `forecast.js`, `class-board.js`, `takeover.js`, `competences.js`, `gradebook.js`, `references.js`, `routes-plan.js`, `mcp-tools/planning.js`, `mcp-tools/programmes.js`, `client/plan.js`, `client/class-curriculum.js`, the students' read of a plan) and note for each which of three it needs: both marks (planning), "done earlier" alone (held, covered), or "not done" as a drop (held filling, comparison, what stands in the way of covered earlier) (design 3 to 5)
- [x] 1.3 Check how `withDoneEarlierChange` and the Undo of the lesson log are built, how `createFromPanel` refuses, and where the block's sheet on the board and the comparison on the subject's sheet get their data, against design 2, 4 and 6; note what differs before writing code

## 2. Data model

- [x] 2.1 Write `exam/migrations/072-course-not-done.sql`: `course_not_done` with its unique indexes and the triggers for a closed school year and for another curriculum, as 065 and 066 have them (design 1)
- [x] 2.2 Migration test in `test/`: an updated database holds no row and answers a lesson log, a board and a gradebook as before; the triggers refuse in a closed year and clear on another curriculum

## 3. The mark on the server

- [x] 3.1 `exam/planned-setup.js`: `notDone`, `notDoneView`, `setNotDone` (a list, all or nothing; refuses a closed year, graded work created already, a page the line does not use with the words of `block-page-offers`, what the course is not shown); setting one mark deletes the other in the same savepoint, in `setNotDone` and in `setDoneEarlier` (design 1, 2)
- [x] 3.2 The change over both tables in place of `withDoneEarlierChange`: snapshot, conflict check and Undo restore both
- [x] 3.3 `exam/references.js`: a corrected path is corrected in `course_not_done` too
- [x] 3.4 `exam/routes-plan.js`: `PUT /plan/not-done` with Undo, with the rights of `/plan/done-earlier`; the lesson log's read carries `notDone`; the students' read carries nothing of it
- [x] 3.5 Unit and route tests for the scenarios of `course-not-done`, "A course marks a page as not done, on purpose" (a teacher of the course, another teacher, a student; one mark at a time with one Undo; created already; a page the line leaves out; a closed year; next year's course)

## 4. What follows for the course and the class

- [x] 4.1 `exam/plan.js` and `exam/forecast.js`: the lesson plan that shows through leaves entries not done out and moves up, for teachers and students; taking over creates no graded work; creating it by hand is refused with words of its own; a test slide not done asks for no test (design 3)
- [x] 4.2 `exam/class-board.js`: `heldUntil` answers what the cohort's courses mark as not done; the held filling drops what is not done and not held; the block answers `notDone` with title and school year; a block with nothing left has no filling (design 4)
- [x] 4.3 `exam/takeover.js`: the comparison counts the same way and answers the list `notDone` per block
- [x] 4.4 `exam/competences.js`: `coveredEarlier` covers nothing through the mark and does not let graded work or a test slide on a page not done stand in the way (design 5)
- [x] 4.5 Unit tests with one fixture (`Kubernetes` with six used pages, one a homework, one a test slide; `4AHIF` and `4BHIF` on `Maier`, `4BHIF` marks `Complex Deployment`; a second course that marks a page as done earlier) run through every reader noted in 1.2: the scenarios of `course-not-done` ("What is not done on purpose is not planned", "Not done on purpose does not say that the class had it"), of `class-curriculum` ("A deepening not done on purpose", "Held all the same") and of `line-takeover` ("A deepening the class did not do"); and that `4BHIF` still follows `Maier` and gets a later change of it

## 5. The lesson log's panel

- [x] 5.1 `exam/client/plan.js`: the second box beside "Früher erledigt" on a page and an online test, none on a block's head; a marked item in place, set apart, with its word; `unplannedIn`, the sum and the narrowed view skip it; "done earlier as a whole" asks what is left; it drags into a lesson and is ticked there; Undo and the announcement; the paragraph in the help that sets the three states apart (design 6)
- [x] 5.2 The word "Angebot" on an offer the course's line takes, in the item's name for assistive technology too; nothing on a page of the standard (design 7)
- [x] 5.3 Translations for every new text in `i18n/de.json` and `i18n/en.json`, with the same keys
- [x] 5.4 UI pass with the skill `impeccable` on the two boxes, the marked item and the word on an offer, with a panel that shows all of: done earlier, not done on purpose, left out by the line, an offer not taken, an offer taken; in the light and the dark scheme and at 390 px, by keyboard and with a screen reader's names; keep the look of the panel; measure the changed layout headless in Firefox as well
- [x] 5.5 Browser checks for the panel's scenarios of `course-not-done` and of `block-page-offers`, "An offer the line takes is named where it is planned"

## 6. The board and the comparison

- [x] 6.1 `exam/client/class-curriculum.js`: the sheet of a block says how many pages were not done on purpose and names them; the subject's sheet shows the comparison's list "not done on purpose" with the school year; translations in both language files
- [x] 6.2 Browser check in `test/exam-board.test.js` for "A deepening not done on purpose" (the brick says "gehalten", the sheet names the page) and for the comparison's list

## 7. MCP

- [x] 7.1 `get_lesson_log`: `notDone` and `offered` per item; `get_class_curriculum` and `compare_class_line`: the numbers and the pages not done per block
- [x] 7.2 `set_not_done` in `exam/mcp-tools/planning.js`, recorded with its author; its description against `set_done_earlier` and `set_class_pages`; the description of `set_done_earlier` says that it takes "not done" away
- [x] 7.3 The server's instructions (tools that change data), the `/ai` page, `docs-mcp.md`; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools`, "Not done on purpose over MCP"
- [x] 7.4 Check the core skills under `skills/` for a text on "done earlier" or on fitting a plan to a class, and fit it

## 8. Docs and check

- [x] 8.1 `AI/use-cases/`: UC-M3 ("Leaving out, for one course" done; what stays missing), UC-T4 and UC-T5, UC-O3 (the comparison names what was not done), `gaps.md` (the two open ends of "Vertiefungen" answered, "a choice of a single course does not exist" corrected)
- [x] 8.2 `AI/architecture.md` and `docs-exam-module.md`: the two marks of a course and what each says, `course_not_done`, where the held filling drops a page
- [x] 8.3 Run the unit tests and the browser groups of the lesson log, the board and the curriculum; add `course-not-done` to `AI/memory/test-full-run-state.md`; ask Gerald before a full `npm test`, naming the changes since the last full run
- [x] 8.4 `openspec validate course-not-done --strict`

## 9. Rollout

- [x] 9.1 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [x] 9.2 On htl.dev, over MCP: read the lesson log of one course and the board of one class and compare with before the deploy (nothing marked as not done, the same numbers of what is not planned yet and of what is held)
