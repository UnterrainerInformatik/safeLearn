## MODIFIED Requirements

### Requirement: The ticks stand beside the bricks

While a curriculum holds competences, its page SHALL show one narrow column per competence beside the items, at the same place in every block, in the competences' order, in groups by legal competence with a rule between the groups; the competences without a legal competence SHALL be the last group. A legal competence SHALL have no column of its own. The columns SHALL have one head that carries each competence's label and stays in view while the page scrolls (`planning-bricks`). Beside every page item each column SHALL hold a tick box; beside a text item and a divider the columns SHALL be empty. Beside an online test, a derived competence (`competences`) SHALL be shown as a tick that cannot be changed, told apart from a teacher's own tick by its shape and not by colour alone, with the words that it comes from the presentations and technology sheets of the test's units.

A tick SHALL be saved as it changes, without a reload and without a save button, and the same page in another item SHALL follow at once. Ticking SHALL NOT pick up a brick, and the tick boxes SHALL NOT be part of what a brick is dragged by. The head of a block SHALL show, in each column, how many of the block's items carry that competence, and nothing where none does; a folded block SHALL show these counts alone. In the head of the columns, a competence that no learning content of the curriculum carries SHALL carry a red mark with an exclamation mark; learning content is every page item that is no planned graded work (`planned-assessments`). A competence that learning content carries but no graded work SHALL carry a yellow mark. A competence that lacks both SHALL carry the red mark only. The two marks SHALL differ in shape, not by colour alone, SHALL follow every tick without a reload, and SHALL have words on mouse-over and focus that name everything the competence lacks.

The tick boxes of the page SHALL be one stop for the Tab key. Within them the arrow keys SHALL move to the next tick box in that direction, skipping rows without boxes, Home and End SHALL move to the first and the last competence of the row, and Space SHALL tick and untick. Each box SHALL be named for assistive technology by its competence's label and name and its item's title, and SHALL say whether it is derived.

Where the page is too narrow to show the columns beside the bricks, each page item and online test SHALL show the number of its competences instead, as a control that opens the list of the curriculum's competences with a tick box each, under the names of their legal competences. The page SHALL NOT scroll sideways. With 4, with 12 and with 24 competences in a window 1280 pixels wide the page SHALL show either the columns with every label readable in full or that control, and SHALL NOT scroll sideways.

#### Scenario: Ticking a presentation

- **WHEN** a teacher ticks the columns `1.1` and `1.2` beside `(01) Basics (PRES)` in the block `JPA`
- **THEN** both are saved, the status confirms it, and the head of `JPA` counts one more in each of the two columns

#### Scenario: A homework and a test

- **WHEN** a teacher ticks column `1.3` beside `(02) CDI (HW)` and beside `(03) Test 1 (MTST)`
- **THEN** both carry that competence, and the words at the head of column `1.3` no longer say that graded work is missing

#### Scenario: No learning content

- **WHEN** no page but the homework `(02) CDI (HW)` carries `1.3`
- **THEN** the head of column `1.3` carries the red mark, and its words say that no page with learning content carries it

#### Scenario: Content without graded work

- **WHEN** a teacher ticks `1.3` beside a presentation, and no graded work carries it
- **THEN** the head's mark turns from red to yellow without a reload, and its words say that no graded work carries it

#### Scenario: Neither content nor graded work

- **WHEN** no item of the curriculum carries `1.4`
- **THEN** the head of column `1.4` carries the red mark alone, and its words name both

#### Scenario: An online test

- **WHEN** the online test `ACID and BASE` derives the competences `1.1` and `1.2` from its presentation
- **THEN** its columns `1.1` and `1.2` show derived ticks that cannot be changed, and its other columns show empty boxes that can be ticked

#### Scenario: Groups in the head

- **WHEN** `WMC 4` holds the competences `1.1` to `1.4`, `2.1` and `–.1`
- **THEN** the head shows these six labels in that order, with a rule after `1.4` and after `2.1`, and no column for a legal competence

#### Scenario: Arrow keys

- **WHEN** the focus is on the box of column `1.2` beside the first page of a block whose second item is a text and whose third is a page, and the teacher presses the down arrow
- **THEN** the focus is on the box of column `1.2` beside the third item

#### Scenario: A folded block

- **WHEN** a teacher folds the block `JPA`, of whose items five carry `1.1` and two carry `1.2`
- **THEN** its head shows 5 in column `1.1`, 2 in column `1.2` and nothing in the others

#### Scenario: Dragging still works

- **WHEN** a teacher drags the brick of `(02) Docker Compose (TECH)`, which carries `1.3`, into the block `JPA`
- **THEN** it stands in `JPA` with its tick, and the counts of both blocks follow

#### Scenario: A narrow window

- **WHEN** the curriculum's page is shown 400 pixels wide and `(01) Basics (PRES)` carries two competences
- **THEN** the brick shows that it carries 2, the control opens the competences under their legal competences with two of them ticked, and the page does not scroll sideways

#### Scenario: Twenty-four competences

- **WHEN** a curriculum with 24 competences in 12 legal competences is shown 1280 pixels wide
- **THEN** every item is usable with either all 24 columns and their labels or the control that opens the list, and the page does not scroll sideways
