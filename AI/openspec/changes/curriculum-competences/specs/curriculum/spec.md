## ADDED Requirements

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
