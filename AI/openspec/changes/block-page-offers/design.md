## Context

See `proposal.md` for why. What the design rests on:

- `subject-blocks` decides the use of a **block** in one place: `placesOf` (`exam/class-curriculum.js`) answers `offered`, `taken`, `left` and `used = offered ? taken : !left`, stored as `curriculum_block.offered`, a `line_block` row (taken, with its place) and a `line_block_left` row. Everything downstream reads `usedPlacesOf` or `courseScope` (`exam/course-scope.js`).
- A **page** of a block counts today in these places, each over every page item and online test of the block: the lesson log's panel (`unplannedIn` in `exam/client/plan.js`, against `plan.doneEarlier` and the lessons' entries), the held filling of the board and the comparison of a takeover (`heldItemsOf` and `heldUntil` in `exam/class-board.js`), graded work from planning and test slides (`exam/plan.js`, `exam/planned-setup.js`, through `courseScope.itemIds`/`paths`/`setupIds`), "covered earlier" and the presentations still to assess (`exam/competences.js`, `exam/curriculum.js`).
- What a course **owes** does not read pages at all since `curriculum-lines`: it reads what the blocks of the line cover. This change leaves it alone.
- Records of a line that belong to a page are keyed by the page, not by the item: `competence_page (line_id, ...)` by path, `course_done_earlier` by path or `setup_id`. Item ids do not survive the whole write of a curriculum (`setCurriculum`), block ids do.
- A lesson plan belongs to a curriculum and a grade, not to a line (gap 10 in `AI/use-cases/gaps.md`).

## Goals / Non-Goals

**Goals:**

- One place that decides whether a line uses a page of a block, read by every count named above.
- No change for an instance that holds no offer and leaves no page out: no row written by the migration, every answer as before.
- The same words and the same model as for blocks, so that a teacher who knows "Angebot", "Nehmen" and "Weglassen" from the board meets nothing new.

**Non-Goals:**

- A mark of a course alone ("not done, on purpose"): it comes later and will sit beside "Done earlier", on the course, below this layer.
- A lesson plan that follows a line. A lesson plan's own page counts the standard.
- Offers among text items and dividers.
- Any change to what a block covers, what a course owes and what is missing.

## Decisions

### 1. The unit is a page or an online test in a block

`curriculum_item.offered INTEGER NOT NULL DEFAULT 0 CHECK (offered IN (0, 1))`, with a trigger that refuses 1 on a text item and a divider. The flag is the item's, so it moves with the item and is written with it. Where one block holds the same page twice, the readers treat the page as an offer only when every item of it there is one (the board already counts such a page once).

*Alternative:* a flag per page over the whole curriculum, as ticks are. Rejected: the same homework can be the standard in `CDI` and an extra in `Repetition`.

### 2. A line's choice is one table, keyed by line, block and page

```sql
CREATE TABLE line_item_use (
  line_id  INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  path     TEXT,
  setup_id INTEGER,
  by TEXT, at TEXT NOT NULL,
  CHECK ((path IS NULL) <> (setup_id IS NULL))
);
-- unique per (line_id, block_id, path) and per (line_id, block_id, setup_id)
```

A row means "this line departs from what the item is": it **takes** an offer or **leaves out** a page of the standard. `used = offered ? row exists : no row`. One table instead of the two of `subject-blocks`, because a block's taking needs a place and a page's does not.

The key is the page, not the item id, for the reason in Context: the choice must survive the whole write and "removed and added again". It follows that:

- a row for a page the block no longer holds stays and counts for nothing (as ticks of a removed page do), and holds again when the page comes back;
- `moveItem` into another block moves the rows of that page to the new block, unless the old block still holds the page in another item;
- `exam/references.js` corrects `path` here as it does in `competence_page` and `course_done_earlier`.

*Alternative:* key by item id with `ON DELETE CASCADE`. Rejected: every whole write over MCP would silently drop every line's choices.

### 3. Changing what an item is flips the meaning of the rows, so the rows are dropped

A row means "takes" while the item is an offer and "leaves out" while it is not. When `offered` changes on a page of a block, all `line_item_use` rows of that block and page are deleted in the same transaction (a trigger on `curriculum_item`, as `curriculum_block_into_the_standard` does for blocks). The outcome is what the spec asks: into the standard, takers and everybody else use it; out of the standard, leavers and everybody else do not. Undo restores the flag and the rows together.

Lines of a stretch that ended (`line.closed_at`) must go on using what they used. The trigger therefore turns their state into rows of the opposite meaning instead of deleting: a closed line that used a page of the standard gets a row when the page becomes an offer, and a closed line that had left it out loses its row; the other direction alike. This is the one place where a closed line's rows are written, and it is written by the trigger alone.

Out of the standard answers the lines and the classes planned for themselves that used the page (a reader like `stoppersOf`), without a confirmation step: every teacher can remove the page altogether today, and this is less.

### 4. Use is decided in one function, beside `placesOf`

`itemUseOf(db, curriculumId, lineId)` (in `exam/class-curriculum.js` or a small module beside it) answers, per block, the pages and online tests with `offered`, `used` and `reason` (`left`, `notTaken`). `courseScope` reads it and gains:

- `scope.unusedItems`: what the course's line does not use among the blocks of the course, with the reason;
- `itemIds`, `paths` and `setupIds` hold only what is used, so that graded work, test slides and "covered earlier" follow without a change of their own. A page that is used in one block of the course and not in another counts as used, as `holds` counts a page wherever it stands.

Every reader is then checked once against the spec (task 1.2): `exam/plan.js` (panel data, the refusal when graded work is created, taking over), `exam/planned-setup.js`, `exam/forecast.js`, `exam/competences.js`, `exam/curriculum.js` (block heads, presentations still to assess), `exam/class-board.js`.

The course's line is `lineOfCourse` as today, so a course of an ended year reads the line of its time (`line-takeover`), and a course whose class follows no line reads the school: the standard.

### 5. The board and the comparison count used pages

`heldItemsOf(db, curriculumId, lineId)` leaves out what the line does not use; the caller passes the line that shows the semester (`class-curriculum`, "The board of a class shows each semester by the line that held in it"), and the comparison passes the compared line. A block with no used page has no held filling, as a block without competences has none in the other view. The client only shows the numbers it is sent.

### 6. Writing goes through `withLineChange`

`setLineItemUse(db, lineId, blockId, items, use, ...)` is wrapped like `setLineBlockUse`: for a class that follows a line it cuts the class loose, Undo restores `line_item_use` with the rest, a closed line is refused (`refuseClosedLine`). `copyHeld` copies the rows, `lossOf` names them for the way back.

Adding an offer on the page of a grade takes it for the line shown in the same request, when the session may change that line and it is not a class that still follows one: the server does both in one transaction, and the Undo of the add takes both back.

### 7. The panel shows, the page of a grade changes

The lesson log's panel gets `used`/`reason` per item from the server and shows an unused item in place, dimmed and with the words of the board (`exam.board.offer`, `notTaken`, `leftOut`); `unplannedIn` skips it. It gets no control: the choice is the line's, many classes follow it, and a control in one class's lesson log would cut that class loose by a click meant for something smaller. It links to the page of the grade with the line chosen.

The page of a grade already has the line chooser and shows ticks per line (`exam/client/curriculum.js`); the controls stand on the item where the ticks stand. The UI work is done with the skill `impeccable`, in the look the curriculum's pages have, and measured in Firefox as well.

### 8. MCP: two tools, and `offered` in the whole write

`set_line_pages` and `set_class_pages` (in `exam/mcp-tools/programmes.js`, beside `set_line_block` and `set_class_block`) take a list, so that an LLM that rebuilds a line does not send forty calls. Items are added over MCP by the whole write alone, which takes `offered` per item; an existing page keeps what it is when the field is left out, matched by block and page.

## Risks / Trade-offs

- [The whole write matches "an existing page" by block and path; a page moved between blocks in one write is new in its block] → it is then part of the standard unless sent with `offered`, and its line choices stay with the old block, counting for nothing. The tool's description says to send `offered`.
- [A teacher makes a page of the standard an offer and every line stops counting it] → no new power (they can remove the page today); the answer names who used it, and Undo is offered.
- [One class that wants a single page less is cut loose from its line] → known and accepted for this change; the course's mark "not done, on purpose" is the answer and stays in the backlog.
- [A lesson plan holds pages a class's line does not use] → they show through as any entry; graded work is not created from them, as for an unused block. The lesson plan's own page counts the standard, so a lesson plan written for `Maier` is told of standard pages `Maier` left out. Accepted until lesson plans follow a line (gap 10).
- [Readers that were missed keep counting every page] → task 1.2 lists every reader before code, and one fixture runs through all of them (task 5.5).

- [A page removed from a block and added again as the other kind] → the rows left behind (decision 2 keeps them through a removal) then mean the opposite: a line that had left the page out now takes the offer. Accepted: it needs a removal, an add as the other kind and a line that had departed, and the page of the grade shows the result at once with its take-back.

## Notes from the apply (tasks 1.2 and 1.3)

**Readers of a block's pages and online tests (1.2).** Used items only: `courseScope` (`itemIds`, `paths`, `setupIds`; the rest in `unusedItems`), `planOf`/`createFromPanel` (`plan.js`), `setDoneEarlier` with a block and the test slides of `planned-setup.js` (through the scope), `openCompetences`/`withTestHints` (`curriculum.js`), "covered earlier" in `competences.js` (through the scope), `heldItemsOf` (`class-board.js`) for the held filling and for `compareLine` (`takeover.js`), `get_lesson_log`/`get_class_curriculum`/`compare_class_line` (through these), the panel and its counts in `client/plan.js`, the block heads and the presentations still to assess in `client/curriculum.js`/`client/slide-groups.js`. All items, each with `offered`/`used`/`reason`: `getCurriculum` (the page of a grade lists everything), `get_curriculum`. All items, unfiltered on purpose: the board's `items` count of a brick (what the block holds), "begun" in `class-board.js` (`heldItemsOf(…, { every: true })`: a class that held an unused page has begun the block), the blocks a line does not use in `compareLine`, `forecast.js` (entries name items of any block; the lesson plan's own page reads `item.offered` in the client and counts the standard), `guide.js` (tabs follow blocks, not items; unchanged).

**What differs from the design as written (1.3).**
- Decision 3 speaks of one item. A page can stand twice in one block, and the whole write (`setCurriculum`) deletes and re-inserts items. So the state belongs to *the page in the block*: the server writes `offered` to every item of that page there (`setItemOffered`, `addItems`, `setCurriculum`, `moveItem`), a page added to a block that already holds it keeps the block's state, and the triggers fire once when that state changes (no other item of the page in the block is still part of the standard) and only while the item stays in its block (`OLD.block_id = NEW.block_id`; a move carries the rows itself).
- `setCurriculum` updates `offered` in place for the items it keeps, before deleting and re-inserting, so the trigger flips the rows once and the rows survive the rewrite; a new online test is keyed by its title there.
- Changing what an item is lives in `setItemOffered` (own function, own Undo through `withCurriculumChange`, which now snapshots the curriculum's `line_item_use` rows), not inside `updateItem`; `PATCH /curriculum-items/:id` routes `offered` to it.
- The lesson log's panel loads the curriculum without the course's line, so it reads `plan.unusedItems` (from `courseScope`) and never `item.used`.
- The page of a grade opened for a course answers `forClass` (`id`, `name`, `follows`, `may`), so the page knows the class whose teacher may take and leave for it (decision 7) without a second request.
- `lossOf` answers `pages` beside `places` and `blocks`; existing expectations of `loses` gained `pages: []`.

## Migration Plan

Migration `071-block-page-offers.sql`: the column, the table, its indexes and triggers. It writes no row. Rollback is the previous image: the column and the table are ignored by older code only if no offer exists, so a rollback after offers were added shows them as pages of the standard again - told in the rollout task, no step needed otherwise. On htl.dev nothing changes at deploy; the rollout task compares one curriculum, one lesson log and one board before and after.
