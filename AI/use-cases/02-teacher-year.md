# A teacher's year (happy path)

The teacher (LK) teaches a subject in a class and follows the subject's plan.

## UC-T1: Take the FV's plan and change small things

**Today**
- A class follows the subject's default line, or the line its teacher chooses for it in the sheet of the subject on the class's board; the lines of the class's teachers are proposed first.
- A teacher with several classes copies the line, changes the copy once, and lets the classes follow it. A new teacher copies a colleague's line to start from.
- A small change for one class alone - a block in another semester or grade, a KK reworded, removed or added, what a block covers - is made on the board of the class by the teacher the timetable names for the subject. The first one cuts the class loose: it holds a copy of the line from then on ("eigene Planung seit ..., kopiert von ..."), told at once and with Undo. The way back to a line names what is lost.

**Missing**
- A class that was cut loose no longer gets the line's improvements; bringing it up to date is by hand or by an assistant over MCP (UC-M1).

## UC-T2: Plan the year as a grid

**Wants:** a grid for the starting semester that uses the blocks the plan proposes for it.

**Today**
- A lesson plan belongs to a curriculum and a grade: a row of lessons per semester, filled by choosing from the curriculum's blocks and items. Several per curriculum; copied, renamed, deleted; every teacher.
- A course chooses one lesson plan. It shows through in the course's lesson log where nothing is entered, moves with the class's pace, and says whether it fits the year and how far the class is from it. With a course chosen, the lesson plan's page shows that course's dates.

**Missing**
- **A lesson plan does not know the class's layer.** It is built on the blocks of a grade of the curriculum; a class that moved a block into that grade, or a template with another order, needs another lesson plan, made by hand. Nothing proposes a lesson plan from the blocks the board places in a semester.
- To check: what a lesson plan offers when the class's blocks of the grade differ from the school's.

## UC-T3: Blocks of one's own (Podman instead of Docker)

**Wants:** design a block of one's own, and connect it to GKs and KKs, with changes where needed.

**Today**
- Blocks belong to the curriculum, for the school and every class. A block of the school's standard is an admin's to add, rename and remove, on the page of the grade (`/exam/curricula/<id>/grades/<n>`): the title is changed in place. Renaming `Docker` renames it for every class.
- A block of one's own is an **offered block** (`subject-blocks`): every teacher adds `Podman` as an offer, fills it, and says in the line which KKs it covers. On the board the line's owner - or, for one class, the teacher of the subject there - takes `Podman` out of the subject's tray into a semester (drag, Alt+arrow, or "Nehmen" in the sheet) and leaves `Docker` out ("Weglassen" in its sheet; a mark stays in the school's place). A block that is not used is taught to no course of that line or class: not in the lesson log's panel, no graded work, its KKs not owed. A KK that only unused blocks cover is told as missing, on the board, in the subject's sheet and on the curriculum's first page; nothing is refused.
- A block says in a line which KKs it covers (`curriculum-lines`): on the page of the grade under its head, and in its sheet on the board. Only what a block covers can be ticked on its pages and online tests.

**Missing**
- ~~No block outside the school's standard~~ Done with `subject-blocks` (2027-01-01): see above.
- **Nothing holds a line to covering what it leaves out.** A missing KK is told and stays the teacher's to close (cover it by another block, or strike it); no step leads from "fehlt" to the blocks that could take it over.
- Done (`curriculum-lines`): a KK is entered at a block, in the block's sheet on the board, and the block covers it at once.
- Within a block the same choice exists for single pages since `block-page-offers` (UC-T4): a line leaves a page of the standard out or takes an offered one, without the block becoming another block.

## UC-T4: Put slide sets on the blocks

**Today**
- On the page of the grade every teacher adds pages of the corpus to a block (also text lines, online tests, dividers), moves and removes them, and ticks the KKs each page covers.
- A page or an online test stands in a block as **part of the standard** or as an **offer** (`block-page-offers`, 2027-01-02). Every teacher adds their own slides to a shared block with "Als Angebot hinzufügen" (another style, a Lernstrecke) and turns an item into an offer or into part of the standard, with Undo. What existed before is part of the standard.
- **The line chooses.** A line's owner takes an offer ("Nehmen", back with "Zurückgeben") and leaves a page of the standard out ("Weglassen", back with "Wieder verwenden") on the page of the grade; the teacher of the subject in a class does the same for the class, which cuts it loose after a step that says so. An offer added while the page shows one's own line is taken by that line at once. Over MCP: `set_line_pages`, `set_class_pages`.
- **Only what the line uses counts for a course:** as not planned yet in the lesson log's panel, in the denominator of "held" on the class's board, in the comparison of a takeover, for planned graded work and for the hint to test a slide. A page the line does not use stays in the panel in its block, set apart and worded ("Angebot, nicht genommen", "weggelassen"), and can still be dragged into a lesson; the panel only shows it, the choice is made on the page of the grade.

**Missing**
- ~~A block holds offers, but every page in it counts as planned matter~~ Done with `block-page-offers` (2027-01-02): see above.
- ~~A course cannot choose for itself alone~~ A course leaves a page or an online test out for itself with the mark "Absichtlich nicht gemacht" in its lesson log (`course-not-done`, 2027-01-02, UC-M3), without its class being planned for itself. Taking an offer stays the line's choice (or the class's own copy's).

## UC-T5: See what is missing and what still has to be assessed

**Today**
- Curriculum, a grade: pages that are gone, presentations still to assess, GKs whose coverage is derived from the ticks.
- Board of a class with a key date: per block what was held and what was assessed by that day; per GK a state (held, begun, open, assessed).
- Gradebook: which KKs each column assesses, and per student the KKs not assessed yet. A course owes the KKs of the blocks its class teaches in its grade, without those the class struck.
- Lesson log: a warning for a coming lesson that is not prepared; planned graded work that is still missing. "Not planned yet" counts only the pages and online tests the course's line uses (`block-page-offers`): a colleague's offer nobody took and a page the line leaves out are no debt. Neither is a page the course marked as not done on purpose (`course-not-done`); a KK only that page would have assessed stays told as not assessed, on purpose: nothing is struck silently.
- Board of a class: a page not done on purpose is out of both numbers of "held", and the block's sheet names it with its school year.
- **The forecast per GK** (`coverage-forecast`, 2027-01-02): the subject's sheet on the class's board names the GKs not taught any more this year with the reason per block, those still to assess, those open because the course chose no lesson plan, and those open from earlier years. The lesson log shows a notice only when a GK is not taught any more, with the names and reasons in a box, and follows every change.

**Missing**
- **No one list.** "What is missing" is told in four places with four meanings (no material, not planned, not held, not assessed). The teacher's question is one: what do I still have to do in this class in this subject.
- A GK with no KK, and a KK no block carries, are told only on the curriculum's pages, not where the teacher plans.

## UC-T6: Hold lessons and mark progress

**Today**
- In the lesson log an entry is marked as held; one reached part-way continues in the next lesson; everything from a lesson on can be shifted. The board's filling and the distance to the lesson plan follow from it.

**Missing**
- Nothing known. To check with the other use cases: whether marking is reachable from the page the teacher is on when the lesson ends.
