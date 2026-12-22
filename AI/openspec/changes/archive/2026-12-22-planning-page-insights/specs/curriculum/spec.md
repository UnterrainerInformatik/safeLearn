## ADDED Requirements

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
