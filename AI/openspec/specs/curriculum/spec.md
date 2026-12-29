# curriculum Specification

## Purpose

Keeps, per subject and grade, the ordered stock of topics a teacher may teach — blocks of pages of the corpus and lines of text — as a record outside any school year, so that the courses that teach it plan their lessons from one list instead of a Markdown file each.

## Requirements

### Requirement: A curriculum is a named record outside the school year

The exam module SHALL hold curricula. A curriculum SHALL have a name of 1 to 80 characters, unique among the curricula whatever its capitalization, and SHALL belong to no school year and no class: closing a school year, deleting a class or deleting a course SHALL leave it as it is. A name that is empty, only whitespace, too long or taken SHALL be refused.

A curriculum SHALL hold blocks in an order. A block SHALL have a title of 1 to 80 characters and SHALL belong to the first or the second semester. A block SHALL hold items in an order. An item SHALL be one of:

- a page: a page of the corpus, stored by its path, with an optional note of up to 200 characters;
- a text: a line of 1 to 200 characters;
- an online test: a title of 1 to 200 characters, unique among the curriculum's online tests whatever its capitalization, and the units it asks about (`planned-assessments`);
- a divider, which separates two topic areas and holds nothing.

A page item's kind (`material-names`) SHALL be read from the page's name and SHALL NOT be stored. A page item whose path names no page of the corpus SHALL be kept and SHALL count as dead. The same page SHALL be allowed in several items.

Every teacher SHALL be able to read and to change every curriculum. A student SHALL be refused.

#### Scenario: A curriculum of two semesters

- **WHEN** a teacher creates the curriculum `WMC 4` with the block `JPA` in the first semester holding the pages `(01) Basics (PRES)` and `(04) Queries (PRES)`, a divider and the page `(01) First JPA (EXE)`, and the block `Kubernetes` in the second semester
- **THEN** the curriculum holds both blocks with their items in that order, and the kinds read `PRES`, `PRES` and `EXE`

#### Scenario: A note on a page

- **WHEN** a teacher gives the item of `(01) Diagrams (TECH)` the note `Crowfoot ERD`
- **THEN** the item is shown as that page with `Crowfoot ERD` beside it

#### Scenario: A name that is taken

- **WHEN** a teacher creates a curriculum named `wmc 4` while `WMC 4` exists
- **THEN** it is refused and no curriculum is created

#### Scenario: A page that was moved

- **WHEN** the folder of `(04) Queries (PRES)` is renamed in the corpus
- **THEN** the item is kept with its stored path and counts as dead until the path is corrected (`corpus-references`)

#### Scenario: The school year is closed

- **WHEN** an admin closes the school year `2026/27`, in which three courses use `WMC 4`
- **THEN** the curriculum is unchanged and can still be edited

#### Scenario: A student asks

- **WHEN** a student asks for the list of curricula or for one of them
- **THEN** the request is refused

#### Scenario: An online test in a block

- **WHEN** a teacher adds the online test `ACID and BASE` to the block `Architecture`
- **THEN** the block holds it after its other items, shown as an online test, and a second one named `acid and base` is refused

### Requirement: Curricula are listed and edited on pages of their own

The module SHALL have a page that lists the curricula by name, each with the number of its items and of the courses of the current school year that use it, and that creates a new one; the page SHALL be reachable from the module's start page and from a course's page. An empty list SHALL lead to creating the first curriculum (`exam-ui-conventions`).

A curriculum's page SHALL have the curriculum's name as its heading, and before its semesters that heading and one row that holds the page's tools (among them creating a lesson plan, which asks for its name when chosen, and deleting the curriculum) and its save status; its list of lesson plans (`lesson-forecast`) SHALL stay on the page. The page SHALL show the blocks under their semesters, each with its items: a page item with its kind, its name as a link to the page and its note; a dead page item marked as dead, not by colour alone, with its stored path; a text item as its text; a divider as a line. On that page a teacher SHALL be able to:

- rename the curriculum in place, in the page's heading: a click on it, or Enter or F2 with the focus on it, SHALL turn it into a field (`planning-bricks`, "A text is shown as text and becomes a field when it is worked on"); Enter or the focus leaving the field SHALL store the name, and Escape SHALL keep the old one. A stored rename SHALL be confirmed beside the name, in words, and SHALL offer Undo, which restores the old name. A refused name SHALL be told beside the field and SHALL keep the field open with what was typed;
- rename a block, whose title is shown as text and becomes a field that saves as it changes when worked on (`planning-bricks`);
- add a block to a semester and move it to the other;
- add an item to a block — a page chosen in the corpus picker, in which several pages can be chosen at once and are added in the picker's order, a text typed into a field, or a divider;
- change an item's note or text; a text item SHALL be shown as text and become a field that saves as it changes when worked on (`planning-bricks`);
- reorder blocks within a semester, and items within and between blocks, by dragging and by keyboard;
- remove an item or a block, which SHALL offer Undo;
- delete the curriculum, in the danger dialog of `exam-ui-conventions`.

Each change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome. Every control SHALL be reachable by keyboard and named for assistive technology; the controls of a block SHALL carry the block's title in their names, and those of an item its title, its kind and its block (`planning-bricks`).

A move by keyboard SHALL keep the focus on what was moved and SHALL be announced to assistive technology without taking the focus: an item with its new place among the items of its block and the block's title, a block with its new place in its semester. A move that is not possible SHALL be announced as such. After an item is removed, the focus SHALL be on the item that followed it, or on the one before it, or on the block's control that adds pages when the block is empty. After a block is removed, the focus SHALL be on the block that followed it, or on the one before it, or on the semester's control for a new block. The focus SHALL NOT fall back to the top of the page.

The dialog that deletes a curriculum SHALL name the curriculum and SHALL list as what is lost: its blocks and items with their numbers; each of its lesson plans (`lesson-forecast`) by name, with their number; and the courses of open school years that use it, by class and subject as far as the reader may see them and by their number otherwise. It SHALL say that those courses have no curriculum and no lesson plan afterwards while their lesson logs stay as they are, and that it cannot be undone. A curriculum without lesson plans and without courses SHALL be asked for in the same dialog, with only its blocks and items listed. The focus SHALL start on Cancel.

Deleting a curriculum SHALL delete its lesson plans with it, SHALL leave the courses that used it without a curriculum and without a lesson plan, and SHALL leave their lesson logs as they are.

#### Scenario: Adding three pages at once

- **WHEN** a teacher opens the corpus picker in the block `JPA`, ticks `(02) In Depth (PRES)`, `(03) Transactions (PRES)` and `(04) Queries (PRES)` and confirms
- **THEN** the block ends with those three items in that order, and they are still there after a reload

#### Scenario: Dragging an item into another block

- **WHEN** a teacher drags `(02) Docker Compose (TECH)` from the block `Docker` to the second place of the block `JPA`
- **THEN** it is the second item of `JPA`, `Docker` no longer holds it, and the save status confirms it

#### Scenario: Reordering by keyboard

- **WHEN** a teacher focuses the item `(04) Queries (PRES)`, the third of five in the block `JPA`, and presses the key that moves it up
- **THEN** the item stands one place earlier, the focus stays on it, and assistive technology is told that `Queries` is now item 2 of 5 in `JPA`

#### Scenario: Removing a block by mistake

- **WHEN** a teacher removes the block `Docker` with its five items and chooses Undo in the notice
- **THEN** the block is back at its place with its five items

#### Scenario: The focus after removing a block

- **WHEN** a teacher removes the block `Docker`, which stands before the block `Kubernetes`, with the keyboard
- **THEN** the focus is on the block `Kubernetes`, and Ctrl+Z brings `Docker` back

#### Scenario: A dead item

- **WHEN** a teacher opens a curriculum one of whose pages no longer exists
- **THEN** that item is marked as dead and shows its stored path, and the other items link to their pages

#### Scenario: Renaming the curriculum

- **WHEN** a teacher clicks the heading `WMC 4`, types `WMC 4 (2026)` and presses Enter
- **THEN** the heading reads `WMC 4 (2026)`, the rename is confirmed beside it with Undo, and choosing Undo brings back `WMC 4`

#### Scenario: A name that is taken

- **WHEN** a teacher renames a curriculum to `wmc 4` while `WMC 4` exists
- **THEN** the rename is refused and told beside the field, the field keeps `wmc 4`, and the curriculum keeps its name

#### Scenario: A text item

- **WHEN** the block `JPA` holds the text item `Repetition before the test` and a teacher opens the curriculum
- **THEN** the item reads as text in full, without a field, until the teacher clicks it or presses Enter or F2 on it

#### Scenario: Deleting a curriculum in use

- **WHEN** a teacher deletes `WMC 4`, which holds the lesson plans `WMC 4` and `WMC 4 – Maier` and which the courses of `4AHIF`, `4BHIF` and `4IHIF` use
- **THEN** a dialog names `WMC 4`, its two lesson plans by name and the three courses, says that it cannot be undone, and has the focus on Cancel
- **WHEN** the teacher confirms it
- **THEN** the curriculum and both lesson plans are gone, the three courses have no curriculum and no lesson plan, and the entries of their lesson logs are unchanged

#### Scenario: Deleting a curriculum nobody uses

- **WHEN** a teacher deletes a curriculum of two blocks and nine items without lesson plans and without courses
- **THEN** the dialog names it with its two blocks and nine items and says that it cannot be undone, and the text mentions no courses

### Requirement: A course uses one curriculum

A course SHALL be able to use one curriculum, or none. Every teacher who may see the course's class (`class-teachers`) SHALL choose it on the course's page among all curricula, and the choice SHALL be saved as it is made. Several courses SHALL be able to use the same curriculum. A course SHALL start without one, and copying a course into the class of the next school year SHALL NOT copy the choice. In a closed school year the choice SHALL be shown and SHALL NOT be changeable (`school-year-change`). Changing a course's curriculum SHALL change nothing in its lesson plan. It SHALL clear the forecast the course chose (`lesson-forecast`), since that forecast belongs to the curriculum it had before.

#### Scenario: Three parallel classes

- **WHEN** the teachers of `4AHIF`, `4BHIF` and `4IHIF` each choose `WMC 4` for their course `WMC`
- **THEN** all three courses use the same curriculum, and an item added to it is offered in all three plans

#### Scenario: Another curriculum

- **WHEN** the course `WMC` of `4BHIF` uses `WMC 4` with its forecast `WMC 4 – Maier`, and a teacher chooses `WMC 5` for it
- **THEN** the course uses `WMC 5` and no forecast, and its plan's entries are unchanged

#### Scenario: The next year's course

- **WHEN** an admin creates `5BHIF 2027/28` with the course `WMC` of `4BHIF 2026/27` ticked for copying
- **THEN** the new course has no curriculum

#### Scenario: A class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin sends a curriculum for its course `WMC`
- **THEN** the course is answered as not found

### Requirement: A block tells what it holds and adds in one line

On a curriculum's page, the head of each block SHALL tell how many pages of each kind and how many texts the block holds, each count with the kind's letters or the word for texts, in the kind's colour (`planning-bricks`); a kind the block does not hold SHALL NOT be listed, and an empty block SHALL say that it is empty. The counts SHALL follow every change of the block without a reload.

The controls that add to a block SHALL stand in one quiet row at the block's foot: "Add pages", which opens the corpus picker, SHALL be the row's one emphasised action; "Add a text" and "Add a divider" SHALL stand beside it without emphasis. "Add a text" SHALL open its field on demand, in the row's place, with the focus in it; the field SHALL store on Enter and when the focus leaves it, SHALL store nothing for text that is only whitespace, and Escape SHALL close it without storing, the focus going back to "Add a text". No field SHALL stand open at rest in a block's foot. The semester's control for a new block SHALL be one quiet row at the semester's foot that opens its field on demand in the same way. On a phone's width the rows SHALL wrap without the page scrolling sideways.

#### Scenario: The block JPA

- **WHEN** the block `JPA` holds three PRES pages, two EXE pages, one TECH page and one text
- **THEN** its head reads the counts 3 PRES, 2 EXE, 1 TECH and 1 text, each in its colour with its letters or word

#### Scenario: An item dragged in

- **WHEN** a teacher drags the TECH page `Docker Compose` from the block `Docker` into `JPA`
- **THEN** the head of `JPA` counts 2 TECH and that of `Docker` one TECH less, without a reload

#### Scenario: An empty block

- **WHEN** a teacher adds the block `Security` and it holds nothing yet
- **THEN** its head says that it is empty, and its foot offers pages, a text and a divider in one row, pages emphasised

#### Scenario: A text added on demand

- **WHEN** a teacher chooses "Add a text" in the foot of `JPA`, types `Repetition` and presses Enter
- **THEN** `JPA` ends with the text item `Repetition`, and the field is open again, empty, with the focus in it

#### Scenario: A foot at rest

- **WHEN** a teacher opens a curriculum of eight blocks
- **THEN** no block's foot shows an open field, and each foot is one row

### Requirement: Pages that are gone are counted and repaired on the curriculum's page

A block whose items name pages that no longer exist SHALL say in its head how many are gone, in words and set apart from the counts of the kinds, folded or not. When a curriculum holds such items, one line above its semesters SHALL say how many there are, SHALL lead to the first of them, and SHALL link to the references page (`corpus-references`), where a moved page is repaired in every place at once. Without such items neither SHALL be shown.

A dead item's brick SHALL offer "Choose another page", which opens the corpus picker for one page. The chosen page SHALL take the dead one's place in that item only: the item SHALL keep its place and its note, and its settings as planned graded work (`planned-assessments`) when the new page is graded work of the same type. Lesson plans and lesson logs SHALL NOT be changed by it. It SHALL offer Undo. The counts and the line SHALL follow every change without a reload, and after a repair the focus SHALL be on the repaired brick.

#### Scenario: Three pages are gone

- **WHEN** two items of `JPA` and one of `Docker` name pages that no longer exist
- **THEN** the head of `JPA` says that 2 are gone and that of `Docker` that 1 is, and the line above the semesters says that 3 are gone, leads to the first in `JPA` and links to the references page

#### Scenario: Another page

- **WHEN** a teacher chooses "Choose another page" on the dead item with the note `Crowfoot ERD` and picks `(01) ER Diagrams (TECH)`
- **THEN** the item shows that page at the same place with `Crowfoot ERD`, the counts are one less, and Undo brings the dead item back

#### Scenario: The last one is repaired

- **WHEN** a teacher repairs the only dead item of a curriculum
- **THEN** the line above the semesters is gone

### Requirement: The list of curricula shows lesson plans and pages that are gone

The page that lists the curricula SHALL show for each its number of lesson plans (`lesson-forecast`) and, when there are any, how many of its items name a page that no longer exists, in words and not by colour alone.

#### Scenario: Two curricula

- **WHEN** `WMC 4` has two lesson plans and three items whose pages are gone, and `POSE 3` has no lesson plan and no such item
- **THEN** the list shows 2 lesson plans and 3 pages gone for `WMC 4`, and 0 lesson plans and nothing about pages for `POSE 3`

### Requirement: Blocks fold to their head

On a curriculum's page each block SHALL fold to its title and its counts and unfold again, and each semester SHALL offer to fold all its blocks at once, or to unfold them when all are folded. Which blocks are folded SHALL be remembered in that browser, per curriculum; blocks SHALL start unfolded, a new one too. Folding SHALL change nothing in the curriculum and SHALL be told to assistive technology as a state of the block.

A folded block SHALL be renamed, moved, reordered and removed as an unfolded one, by pointer and by keyboard. An item dropped on a folded block's head SHALL become the block's last item, and the block SHALL stay folded with its counts changed. A block SHALL unfold when the page leads to one of its items.

#### Scenario: Reordering eight blocks

- **WHEN** a teacher folds all eight blocks of the first semester and drags `Docker` before `JPA`
- **THEN** the eight heads stand below each other while dragging, `Docker` stands before `JPA` with its items, and every block is still folded after a reload

#### Scenario: Dropped on a folded block

- **WHEN** a teacher drags an EXE page from `Docker` onto the head of the folded block `JPA`, which holds two
- **THEN** it is the last item of `JPA`, and its head counts 3 EXE

#### Scenario: Led to a page that is gone

- **WHEN** the first item whose page is gone lies in a folded block and the teacher follows the line above the semesters
- **THEN** that block unfolds and the item has the focus

### Requirement: An empty curriculum leads on

A curriculum without blocks SHALL say in words that it starts with a block, such as a topic area, and that pages are then added to it, and that an assistant can write a curriculum over MCP. For it alone the first semester's field for a new block SHALL stand open when the page opens, with the focus in it. After the first block is added, the focus SHALL be on that block's "Add pages".

#### Scenario: Just created

- **WHEN** a teacher creates the curriculum `WMC 5` and its page opens
- **THEN** the page names the first step and the focus is in the first semester's field for a new block
- **WHEN** the teacher types `Angular` and presses Enter
- **THEN** the block `Angular` exists and the focus is on its "Add pages"

#### Scenario: A curriculum with blocks

- **WHEN** a teacher opens a curriculum that has a block
- **THEN** no field stands open and the first step is not explained

### Requirement: A student is told the blocks their course's material reaches

A student of a course that uses a curriculum SHALL be told, through the reader's sidebar (`reader-topic-tabs`), the title of each block of that curriculum that holds a page of the course's students' lesson log, and which of these pages belong to it. A student SHALL be told nothing else of a curriculum: no block without such a page, no item the students' lesson log does not show, no note, no online test, no semester, not the curriculum's name and no curriculum of a course that is not theirs. The pages that list and show curricula SHALL stay refused to students.

#### Scenario: Two of seven blocks

- **WHEN** the lesson log and the lesson plan of `WMC` of `4AHIF` name pages of the blocks `Web` and `JPA` of `WMC 4`, which has seven blocks
- **THEN** a student of `4AHIF` is told the titles `Web` and `JPA` with these pages, and nothing of the other five blocks

#### Scenario: The rest of a block

- **WHEN** the block `JPA` holds 21 pages and the course's lesson log and lesson plan name four of them
- **THEN** the student is told these four, and not that there are seventeen more

#### Scenario: The curriculum's page

- **WHEN** that student asks for the page or the data of the curriculum `WMC 4`
- **THEN** the request is refused

### Requirement: The curriculum's page lists and edits its competences

A curriculum's page SHALL show its competences (`competences`) in a section of their own before the semesters, as a ruled list in their order: each with its number, its name and its semester (first, second, or whole year). The section SHALL fold to its heading with the number of competences and SHALL remember that in the browser, per curriculum, as blocks do. On that page a teacher SHALL be able to:

- add a competence through one quiet row at the list's foot that opens its field on demand, stores on Enter and when the focus leaves it, and stays open for the next one;
- rename a competence in place, its name being shown as text and becoming a field when worked on (`planning-bricks`);
- change its semester and its description, the description in a field that opens at the competence and saves as it changes;
- reorder the competences by dragging and by keyboard, with the announcements of a moved item;
- remove a competence, which SHALL say how many ticks go with it and SHALL offer Undo, which restores the competence at its place with every tick it had, on pages, online tests, columns and results.

Each change SHALL be saved as it is made, with the page's save status telling the outcome. A refused name SHALL be told beside the field and SHALL keep the field open with what was typed.

A competence's description SHALL be shown on mouse-over and on keyboard focus, wherever the page shows the competence: at its name in the list and at its number in the head of the tick columns. It SHALL be shown together with the competence's name and semester, SHALL be reachable on a touch screen by a tap, SHALL be readable by assistive technology as the competence's description, and SHALL be dismissed by Escape and by moving on. A competence without a description SHALL show its name and semester alone.

A curriculum without competences SHALL show the section with its heading, one sentence that says what competences are for and that an assistant can enter them from the official curriculum over MCP, and the row that adds the first one. The dialog that deletes a curriculum SHALL also list the number of its competences among what is lost.

#### Scenario: Reading a description

- **WHEN** a teacher moves the pointer over the number 2 in the head of the tick columns of `WMC 4`
- **THEN** the name `Verteilte Systeme entwerfen und implementieren`, its semester and the Lehrplan's sentence are shown, and they go away when the pointer leaves

#### Scenario: By keyboard

- **WHEN** a teacher moves the focus to the name of competence 2 in the list
- **THEN** the same description is shown, and Escape hides it while the focus stays

#### Scenario: Adding two competences

- **WHEN** a teacher chooses "Add a competence", types `Backends implementieren`, presses Enter, types `Webbenutzerschnittstellen entwickeln` and presses Enter
- **THEN** the list ends with these two in that order, each in the first semester, and the field is open again, empty

#### Scenario: Removing by mistake

- **WHEN** a teacher removes competence 2, which is ticked on nine pages and one column, and chooses Undo
- **THEN** the notice had named the ten ticks, and competence 2 is back at its place with all ten

#### Scenario: A curriculum without competences

- **WHEN** a teacher opens a curriculum that holds none
- **THEN** the section says what competences are for and offers to add the first, and no tick column is shown anywhere on the page

### Requirement: The ticks stand beside the bricks

While a curriculum holds competences, its page SHALL show one narrow column per competence beside the items, at the same place in every block, in the competences' order, with a rule between the competences of the first semester, of the second and of the whole year. The columns SHALL have one head that carries each competence's number and stays in view while the page scrolls (`planning-bricks`). Beside every page item each column SHALL hold a tick box; beside a text item and a divider the columns SHALL be empty. Beside an online test, a derived competence (`competences`) SHALL be shown as a tick that cannot be changed, told apart from a teacher's own tick by its shape and not by colour alone, with the words that it comes from the presentations and technology sheets of the test's units.

A tick SHALL be saved as it changes, without a reload and without a save button, and the same page in another item SHALL follow at once. Ticking SHALL NOT pick up a brick, and the tick boxes SHALL NOT be part of what a brick is dragged by. The head of a block SHALL show, in each column, how many of the block's items carry that competence, and nothing where none does; a folded block SHALL show these counts alone. In the head of the columns, a competence that no graded work of the curriculum carries (`planned-assessments`) SHALL carry a mark, with words on mouse-over and focus that say so.

The tick boxes of the page SHALL be one stop for the Tab key. Within them the arrow keys SHALL move to the next tick box in that direction, skipping rows without boxes, Home and End SHALL move to the first and the last competence of the row, and Space SHALL tick and untick. Each box SHALL be named for assistive technology by its competence's number and name and its item's title, and SHALL say whether it is derived.

Where the page is too narrow to show the columns beside the bricks, each page item and online test SHALL show the number of its competences instead, as a control that opens the list of the curriculum's competences with a tick box each. The page SHALL NOT scroll sideways.

#### Scenario: Ticking a presentation

- **WHEN** a teacher ticks the columns 1 and 2 beside `(01) Basics (PRES)` in the block `JPA`
- **THEN** both are saved, the status confirms it, and the head of `JPA` counts one more in each of the two columns

#### Scenario: A homework and a test

- **WHEN** a teacher ticks column 3 beside `(02) CDI (HW)` and beside `(03) Test 1 (MTST)`
- **THEN** both carry competence 3, and the mark that no graded work carries it is gone from the head of column 3

#### Scenario: An online test

- **WHEN** the online test `ACID and BASE` derives the competences 1 and 2 from its presentation
- **THEN** its columns 1 and 2 show derived ticks that cannot be changed, and its columns 3 and 4 show empty boxes that can be ticked

#### Scenario: Arrow keys

- **WHEN** the focus is on the box of column 2 beside the first page of a block whose second item is a text and whose third is a page, and the teacher presses the down arrow
- **THEN** the focus is on the box of column 2 beside the third item

#### Scenario: A folded block

- **WHEN** a teacher folds the block `JPA`, of whose items five carry competence 1 and two carry competence 2
- **THEN** its head shows 5 in column 1, 2 in column 2 and nothing in the others

#### Scenario: Dragging still works

- **WHEN** a teacher drags the brick of `(02) Docker Compose (TECH)`, which carries competence 2, into the block `JPA`
- **THEN** it stands in `JPA` with its tick, and the counts of both blocks follow

#### Scenario: A narrow window

- **WHEN** the curriculum's page is shown 400 pixels wide and `(01) Basics (PRES)` carries two competences
- **THEN** the brick shows that it carries 2, the control opens the four competences with two of them ticked, and the page does not scroll sideways
