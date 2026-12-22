## MODIFIED Requirements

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
