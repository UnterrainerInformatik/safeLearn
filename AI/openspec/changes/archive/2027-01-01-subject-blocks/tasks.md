## 1. Before the work

- [x] 1.1 Read `AI/use-cases/` (UC-F3, UC-T3, UC-O3, UC-M3) and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 Read every reader of `placesOf` (`course-scope.js`, `class-board.js`, `competences.js`, `curriculum.js`, `forecast.js`, `plan.js`, `planned-setup.js`, `routes-board.js`, `mcp-tools/programmes.js`, `client/plan.js`) and note for each whether it needs the used places or all of them (design 4)

## 2. Data model

- [x] 2.1 Write `exam/migrations/069-subject-blocks.sql`: `curriculum_block.offered`; `line_block_left` with its triggers (not for an offered block, not for a block of another curriculum); the two `line_block` triggers limited to `offered = 0`; the triggers for `offered` 1 → 0 and 0 → 1 (design 1 to 3)
- [x] 2.2 Migration test in `test/`: an updated database teaches every block as before; the triggers refuse and clean up as designed, for both directions of `offered`

## 3. Places and use on the server

- [x] 3.1 `exam/class-curriculum.js`: `placesOf` answers `offered`, `left`, `used`; `usedPlacesOf`; `setLineBlock` takes an offered block (meant place by default) and gives it back; `setLineBlockUse` leaves a block out and teaches it again, keeping a place of its own
- [x] 3.2 `needStates`: the state `unused`, skipped when the needing block is not used (design 9)
- [x] 3.3 `exam/lines.js`: `copyHeld`, `withLineChange` and `lossOf` carry `line_block_left` and taken blocks (design 8)
- [x] 3.4 `exam/undo.js`: Undo for taking, giving back, leaving out and teaching again, also for the change that cut a class loose
- [x] 3.5 Unit tests for the scenarios of `subject-blocks`, "A line takes an offered block", "A line leaves a block out" and "A class takes and leaves blocks for itself"

## 4. Offered blocks and the standard

- [x] 4.1 `exam/curriculum.js`: `addBlock` with `offered`, `requireBlockChange` (design 7), rename, move and reorder of an offered block by every teacher, `removeBlock` refusing a taken block with the lines and classes
- [x] 4.2 `setBlockOffered`: into the standard; out of the standard with the preview of the lines and classes that stop teaching it, and the confirmation
- [x] 4.3 `setCurriculum`: `offered` per block, and the per-block check for a teacher's write instead of refusing every frame change
- [x] 4.4 Routes in `routes-plan.js` and `routes-board.js` for 4.1 and 4.2 and for taking and leaving, for a line and for a class; route tests for an admin, an owner, a teacher who is not one, the teacher of the subject in a class and a student
- [x] 4.5 Unit tests for the scenarios of `subject-blocks`, "A curriculum holds offered blocks" and "Every teacher changes offered blocks and the admin the standard", and of `curriculum` (the modified requirement)

## 5. What follows for a course

- [x] 5.1 `exam/course-scope.js`: `blockIds` from the used places; `otherBlock` says that the class does not use the block and why
- [x] 5.2 `exam/competences.js`: `carriersOf` over the used blocks; check `owed`, `coveredEarlier`, the gradebook's "not assessed" and the coverage per legal competence against the scenarios; `missingOf` (design 6)
- [x] 5.3 `exam/plan.js`, `exam/forecast.js`, `exam/planned-setup.js`: the panel, what is not planned yet, graded work, test slides and the words on a lesson that holds a page of a block the class does not use
- [x] 5.4 The blocks told to a student (`curriculum`) leave out what the class does not use
- [x] 5.5 Unit tests with one fixture (a line that takes `Podman` and leaves `Docker` out, a class that follows it, a class on `Standard`) run through every reader noted in 1.2: the scenarios of `subject-blocks`, "A class is taught only the blocks it uses", "A competence that no used block covers is told as missing" and "A need for a block that is not used is told"

## 6. The board

- [x] 6.1 `exam/class-board.js`: per subject the offered blocks the layer does not take, per block `offered` and `used`, the marks of blocks left out, the missing competences, the needs left open; for the school's standard the tray for reading
- [x] 6.2 `exam/client/class-curriculum.js`: the tray as the last cell of a subject's row, its bricks, "Block anbieten"; dragging into a semester and back, and the same by keyboard (`brick-keys.js`)
- [x] 6.3 The mark of a block left out in the school's place; a taken block says that it is not in the school's standard
- [x] 6.4 The sheet of a block: standard or offered, used or not, "Nehmen", "Zurückgeben", "Weglassen", "Wieder unterrichten", the needs left open; for an admin into and out of the standard with the confirmation that names lines and classes
- [x] 6.5 The row of competences marks what is missing; the sheet of a subject lists it with the blocks that would cover it; the announcements with Undo, and the one that cuts a class loose
- [x] 6.6 Translations for every new text in both language files, with the same keys
- [x] 6.7 UI pass with the skill `impeccable` on the tray, the mark and the missing state, in the light and the dark scheme and at 390 px; measure the changed layout headless in Firefox as well
- [x] 6.8 Browser checks for the scenarios of `class-curriculum`, "The board offers blocks at the side and marks what is left out"

## 7. The curriculum's pages

- [x] 7.1 First page: the row of offered blocks, "Block anbieten" for every teacher, what the line chosen takes and leaves, into the standard for an admin; the statement of what is missing with the blocks left out or not taken
- [x] 7.2 Page of a grade: the offered blocks of the grade set apart and filled like any block, with the controls of 4.1 for every teacher; the blocks of the school's standard as today
- [x] 7.3 Browser checks for the scenarios of `curriculum-grades` (the two modified requirements); keep the look of the pages as it is

## 8. MCP

- [x] 8.1 `get_curriculum` and `get_class_curriculum`: `offered`, `used`, the place a line takes a block in, the offered blocks not taken, `missing`, the needs left open
- [x] 8.2 `create_block`, `update_block` (with `offered` and `confirm`), `delete_block`; `use` on `set_line_block` and `set_class_block` with its answer
- [x] 8.3 The whole write of a curriculum with `offered`, for an admin and for a teacher
- [x] 8.4 Descriptions, the server's instructions (tools that change data, tools that cannot be undone), the `/ai` page; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools`
- [x] 8.5 Check the core skills under `skills/` for a text that says that only an admin adds a block, and fit it

## 9. Docs and check

- [x] 9.1 `AI/use-cases/`: UC-F3 and UC-T3 ("Today" and "Missing"), the README's layers and "Where the instance differs today", `gaps.md` (gaps 1 and 3)
- [x] 9.2 `AI/architecture.md`: offered blocks, what a line takes and leaves, `placesOf` as the place where use is decided
- [x] 9.3 Run the unit tests and the browser groups of the curriculum, the board and the lesson log; ask Gerald before a full `npm test`, naming the changes since the last full run
- [x] 9.4 `openspec validate subject-blocks --strict`

## 10. Rollout

- [x] 10.1 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [x] 10.2 On htl.dev, over MCP: read `WMC` and the board of one class and compare with before the deploy (same blocks, nothing offered, nothing missing that was not told before)
