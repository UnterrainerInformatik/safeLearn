## MODIFIED Requirements

### Requirement: The curriculum's page lists and edits its competences

A curriculum's page SHALL show its legal competences and its competences (`competences`) in a section of their own before the semesters, as a ruled list in two levels: each legal competence as a group row with its number, its name, its semester and the number of its competences, and below it its competences, each with its label, its name and its semester (first, second, or whole year). Competences without a legal competence SHALL stand in a last group named so, shown only while it has members; in a curriculum without legal competences the competences SHALL be listed without any group row. The section SHALL fold to its heading with the numbers of legal competences and of competences and SHALL remember that in the browser, per curriculum, as blocks do. On that page a teacher SHALL be able to:

- add a legal competence through one quiet row at the list's foot, and a competence through one quiet row at the foot of each group, which adds it to that group; each opens its field on demand, stores on Enter and when the focus leaves it, and stays open for the next one;
- rename a legal competence and a competence in place, the name being shown as text and becoming a field when worked on (`planning-bricks`);
- change a competence's semester and description, and a legal competence's semester, description, subject matter and source, the texts in fields that open at the row and save as they change;
- reorder the competences of a group and move a competence into another group, by dragging and by keyboard, with the announcements of a moved item naming the group and the place; and reorder the legal competences the same way, each moving with its competences;
- remove a competence, which SHALL say how many ticks go with it and SHALL offer Undo, which restores the competence at its place, with its legal competence and with every tick it had, on pages, online tests, columns and results;
- remove a legal competence, which SHALL say how many competences lose their legal competence and that none of them and no tick is removed, and SHALL offer Undo, which restores it at its place with those competences.

Each change SHALL be saved as it is made, with the page's save status telling the outcome. A refused name SHALL be told beside the field and SHALL keep the field open with what was typed.

A legal competence without any competence SHALL be told as a gap in its row, by a sign and by words and not by colour alone, and the folded section's heading SHALL say how many legal competences have none.

A competence's description SHALL be shown on mouse-over and on keyboard focus, wherever the page shows the competence: at its name in the list and at its label in the head of the tick columns. It SHALL be shown together with the competence's label, name and semester and the name of its legal competence. A legal competence's description, subject matter and source SHALL be shown the same way at its row. Both SHALL be reachable on a touch screen by a tap, SHALL be readable by assistive technology as the row's description, and SHALL be dismissed by Escape and by moving on. An empty text SHALL be left out.

A curriculum without competences and without legal competences SHALL show the section with its heading, one sentence that says what the two levels are for and that an assistant can enter them from the official curriculum over MCP, and the rows that add the first legal competence and the first competence. The dialog that deletes a curriculum SHALL also list the numbers of its legal competences and of its competences among what is lost.

#### Scenario: Reading a description

- **WHEN** a teacher moves the pointer over the label `1.2` in the head of the tick columns of `WMC 4`
- **THEN** the label, the name `Datenanbindung mit JPA`, its semester, the name of its legal competence and its description are shown, and they go away when the pointer leaves

#### Scenario: By keyboard

- **WHEN** a teacher moves the focus to the name of competence `1.2` in the list
- **THEN** the same description is shown, and Escape hides it while the focus stays

#### Scenario: Reading the regulation

- **WHEN** a teacher moves the focus to the row of legal competence 1
- **THEN** its sentence, its Lehrstoff and its source are shown, and Escape hides them while the focus stays

#### Scenario: Adding two competences

- **WHEN** a teacher of a curriculum without legal competences chooses "Add a competence", types `Backends implementieren`, presses Enter, types `Webbenutzerschnittstellen entwickeln` and presses Enter
- **THEN** the list ends with these two in that order, each in the first semester, and the field is open again, empty

#### Scenario: Adding two competences to a group

- **WHEN** a teacher chooses "Add a competence" below legal competence 1, which has two competences, types `Deployment mit Docker und Kubernetes`, presses Enter, types `Testen und Analysieren` and presses Enter
- **THEN** the group ends with these two, labelled `1.3` and `1.4`, each in the first semester, and the field is open again, empty

#### Scenario: Moving into another group by keyboard

- **WHEN** the focus is on the last competence of legal competence 1 and the teacher moves it down by keyboard
- **THEN** it is the first competence of legal competence 2, labelled `2.1`, the move is announced with that group and place, and every tick of it is unchanged

#### Scenario: Dragging into another group

- **WHEN** a teacher drags `2.3` between `1.1` and `1.2`
- **THEN** it is labelled `1.2`, the former `1.2` is `1.3`, and the tick columns stand in the new order

#### Scenario: Removing by mistake

- **WHEN** a teacher removes `1.2`, which is ticked on nine pages and one column, and chooses Undo
- **THEN** the notice had named the ten ticks, and the competence is back as `1.2` with all ten

#### Scenario: Removing a legal competence

- **WHEN** a teacher removes legal competence 2, which has three competences
- **THEN** the notice says that three competences are now without a legal competence and that none was removed, the three stand in the last group, and Undo puts them back under legal competence 2

#### Scenario: A gap

- **WHEN** legal competence 3 has no competence
- **THEN** its row carries the sign and the words that it has no competence yet, and the folded heading counts one legal competence without a competence

#### Scenario: A school-autonomous subject

- **WHEN** a teacher opens a curriculum with six competences and no legal competence
- **THEN** the six are listed, labelled `1` to `6`, without a group row

#### Scenario: A curriculum without competences

- **WHEN** a teacher opens a curriculum that holds none of either level
- **THEN** the section says what they are for and offers to add the first of each, and no tick column is shown anywhere on the page

### Requirement: The ticks stand beside the bricks

While a curriculum holds competences, its page SHALL show one narrow column per competence beside the items, at the same place in every block, in the competences' order, in groups by legal competence with a rule between the groups; the competences without a legal competence SHALL be the last group. A legal competence SHALL have no column of its own. The columns SHALL have one head that carries each competence's label and stays in view while the page scrolls (`planning-bricks`). Beside every page item each column SHALL hold a tick box; beside a text item and a divider the columns SHALL be empty. Beside an online test, a derived competence (`competences`) SHALL be shown as a tick that cannot be changed, told apart from a teacher's own tick by its shape and not by colour alone, with the words that it comes from the presentations and technology sheets of the test's units.

A tick SHALL be saved as it changes, without a reload and without a save button, and the same page in another item SHALL follow at once. Ticking SHALL NOT pick up a brick, and the tick boxes SHALL NOT be part of what a brick is dragged by. The head of a block SHALL show, in each column, how many of the block's items carry that competence, and nothing where none does; a folded block SHALL show these counts alone. In the head of the columns, a competence that no graded work of the curriculum carries (`planned-assessments`) SHALL carry a mark, with words on mouse-over and focus that say so.

The tick boxes of the page SHALL be one stop for the Tab key. Within them the arrow keys SHALL move to the next tick box in that direction, skipping rows without boxes, Home and End SHALL move to the first and the last competence of the row, and Space SHALL tick and untick. Each box SHALL be named for assistive technology by its competence's label and name and its item's title, and SHALL say whether it is derived.

Where the page is too narrow to show the columns beside the bricks, each page item and online test SHALL show the number of its competences instead, as a control that opens the list of the curriculum's competences with a tick box each, under the names of their legal competences. The page SHALL NOT scroll sideways. With 4, with 12 and with 24 competences in a window 1280 pixels wide the page SHALL show either the columns with every label readable in full or that control, and SHALL NOT scroll sideways.

#### Scenario: Ticking a presentation

- **WHEN** a teacher ticks the columns `1.1` and `1.2` beside `(01) Basics (PRES)` in the block `JPA`
- **THEN** both are saved, the status confirms it, and the head of `JPA` counts one more in each of the two columns

#### Scenario: A homework and a test

- **WHEN** a teacher ticks column `1.3` beside `(02) CDI (HW)` and beside `(03) Test 1 (MTST)`
- **THEN** both carry that competence, and the mark that no graded work carries it is gone from the head of column `1.3`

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
