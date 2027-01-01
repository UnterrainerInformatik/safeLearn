## Context

See proposal.md for the motivation. What shapes the approach:

- A block is a row of `curriculum_block` with `grade` and `semester`, both required by triggers since migration `066`. The page of a grade is the only place where a block's items are edited, lesson plans belong to a curriculum and a grade, and the order of blocks is `grade, semester, position`.
- A line's place of a block is a row of `line_block (line_id, block_id, grade, semester)`. A row that equals the school's place is refused by two triggers and removed by a third when the school moves the block there. A class's copy is a `line` without a name, so everything a line holds a class's copy holds too, and `withLineChange` (`exam/lines.js`) cuts a class loose before its first own write.
- `placesOf(db, curriculumId, lineId)` (`exam/class-curriculum.js`) is the one function that answers where a layer teaches each block. It is read by `course-scope.js`, `class-board.js`, `competences.js`, `curriculum.js`, `forecast.js`, `plan.js`, `planned-setup.js`, `routes-board.js` and `mcp-tools/programmes.js`.
- What a block covers in a line is `line_block_competence`; `carriersOf` and `owed` in `competences.js` read it. The first page already tells a competence that no block covers.
- The frame of a curriculum (its blocks) is written by admin-only routes in `routes-plan.js` (`addBlock`, `renameBlock`, `moveBlock`, `removeBlock`) and by `setCurriculum` as a whole.

## Goals / Non-Goals

**Goals:**

- One new fact per block (offered or not) and one new fact per line and block (left out), and every consequence derived from `placesOf`.
- No change to stored data at deploy, and no change to what any course is shown until somebody adds an offered block or leaves one out.
- The same code path for a line and for a class's copy.

**Non-Goals:**

- Marks on pages (offers, deepenings), and a course's "not done, on purpose".
- A date on what a class takes or leaves. A change holds for all years of the class, as a moved block does; `line-takeover` takes this up.
- A block that proposes its links to competences to the lines that take it.
- Lesson plans per line. A lesson plan stays a curriculum's and a grade's; a line that leaves `Docker` out chooses or copies a lesson plan without it.

## Decisions

**1. An offered block keeps a grade and a semester: the place it is meant for.**
`curriculum_block` gets `offered INTEGER NOT NULL DEFAULT 0 CHECK (offered IN (0, 1))`. Grade and semester stay required. Gerald's wording was "a block of the subject without a place"; the school indeed does not place it, but the row needs a grade, because the page of a grade is where a block is filled, the lesson plans it can be chosen into belong to a grade, and the tray needs an order. The meant place is also where "Nehmen" puts the block without asking.
Alternative considered: `grade` and `semester` nullable for offered blocks. It would need a new page to fill such a block, a rule for which lesson plans may name its pages, and a null case in every reader of `placesOf`.

**2. Taking is a row of `line_block`; leaving out is a row of a new table `line_block_left`.**
- Taken: `line_block` holds the line's place of an offered block. The two triggers that refuse a place equal to the block's own get `AND offered = 0`: for an offered block the row is the statement "this line teaches it", also in the meant place.
- Left out: `line_block_left (line_id, block_id, by, at)`, primary key `(line_id, block_id)`, both cascading; a trigger refuses a row for an offered block and for a block of another curriculum.
Alternative considered: a column `state` on `line_block`. It would make grade and semester nullable there and mix "where" with "whether"; and a line that moved `Kubernetes` and then leaves it out could not keep its place for the way back.

**3. The two moves of the admin are two triggers, and they give the agreed behaviour by themselves.**
- `offered` 1 → 0 (into the standard): delete the `line_block` rows of the block that equal its grade and semester (the existing rule "a place that equals the school's is not stored"); the other rows stay as departures.
- `offered` 0 → 1 (out of the standard): delete the `line_block_left` rows of the block. The `line_block` rows stay and now mean "taken": a line with a place of its own keeps the block, every other line stops teaching it. This is what was agreed on 2027-01-01.
The route reads, before the write, the lines without a `line_block` row and their followers (`followersOf`) for the confirmation.

**4. `placesOf` answers `offered`, `left` and `used`; its readers ask for what is used.**
Each place gets `offered`, `left`, and `used = offered ? taken : !left`. For an offered block that is not taken, `grade` and `semester` are the meant place and `moved` is false. A helper `usedPlacesOf` returns the places with `used` alone. Every reader listed under Context is changed to it, but for the three that must also see the rest: the board (tray and marks), the curriculum's pages (row of offered blocks, "uses" per line) and the MCP reads. For the school (`lineId` null) `used` is `!offered`.
`courseScope` builds `blockIds` from the used places; the items of a block that is not used fall into `others`, so `scope.otherBlock` already answers "this page belongs to a block the course is not shown", and gets `used: false` and the reason for the lesson's words.

**5. Links and ticks are independent of use.**
`line_block_competence` and the ticks stay when a block is left out or given back, and may be written for a block the line does not use (an owner links `Podman` before taking it). `carriersOf` gets the set of used blocks and ignores the rest; with that `owed`, the gradebook's "not assessed" and the coverage per legal competence follow without a change of their own.
Alternative considered: remove links on leaving out, as removing a link removes ticks today. It would make "teach again" lossy and leave the missing statement nothing to name.

**6. Missing is one function, derived.**
`missingOf(db, curriculumId, lineId)` in `competences.js`: the competences of the line with at least one link and no link to a used block, each with the unused blocks that cover it and `reason` (`left`, `notTaken`). Competences without any link stay in the existing statement "no block covers yet". The first page, the board, the answers of taking and leaving and the MCP reads call it.

**7. Rights sit on the block, not on the route.**
`requireBlockChange(db, who, block)`: an admin always; a teacher when `block.offered` is 1. `addBlock` takes `offered`; from a teacher it must be 1. Setting `offered` is the admin's. `removeBlock` refuses an offered block with `line_block` rows, naming the lines (`lineView`) and, for copies, the classes. `setCurriculum` compares the blocks sent with those stored and applies the same check per block instead of refusing every frame change of a teacher.

**8. Copy, cut loose and the way back carry both tables.**
`copyHeld` copies `line_block_left`; `withLineChange` snapshots it for Undo; `lossOf` adds the blocks the class's copy takes or leaves otherwise than the target line. `line_block` is already copied.

**9. Needs: one more state.**
`needStates(places, needs)` gets, beside "before what it needs" and "same semester", `unused`: the block is used and the needed block is not. It is skipped when the needing block is not used.

**10. The board.**
The tray is a last cell of the subject's row in the grid, so it scrolls with the row and needs no layout of its own; bricks in it reuse the brick of a block with a dashed outline and the word "Angebot". Drag and keyboard reuse `brick-keys.js`: the tray is one more drop target, before the first and after the last semester by keyboard. The mark of a block left out reuses the marker of a moved block without the arrow. The UI pass is done with the skill `impeccable`; the look of the curriculum's pages stays.

**11. MCP.**
`create_block`, `update_block`, `delete_block` are new in the curriculum tools; `set_line_block` and `set_class_block` get `use`. `use` and a place may come in one call. The server's instructions list the new tools, and `delete_block` and `update_block` with `offered` and `confirm` among those that cannot be undone.

## Risks / Trade-offs

- [Any teacher renames or removes a colleague's offered block] → removal is refused while a line or class takes it, and offers Undo otherwise; a rename is visible to everybody at once, as adding a page to a shared block is. FV as a role is a later change.
- [An admin takes a block out of the standard and lines that followed the school lose it] → the confirmation names those lines and classes before anything is stored, and afterwards their competences show as missing; nothing of the block is removed, so "Nehmen" restores it per line.
- [A shared lesson plan names pages of a block a course's line left out] → the entries show through and say that the class does not use the block; no graded work is created from them. The teacher copies the lesson plan and removes them. A lesson plan per line is not built here.
- [A competence covered only by a block left out silently leaves what a course owes] → it is told as missing on the first page, on the board and in the answer to leaving out; the gradebook does not list it, which is the decided meaning of "not owed".
- [A reader of `placesOf` is missed and goes on teaching a block left out] → the readers are listed in the tasks one by one, and a test fixture with one block taken and one left out is run through each of them.
- [The tray widens the board] → it is one cell wide and folds to a count when a subject holds more than a few offers; measured at 390 px and in Firefox.

## Migration Plan

Migration `069-subject-blocks.sql`: add the column, create `line_block_left` with its triggers, replace the two `line_block` triggers, add the two triggers of decision 3. No row is written or changed, so the `report` line says nothing. Rollback: the previous image runs on the migrated database only after the migration is reverted by hand (drop the table and the column); with no offered block and nothing left out that loses nothing.

Deploy: safeLearn first, then merge into secureLectures. Nothing to enter on htl.dev.
