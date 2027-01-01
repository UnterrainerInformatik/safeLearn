# curriculum Specification

## Purpose

Keeps, per subject and grade, the ordered stock of topics a teacher may teach — blocks of pages of the corpus and lines of text — as a record outside any school year, so that the courses that teach it plan their lessons from one list instead of a Markdown file each.

## Requirements

### Requirement: A curriculum is a named record outside the school year

The exam module SHALL hold curricula. A curriculum SHALL have a name of 1 to 80 characters, unique among the curricula whatever its capitalization, and SHALL belong to no school year and no class: closing a school year, deleting a class or deleting a course SHALL leave it as it is. A name that is empty, only whitespace, too long or taken SHALL be refused. A curriculum SHALL also have a full name of at most 120 characters, which MAY be empty (`Web- und Mobile Computing`), shown wherever there is room beside the name.

A curriculum SHALL hold blocks in an order. A block SHALL have a title of 1 to 80 characters and SHALL belong to the first or the second semester. A block SHALL either stand in the school's standard or be **offered** (`subject-blocks`): a block of the subject that the school does not teach and that a line or a class takes. A block SHALL hold items in an order. An item SHALL be one of:

- a page: a page of the corpus, stored by its path, with an optional note of up to 200 characters;
- a text: a line of 1 to 200 characters;
- an online test: a title of 1 to 200 characters, unique among the curriculum's online tests whatever its capitalization, and the units it asks about (`planned-assessments`);
- a divider, which separates two topic areas and holds nothing.

A page item's kind (`material-names`) SHALL be read from the page's name and SHALL NOT be stored. A page item whose path names no page of the corpus SHALL be kept and SHALL count as dead. The same page SHALL be allowed in several items.

Every teacher SHALL be able to read every curriculum. The **frame** of a curriculum SHALL be changed by a session acting as an admin alone: creating and deleting a curriculum, its name and full name, and adding, renaming, removing, moving and reordering the blocks of the school's standard, and whether a block stands in the school's standard or is offered. An offered block SHALL NOT belong to the frame: every teacher SHALL be able to add, rename, move and remove one, as `subject-blocks` says. Every teacher SHALL be able to change what a block holds, whichever of the two it is: to add, change, move within and between blocks, and remove its items and their notes. A write to the frame by a session that is not an admin SHALL be refused and SHALL change nothing, and a page SHALL show the frame to such a session without the controls that change it and SHALL say that the administration changes it, and SHALL offer such a session to add an offered block. A student SHALL be refused.

#### Scenario: A curriculum of two semesters

- **WHEN** an admin creates the curriculum `WMC 4` with the block `JPA` in the first semester holding the pages `(01) Basics (PRES)` and `(04) Queries (PRES)`, a divider and the page `(01) First JPA (EXE)`, and the block `Kubernetes` in the second semester
- **THEN** the curriculum holds both blocks with their items in that order, and the kinds read `PRES`, `PRES` and `EXE`

#### Scenario: A note on a page

- **WHEN** a teacher gives the item of `(01) Diagrams (TECH)` the note `Crowfoot ERD`
- **THEN** the item is shown as that page with `Crowfoot ERD` beside it

#### Scenario: A name that is taken

- **WHEN** an admin creates a curriculum named `wmc 4` while `WMC 4` exists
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

#### Scenario: A teacher fills a block

- **WHEN** a teacher who is not an admin adds the page `(05) Criteria API (PRES)` to the block `JPA`
- **THEN** the block holds it

#### Scenario: A teacher changes the frame

- **WHEN** a teacher who is not an admin renames the block `JPA` of the school's standard, moves it, makes it an offered block or deletes the curriculum
- **THEN** each is refused, and the curriculum is unchanged

#### Scenario: The page without admin

- **WHEN** a teacher who is not an admin opens a curriculum's page
- **THEN** the blocks of the school's standard show no control that renames, moves or removes them, the page says that the administration changes the frame, and it offers to add an offered block

#### Scenario: A teacher adds an offered block

- **WHEN** a teacher who is not an admin adds the block `Podman` to `WMC` as an offered block and puts two pages into it
- **THEN** `WMC` holds `Podman` with the two pages, and the school's standard is unchanged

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

A curriculum's first page (`curriculum-grades`) SHALL show its legal competences and the competences of the line chosen (`curriculum-grades`, `curriculum-lines`) in its grid, each as a card with its number or label and its name, and SHALL NOT list them a second time. Choosing the card of a legal competence or of one of its competences SHALL open that legal competence in the sheet at the side of the grid: its number, its name, the number of its competences and the fields of its places, and below it its competences, each with its label, its name, its semester and the legal competence it stands under. Choosing a competence without a legal competence SHALL open the competences without one that its grade teaches, named so. The cards of what the sheet shows SHALL be marked in the grid; choosing the card again, the sheet's close button and Escape SHALL close what was opened, the focus going back to the card. The page of a grade SHALL list that grade's competences under their legal competences for reading, and SHALL lead to the first page to change them. On the first page a session SHALL be able to do the following, for legal competences when it may change the curriculum's frame, and for competences when it may change the line shown (`curriculum-lines`, "Who may change a line"):

- add a legal competence through one quiet row in the grid, in the first semester of the grade the regulation names, and a competence through one quiet row at the foot of the group the sheet shows, which adds it to that group; a grade that holds neither SHALL offer its first competence in the grid; each opens its field on demand, stores on Enter and when the focus leaves it, and stays open for the next one;
- rename a legal competence and a competence in place, the name being shown as text and becoming a field when worked on (`planning-bricks`);
- change a competence's semester and description, and a legal competence's semester, description, subject matter and source, the texts in fields that open at the row and save as they change;
- reorder the competences of a group by dragging and by keyboard, and move a competence into the neighbouring group by keyboard at its group's edge, with the announcements of a moved item naming the group and the place, and the sheet following the competence into its new group; and reorder the legal competences of a grade by keyboard, each moving with its competences;
- remove a competence, which SHALL say how many ticks go with it and SHALL offer Undo, which restores the competence at its place, with its legal competence and with every tick it had, on pages, online tests, columns and results;
- remove a legal competence, which SHALL say how many competences lose their legal competence and that none of them and no tick is removed, and SHALL offer Undo, which restores it at its place with those competences.

Each change SHALL be saved as it is made, with the page's save status telling the outcome. A refused name SHALL be told beside the field and SHALL keep the field open with what was typed.

A legal competence without any competence SHALL be told as a gap on its card in the grid and in its row in the sheet, by a sign and by words and not by colour alone. While nothing is chosen, the sheet SHALL say how many legal competences and competences the curriculum holds.

A competence's description SHALL be shown on mouse-over and on keyboard focus, wherever a page shows the competence: at its card in the grid, at its name in the sheet, and on the page of a grade at its line in the sheet and at its tick box. It SHALL be shown together with the competence's label, name and semester and the name of its legal competence. A legal competence's description, subject matter and source SHALL be shown the same way at its card and at its row. Both SHALL be reachable on a touch screen by a tap, SHALL be readable by assistive technology as the description of what carries them, and SHALL be dismissed by Escape and by moving on. An empty text SHALL be left out.

A curriculum that holds nothing yet SHALL say so and lead on as `curriculum-grades` says. The dialog that deletes a curriculum SHALL also list the numbers of its legal competences and of its competences among what is lost.

#### Scenario: Opening a legal competence

- **WHEN** an admin chooses the card of legal competence `4.1` in the grid of `WMC`
- **THEN** the sheet shows `4.1` with its fields and its competences `4.1.1` and `4.1.2`, the cards of `4.1`, `4.1.1` and `4.1.2` are marked in the grid, and Escape shows the sheet's overview again with the focus on the card of `4.1`

#### Scenario: Reading a description

- **WHEN** a teacher moves the pointer over the card of `1.2` in the grid of `WMC`
- **THEN** the label, the name `Datenanbindung mit JPA`, its semester, the name of its legal competence and its description are shown, and they go away when the pointer leaves

#### Scenario: By keyboard

- **WHEN** a teacher moves the focus to the name of competence `1.2` in the sheet
- **THEN** the same description is shown, and Escape hides it while the focus stays

#### Scenario: Reading the regulation

- **WHEN** a teacher moves the focus to the card of legal competence 1
- **THEN** its sentence, its Lehrstoff and its source are shown, and Escape hides them while the focus stays

#### Scenario: Adding two competences

- **WHEN** an admin of a curriculum without legal competences chooses "Add a competence" in the grid under grade 4, types `Backends implementieren`, presses Enter, types `Webbenutzerschnittstellen entwickeln` and presses Enter
- **THEN** grade 4 holds the cards of these two in that order, each in the first semester, and the field is open again, empty

#### Scenario: Adding two competences to a group

- **WHEN** an admin opens legal competence 1, which has two competences, chooses "Add a competence" below them in the sheet, types `Deployment mit Docker und Kubernetes`, presses Enter, types `Testen und Analysieren` and presses Enter
- **THEN** the group ends with these two, labelled `1.3` and `1.4`, each in the first semester, their cards stand in the grid, and the field is open again, empty

#### Scenario: Moving into another group by keyboard

- **WHEN** the sheet shows legal competence 1, the focus is on its last competence and the admin moves it down by keyboard
- **THEN** it is the first competence of legal competence 2, labelled `2.1`, the move is announced with that group and place, the sheet shows legal competence 2, and every tick of it is unchanged

#### Scenario: Dragging into another group

- **WHEN** an admin drags `1.3` between `1.1` and `1.2` in the sheet
- **THEN** it is labelled `1.2`, the former `1.2` is `1.3`, and the marks of the bricks on the page of the grade name them by their new labels

#### Scenario: Removing by mistake

- **WHEN** an admin removes `1.2`, which is ticked on nine pages and one column, and chooses Undo
- **THEN** the notice had named the ten ticks, and the competence is back as `1.2` with all ten

#### Scenario: Removing a legal competence

- **WHEN** an admin removes legal competence 2, which has three competences
- **THEN** the notice says that three competences are now without a legal competence and that none was removed, the sheet shows its overview, the three cards stay in the grid, and Undo puts them back under legal competence 2

#### Scenario: A gap

- **WHEN** legal competence 3 has no competence
- **THEN** its card carries the sign and the words that it has no competence yet

#### Scenario: A school-autonomous subject

- **WHEN** an admin opens a curriculum with six competences and no legal competence and chooses one of them
- **THEN** the sheet lists the six of its grade, labelled `1` to `6`, under "Without legal competence"

#### Scenario: A curriculum without competences

- **WHEN** an admin opens a curriculum that holds none of either level
- **THEN** the page says that it holds nothing yet and leads on to entering the legal competences, and no brick on the page of a grade carries a mark

#### Scenario: On the page of a grade

- **WHEN** a teacher opens grade 4 of `WMC`
- **THEN** the sheet lists the competences of grade 4 under their legal competences, none of them can be changed there, and a link leads to the first page

### Requirement: The ticks stand beside the bricks

While the line shown on the page of a grade (`curriculum-grades`) holds competences, each page item and each online test on the page of a grade SHALL carry a mark that names the competences ticked on it by their labels, in the competences' order - up to four in full, beyond that the first three and how many more - and their number alone while none is ticked or a competence has no label; the mark's name for assistive technology SHALL always say how many. A text item and a divider SHALL carry none. The page SHALL NOT show a column per competence. The mark SHALL be a control: choosing it SHALL show, in the sheet at the side of the semesters, the item's name, its kind and its block, and the competences the item's blocks cover in the line shown (`curriculum-lines`, "A block covers competences in a line"), each with a tick box, under the names of their legal competences, each legal competence's name beside the colour of its group; the competences without a legal competence SHALL be the last group. The item SHALL be marked as the chosen one. Choosing the mark again, the sheet's close button and Escape SHALL close them, the focus going back to the mark. While the item's blocks cover nothing, the sheet SHALL say so and SHALL lead to the block, where what it covers is set. A session that may not change the line shown SHALL see the boxes as they are, not changeable, with the names of the line's owners. For an online test, a derived competence (`competences`) SHALL be shown ticked and not changeable, with the words that it comes from the presentations and technology sheets of the test's units.

A tick SHALL be saved as it changes, without a reload and without a save button, and the same page in another item SHALL follow at once, its mark with it. Ticking SHALL NOT pick up a brick, and a brick's mark SHALL NOT be part of what the brick is dragged by. Each box SHALL be named for assistive technology by its competence's label and name, and SHALL say whether it is derived.

While no item is chosen, the sheet SHALL list the competences the page of the grade shows under their legal competences. Pointing at a competence there, or moving the focus to it, SHALL mark the bricks that carry it. In that list a competence that no learning content of the curriculum carries SHALL carry a red mark with an exclamation mark; learning content is every page item that is no planned graded work (`planned-assessments`). A competence that learning content carries but no graded work SHALL carry a yellow mark. A competence that lacks both SHALL carry the red mark only. The two marks SHALL differ in shape, not by colour alone, SHALL follow every tick without a reload, and SHALL have words on mouse-over and focus that name everything the competence lacks. For these marks a test slide (`slide-tests`) SHALL count as learning content and as graded work: a competence carried by a test slide SHALL carry neither mark, and the marks SHALL follow the mark "test required" as it is set and taken away.

The page SHALL NOT scroll sideways: at a phone's width the semesters SHALL stand below each other and the sheet below them. With 4, with 12 and with 24 competences every item SHALL stay usable and every label of a mark readable.

#### Scenario: Ticking a presentation

- **WHEN** an owner of the line shown chooses the mark of `(01) Basics (PRES)` in the block `JPA`, which covers `1.1`, `1.2` and `1.3`, and ticks `1.1` and `1.2` in the sheet
- **THEN** both are saved, the status confirms it, and the brick's mark reads `1.1 1.2`

#### Scenario: Only what the block covers

- **WHEN** that sheet is open
- **THEN** it offers `1.1`, `1.2` and `1.3`, and no competence `JPA` does not cover

#### Scenario: Not the session's line

- **WHEN** a teacher who does not own the line shown chooses that mark
- **THEN** the boxes show the ticks, none can be changed, and the sheet names the owners

#### Scenario: A homework and a test

- **WHEN** a teacher ticks `1.3` for `(02) CDI (HW)` and for `(03) Test 1 (MTST)`
- **THEN** both carry that competence, and once the sheet shows the grade's competences again, the words at `1.3` no longer say that graded work is missing

#### Scenario: No learning content

- **WHEN** no page but the homework `(02) CDI (HW)` carries `1.3`
- **THEN** `1.3` carries the red mark in the sheet's list, and its words say that no page with learning content carries it

#### Scenario: Content without graded work

- **WHEN** a teacher ticks `1.3` for a presentation, and no graded work carries it
- **THEN** its mark in the sheet's list is the yellow one, and its words say that no graded work carries it

#### Scenario: Neither content nor graded work

- **WHEN** no item of the curriculum carries `1.4`
- **THEN** `1.4` carries the red mark alone in the sheet's list, and its words name both

#### Scenario: Groups in the head

- **WHEN** `WMC 4` holds the competences `1.1` to `1.4`, `2.1` and `–.1`
- **THEN** the sheet lists these six in that order, `1.1` to `1.4` under the name of legal competence 1, `2.1` under that of legal competence 2 and `–.1` under "Without legal competence", and no legal competence has a box of its own

#### Scenario: Arrow keys

- **WHEN** the boxes of a brick stand in the sheet and the teacher moves through them by keyboard
- **THEN** Tab reaches each box in the competences' order, Space ticks and unticks, and the arrow keys stay those of the bricks: on a brick they pick it up and move it (`planning-bricks`)

#### Scenario: A folded block

- **WHEN** a teacher folds the block `JPA`
- **THEN** its head tells what it holds by kind, its bricks and their marks are hidden, and the sheet's list of competences is unchanged

#### Scenario: A test slide

- **WHEN** `1.2` is carried by the presentation `(03) Transactions (PRES)` alone and a teacher marks it as test required
- **THEN** `1.2` carries no mark in the sheet's list, and the yellow mark is back once the teacher takes "test required" away

#### Scenario: An online test

- **WHEN** the online test `ACID and BASE` derives the competences `1.1` and `1.2` from its presentation and a teacher chooses its mark
- **THEN** the sheet shows `1.1` and `1.2` ticked and not changeable, with the words where they come from, and the other competences with boxes that can be ticked

#### Scenario: Which bricks carry a competence

- **WHEN** a teacher points at `1.1` in the sheet's list
- **THEN** every brick that carries `1.1` is marked, and the marking goes when the pointer leaves

#### Scenario: Closing by keyboard

- **WHEN** the boxes of `(01) Basics (PRES)` stand in the sheet and the teacher presses Escape
- **THEN** the sheet lists the grade's competences again and the focus is on the brick's mark

#### Scenario: Dragging still works

- **WHEN** a teacher drags the brick of `(02) Docker Compose (TECH)`, which carries `1.3`, into the block `JPA`
- **THEN** it stands in `JPA` with its mark `1.3`

#### Scenario: A narrow window

- **WHEN** the page of a grade is shown 400 pixels wide and `(01) Basics (PRES)` carries two competences
- **THEN** the brick's mark names the two, choosing it shows the competences under their legal competences with two of them ticked, and the page does not scroll sideways

#### Scenario: Twenty-four competences

- **WHEN** a curriculum with 24 competences in 12 legal competences is shown 1280 pixels wide
- **THEN** every item is usable, the sheet lists all 24 with a box each, a brick that carries all of them names the first three and `+21` within its brick, and the page does not scroll sideways

### Requirement: The curriculum's page lists the presentations still to assess

While a curriculum holds competences, the page of a grade SHALL show, in the sheet at the side of the semesters while no brick is chosen, a section that lists the presentations that carry an open competence: one that no planned graded work (`planned-assessments`) and no test slide (`slide-tests`) of the curriculum carries. Presentations that share an open competence SHALL stand in one group, and so SHALL those joined through a third; a presentation that shares none SHALL be a group of its own. Each group SHALL name its open competences by label and name, and each presentation SHALL show its block, its open competences, the number of questions of its question set, and a box "test required" that makes it a test slide. A page SHALL be listed once, however many items hold it. The groups and the presentations in them SHALL stand in the curriculum's order.

The section SHALL follow every tick and every mark without a reload: a presentation none of whose competences is open any more SHALL leave the list, and a group SHALL be drawn anew from what is left. Below the groups the section SHALL list the test slides without a question set. Its heading SHALL count the open competences, also when the section is folded; with none and no test slide without questions it SHALL say that every competence is assessed. Each presentation's name SHALL lead to its brick on the page.

#### Scenario: Two slides overlap

- **WHEN** `(03) Transactions (PRES)` carries `1.2` and `1.3`, `(04) Queries (PRES)` carries `1.3`, `(01) Pods (PRES)` carries `2.1`, and nothing assesses `1.2`, `1.3` or `2.1`
- **THEN** the section shows one group of `Transactions` and `Queries` under `1.2` and `1.3`, a second group of `Pods` under `2.1`, and its heading counts three open competences

#### Scenario: Marking one of two

- **WHEN** a teacher ticks "test required" for `Queries` in that group
- **THEN** `Queries` leaves the list, `Transactions` stays in a group under `1.2` alone, and the heading counts two

#### Scenario: Marking the wider one

- **WHEN** the teacher instead ticks "test required" for `Transactions`
- **THEN** both leave the list, since `1.3` is assessed by `Transactions`

#### Scenario: A test planned instead

- **WHEN** a teacher ticks `2.1` beside `(03) Test 1 (MTST)`
- **THEN** `Pods` leaves the list without being a test slide

#### Scenario: No questions

- **WHEN** the test slide `(02) Services (PRES)` has no question set
- **THEN** it stands in the list of test slides without questions

#### Scenario: Everything assessed

- **WHEN** no competence of the curriculum is open and every test slide has questions
- **THEN** the section says that every competence is assessed
