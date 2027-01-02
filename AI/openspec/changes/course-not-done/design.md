## Context

See `proposal.md` for why. What the design rests on, as the code stands after `block-page-offers`:

- **"Done earlier"** is `course_done_earlier (course_id, path | setup_id, by, at)` (migration 065), read through `doneEarlier(db, courseId)` in `exam/planned-setup.js`. Its readers: the panel (`isEarlier`, `earlierIn`, `unplannedIn` in `exam/client/plan.js`), the lesson plan that shows through (`layForecast(..., { earlier })` in `exam/forecast.js`, called from `exam/plan.js`), test slides (`exam/plan.js`, `earlier.has(path)`), graded work on taking over, `heldUntil` in `exam/class-board.js` (a page done earlier **counts as held**, for the board and for `compareLine` in `exam/takeover.js`), `coveredEarlier` in `exam/competences.js` (its competences **count as covered**, and as assessed in the coverage of the legal competence), `exam/references.js` (a corrected path), Undo through `withDoneEarlierChange`.
- **A page the line does not use** (`block-page-offers`) is decided in `itemUseOf` and reaches a course through `courseScope` (`exam/course-scope.js`): `paths`/`setupIds`/`itemIds` hold only what is used, `unusedItems` the rest. It is out of every count, but an entry of a lesson plan that names it still shows through, and the choice is the line's: for one class it is a change of its own and cuts the class loose (`withLineChange`).
- What a course **owes** reads neither: it is what the blocks of the course's line cover (`curriculum-lines`).
- The panel beside a lesson plan already words every offer ("Angebot", `ForecastView.unusedOf`); the lesson log's panel words only what the line does not use and shows an offer taken as any page.

So the new mark is "Done earlier" in planning and "not used" in counting, and it must be neither in what it says about the class.

## Goals / Non-Goals

**Goals:**

- One page less for one course without `withLineChange`, so the class keeps following its line.
- No reader left that takes "not done" for "held" or "covered": the two marks are kept apart in storage, so a reader that was missed counts nothing instead of the wrong thing.
- No change for an instance that sets no mark: the migration writes no row, every answer is as before (apart from the word on offers taken).

**Non-Goals:**

- A mark on a block. If leaving something out changes which competences are covered, it is a block, and that is the line's or the class's choice (`gaps.md`, "Vertiefungen").
- Any change to what a course owes, to what is missing, to the line.
- The two classes side by side (UC-M3, second point), the forecast of coverage (UC-M5).
- A lesson plan of its own for the slower class: the shared lesson plan stays, the mark makes its entries fall out for one course.

## Decisions

### 1. A table of its own, shaped as 065

```sql
CREATE TABLE course_not_done (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  path TEXT CHECK (path IS NULL OR path <> ''),
  setup_id INTEGER,
  by TEXT, at TEXT NOT NULL,
  CHECK ((path IS NULL) <> (setup_id IS NULL)),
  UNIQUE (course_id, path), UNIQUE (course_id, setup_id)
);
```

with the triggers of 065 and 066: fixed in a closed school year, cleared when the course is given another curriculum. Migration `072-course-not-done.sql`.

*Alternative:* a column `kind` on `course_done_earlier`. It would give "one mark per page" for free. Rejected: `heldUntil` and `exam/references.js` read that table with SQL of their own, and every reader that is not fitted would count a page not done as held. With two tables a missed reader errs to the harmless side.

"One mark per page" is then the server's: the write that sets one deletes the other in the same savepoint. No trigger, because Undo restores both tables row by row and would trip over it.

### 2. One module speaks for both marks

`exam/planned-setup.js` gets `notDone(db, courseId)` beside `doneEarlier` (same shape: `paths`, `setups`, `is(entry)`, `any`), `notDoneView`, and `setNotDone(db, course, { items, done }, ...)` built like `setDoneEarlier` without `blockId`. `withDoneEarlierChange` becomes a change over both tables (snapshot and restore both, conflict check over both), used by both writes, so one Undo takes back "marked as not done, done earlier taken away".

Refusals of `setNotDone`: as `setDoneEarlier` (closed year, no curriculum, graded work created already), and an item that `courseScope` does not hold among what is used, with the words of `block-page-offers` when it is in `unusedItems`.

### 3. In planning: wherever `earlier` is asked, "or not done" is asked

A small helper answers "does this course skip this entry": `doneEarlier(...).is(entry) || notDone(...).is(entry)`. It is passed where the plan passes `earlier` today: `layForecast` (entries left out, a lesson of nothing else takes no open lesson), the test slides (`testRequired: false`), taking over, the refusal when graded work is created by hand (`createFromPanel`; the words say that the page is marked as not done). The panel's `unplannedIn` skips both. The students' read goes through the same `layForecast` and carries no field of the mark.

"Done earlier as a whole" (`earlierIn`) asks the items that are used and not marked as not done; with none left it is `none`, so a block whose every page is not done does not read as done earlier.

### 4. In counting: out of "held" on both sides, by the class

`heldUntil` answers `notDone: { paths, setups }` beside `paths` and `setups`: what a course of the cohort marks, with the course's school year. The held filling (`subjectOf` in `exam/class-board.js`) and `compareLine` drop from a block's items those that are in `notDone` and not in `held`, so a lesson that holds the page, and "done earlier" in another year's course, win over the mark. A block whose items are all dropped has no filling, as a block without a used page has none (`block-page-offers`, design 5). "Begun" (`heldItemsOf(..., { every: true })`) is untouched.

The board's answer carries per block `notDone: [{ path | setupId, title, year }]`; the block's sheet words it. The comparison answers a list `notDone` beside `open`, `heldAlready` and `notTaught`.

The key date is not applied to the mark (it has `at`, but "done earlier" ignores the date too): the mark says what the course does with the page in its year, not when that was decided.

*Alternative considered for the comparison:* count a page not done as not held, so that a block becomes open through it for the new teacher. Rejected: the spec of the comparison reads held "as the board of a class reads them", and a block open forever because of a deepening nobody wanted is noise. Naming the page tells the new teacher the same thing.

### 5. Competences: nothing is covered, nothing is owed less

`coveredEarlier` keeps reading `doneEarlier` alone for what is covered. For what stands in the way (`now`), an item not done is skipped as an unused one is: the course will not assess through it. Nothing else in `exam/competences.js` and `exam/gradebook.js` changes; a competence only a page not done would have assessed stays "not assessed", which is true.

### 6. The panel: the second mark sits with the first

In the unfolded item of the panel the box "Früher erledigt" stands today (`earlierToggle`). The second box stands beside it; ticking one unticks the other (the server does it, the client redraws). The block's head gets no second toggle. A marked item is drawn in place with its word, in the set-apart look the panel has for what does not count, and is told from "weggelassen" (the line's) and "früher erledigt" by its words: working texts "Absichtlich nicht gemacht" (the box) and "absichtlich nicht gemacht" (the word on the item), in both language files. The help text of the panel gets one paragraph that sets the three apart: done earlier (the class had it), not done on purpose (only this course, the class keeps its line), left out (the line's choice, made in the curriculum).

The UI work is done with the skill `impeccable`, in the look the panel has, in both schemes, at 390 px, and measured headless in Firefox as well.

### 7. The word on an offer taken

`PlanView.unusedWords("offer")` exists for the panel beside a lesson plan. The lesson log's panel calls it for an item with `offered === true` that `unusedOf` does not name; such an item keeps the look of an item that counts and gets the word only. The curriculum the panel loads carries `offered` per item already (`getCurriculum`). `get_lesson_log` passes it on.

### 8. MCP

`set_not_done` in `exam/mcp-tools/planning.js` beside `set_done_earlier`, same schema without `blockId`. `get_lesson_log` answers `notDone` shaped as `doneEarlier` (`pages`, `onlineTests`). `get_class_curriculum` and `compare_class_line` (`exam/mcp-tools/programmes.js`) pass on what decision 4 answers. The server's instructions list the tool among those that change data; it can be undone by calling it with `done: false`, so it is not among those that cannot.

## Risks / Trade-offs

- [Three states on one item - done earlier, not done on purpose, left out by the line - are easy to mix up] → each has its own words and its own place where it is set (two in the lesson log, one in the curriculum), and the help says which is which. The UI pass checks it with a panel that shows all three.
- [A teacher marks the only page that assesses a competence; the gradebook then tells it as not assessed all year] → true and wanted (nothing is struck silently, `gaps.md`); the mark does not warn. If that is missed in use, a hint on marking is a small follow-up.
- [A block reads "gehalten" although one page was not taught] → the sheet of the block names the page; the brick itself has no room for a third number.
- [Two courses of one class and subject (groups), one marks, one holds] → held wins, by decision 4.
- [A reader of `earlier` that was missed still plans the page] → task 1.2 lists every reader before code, and one fixture runs through all of them (task 4.5).
- [The word "Angebot" appears on htl.dev on offers taken without anybody having asked for it there] → it is the only visible change without an action, and the same word the page of the grade shows on the same item.

## Migration Plan

Migration `072-course-not-done.sql`: the table, its indexes and triggers. It writes no row. Rollback is the previous image: older code ignores the table, so marks set meanwhile say nothing and the pages count again as planned matter; no step needed. On htl.dev nothing changes at deploy; the rollout task compares one lesson log and one board before and after.

## Open Questions

None that change what is built. The assumptions Gerald has not confirmed are listed in the hand-over of the proposal: the mark is on pages and online tests only; it is out of "held" on both sides and named, also in the comparison; it is set where "Done earlier" is set and by the same teachers; setting one mark takes the other away; the wording.
