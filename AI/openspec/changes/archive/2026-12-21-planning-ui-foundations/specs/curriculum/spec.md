## MODIFIED Requirements

### Requirement: Curricula are listed and edited on pages of their own

The module SHALL have a page that lists the curricula by name, each with the number of its items and of the courses of the current school year that use it, and that creates a new one; the page SHALL be reachable from the module's start page and from a course's page. An empty list SHALL lead to creating the first curriculum (`exam-ui-conventions`).

A curriculum's page SHALL show its blocks under their semesters, each with its items: a page item with its kind, its name as a link to the page and its note; a dead page item marked as dead, not by colour alone, with its stored path; a text item as its text; a divider as a line. On that page a teacher SHALL be able to:

- rename the curriculum, and a block, in a field that saves as it changes;
- add a block to a semester and move it to the other;
- add an item to a block — a page chosen in the corpus picker, in which several pages can be chosen at once and are added in the picker's order, a text typed into a field, or a divider;
- change an item's note or text in a field that saves as it changes;
- reorder blocks within a semester, and items within and between blocks, by dragging and by keyboard;
- remove an item or a block, which SHALL offer Undo;
- delete the curriculum, in the danger dialog of `exam-ui-conventions`.

Each change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome. Every control SHALL be reachable by keyboard and named for assistive technology; the controls of a block SHALL carry the block's title in their names, and those of an item its title, its kind and its block (`planning-bricks`).

A move by keyboard SHALL keep the focus on what was moved and SHALL be announced to assistive technology without taking the focus: an item with its new place among the items of its block and the block's title, a block with its new place in its semester. A move that is not possible SHALL be announced as such. After an item is removed, the focus SHALL be on the item that followed it, or on the one before it, or on the block's control that adds pages when the block is empty. After a block is removed, the focus SHALL be on the block that followed it, or on the one before it, or on the semester's field for a new block. The focus SHALL NOT fall back to the top of the page.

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

#### Scenario: Deleting a curriculum in use

- **WHEN** a teacher deletes `WMC 4`, which holds the lesson plans `WMC 4` and `WMC 4 – Maier` and which the courses of `4AHIF`, `4BHIF` and `4IHIF` use
- **THEN** a dialog names `WMC 4`, its two lesson plans by name and the three courses, says that it cannot be undone, and has the focus on Cancel
- **WHEN** the teacher confirms it
- **THEN** the curriculum and both lesson plans are gone, the three courses have no curriculum and no lesson plan, and the entries of their lesson logs are unchanged

#### Scenario: Deleting a curriculum nobody uses

- **WHEN** a teacher deletes a curriculum of two blocks and nine items without lesson plans and without courses
- **THEN** the dialog names it with its two blocks and nine items and says that it cannot be undone, and the text mentions no courses
