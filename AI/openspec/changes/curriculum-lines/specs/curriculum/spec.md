## MODIFIED Requirements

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
