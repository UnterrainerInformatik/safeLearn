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
- Blocks belong to the curriculum, for the school and every class. Adding, renaming and removing a block is an admin's, on the page of the grade (`/exam/curricula/<id>/grades/<n>`): the title is changed in place. Renaming `Docker` renames it for every class.
- A block says in a line which KKs it covers (`curriculum-lines`): on the page of the grade under its head, and in its sheet on the board. Only what a block covers can be ticked on its pages and online tests.

**Missing**
- **No block outside the school's standard.** Decided (2027-01-01): the FV adds a block for everybody, and a teacher uses it: `Podman` is a block of the subject that a template or a class takes instead of `Docker`. Today a block cannot exist without standing in the school's standard, and neither a template nor a class can take one block and leave another. Decided further: a block nobody placed is offered at the side, and a line that leaves a block must cover its KKs by other blocks; what is not covered is told as missing.
- Done (`curriculum-lines`): a KK is entered at a block, in the block's sheet on the board, and the block covers it at once.

## UC-T4: Put slide sets on the blocks

**Today**
- On the page of the grade every teacher adds pages of the corpus to a block (also text lines, online tests, dividers), moves and removes them, and ticks the KKs each page covers.

**Missing**
- **A block holds offers, but every page in it counts as planned matter.** Decided (2027-01-01): a teacher adds their own slides to a shared block as an offer for everybody (another style, a Lernstrecke), and colleagues need not pull them into their planning. Today nothing tells an offer from what the school expects: every page of a block is listed as not planned yet for every course.

## UC-T5: See what is missing and what still has to be assessed

**Today**
- Curriculum, a grade: pages that are gone, presentations still to assess, GKs whose coverage is derived from the ticks.
- Board of a class with a key date: per block what was held and what was assessed by that day; per GK a state (held, begun, open, assessed).
- Gradebook: which KKs each column assesses, and per student the KKs not assessed yet. A course owes the KKs of the blocks its class teaches in its grade, without those the class struck.
- Lesson log: a warning for a coming lesson that is not prepared; planned graded work that is still missing.

**Missing**
- **No one list.** "What is missing" is told in four places with four meanings (no material, not planned, not held, not assessed). The teacher's question is one: what do I still have to do in this class in this subject.
- A GK with no KK, and a KK no block carries, are told only on the curriculum's pages, not where the teacher plans.

## UC-T6: Hold lessons and mark progress

**Today**
- In the lesson log an entry is marked as held; one reached part-way continues in the next lesson; everything from a lesson on can be shifted. The board's filling and the distance to the lesson plan follow from it.

**Missing**
- Nothing known. To check with the other use cases: whether marking is reachable from the page the teacher is on when the lesson ends.
