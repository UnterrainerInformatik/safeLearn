## MODIFIED Requirements

### Requirement: The curriculum's first page plans the subject over its grades

A curriculum's page SHALL open on a view of the whole subject, built as the board of a class's curriculum is (`class-curriculum`): a band with the subject's name on its colour (`reader-course-colours`), its full name, the ways to its grades and to the boards that hold it; below it a grid with one column for each grade and semester that holds something, in order, named as the board names a semester (`4 SS`), with a way to add a grade; and a sheet at the side of the grid. The heads of the grid SHALL stay in place while it scrolls. The page SHALL carry the curriculum's name as its heading, and the grid SHALL hold, in this order from the top, what the work on a curriculum goes through:

1. the legal competences, each under the grade and semester the regulation names (`competences`);
2. the competences each legal competence is divided into in the line chosen;
3. the grade and semester the school teaches each legal competence in, and the line chosen each competence;
4. the blocks, by title alone, each a brick in the tint of the subject's colour, under the grade and semester they are taught in;
5. the offered blocks (`subject-blocks`), by title alone, each under the grade and semester it is meant for, set apart from the blocks of the school's standard and named as offered in words.

The page SHALL show the competences of one line of the curriculum (`curriculum-lines`): opened from a course, the line the course's class follows or the class's own copy; else the curriculum's default line; else its first line by name. A chooser in the band SHALL name the line shown with its owners, SHALL offer the curriculum's other lines, a new line and a copy of the line shown, and the page's address SHALL carry the choice. A curriculum without a line SHALL show the legal competences and the blocks, and SHALL say that it holds no line yet, with the way to create one. The legal competences and the blocks SHALL be the school's whatever line is chosen; an offered block SHALL say whether the line chosen takes it, and a block of the school's standard whether that line leaves it out.

The first two SHALL stand in one row, where the regulation names them, the third in a row of its own, the blocks in a third row, and the offered blocks in a fourth, which SHALL be left out while the curriculum holds none and the session is shown no way to add one. While nothing is chosen the sheet SHALL tell where the school departs from the regulation (see "The first page tells where the school departs from the regulation") and SHALL list the curriculum's lesson plans with their grades; a legal competence or a competence chosen in the grid SHALL open there with its fields, as `curriculum` says. On a narrow screen the grid SHALL show one grade at a time and the sheet SHALL stand below it.

On that page a session acting as an admin SHALL be able to add, change, reorder and remove legal competences; to assign a legal competence to another grade and semester and to take the assignment back; to add a block to a grade and semester, rename it, reorder it, move it to another grade or semester and remove it; to make a block of the school's standard an offered block and an offered block one of the school's standard; and to set the curriculum's default line. Every teacher SHALL be able to add an offered block to a grade and semester, rename it, move it to another grade or semester and remove it, within the refusals of `subject-blocks`. A session that may change the line shown (`curriculum-lines`, "Who may change a line") SHALL be able to add, change, reorder and remove its competences, and to assign a competence to another grade and semester and to take the assignment back. Moving SHALL work by dragging and by keyboard, and every move by keyboard SHALL be announced (`planning-bricks`). Each change SHALL be saved as it is made, and a removal SHALL offer Undo. The items of a block SHALL NOT be shown or changed there: a block and a grade SHALL each lead to the grade's page (see "The curriculum's blocks are filled grade by grade").

The page SHALL be reachable by every teacher and refused to students, as the curriculum's other pages are. A session SHALL see what it may not change without the controls that change it, and SHALL be told who can: the administration for the legal competences and the blocks of the school's standard, the owners by name for the line shown. It SHALL be led to the board of its classes (`class-curriculum`) for what it changes for a class. The page SHALL lead to the board of each programme that holds the curriculum (`study-programmes`).

#### Scenario: A new subject

- **WHEN** an admin creates the curriculum `POSE` and opens it
- **THEN** the page says that it holds nothing yet and leads on to entering the legal competences (`exam-ui-conventions`)

#### Scenario: Placing a block

- **WHEN** an admin adds the block `OAuth` to the second semester of grade 4 and drags it before `Kubernetes`
- **THEN** grade 4 lists `OAuth` before `Kubernetes` in its second semester, on this page, on the grade's page and in the panels of the lesson plans and lesson logs of grade 4

#### Scenario: By keyboard

- **WHEN** an admin moves the block `Kubernetes`, which stands in the first semester of grade 5, one column to the left with the keyboard
- **THEN** it stands in the second semester of grade 4, and the move is announced with the block's title and its new grade and semester

#### Scenario: A student asks

- **WHEN** a student asks for that page or its data
- **THEN** the request is refused

#### Scenario: A teacher without admin

- **WHEN** a teacher who is not an admin opens the first page of `WMC`
- **THEN** every legal competence, competence and block is shown, no legal competence or block of the school's standard can be changed or moved, and a request that moves such a block is refused

#### Scenario: A teacher adds an offered block

- **WHEN** that teacher chooses "Block anbieten" under `4 WS`, types `Podman` and presses Enter
- **THEN** `Podman` stands in the row of offered blocks under `4 WS`, named as offered, and leads to the page of grade 4

#### Scenario: Into the school's standard

- **WHEN** an admin makes the offered block `Podman` a block of the school's standard
- **THEN** `Podman` stands among the blocks of `4 WS` and no longer in the row of offered blocks

#### Scenario: An owner's line

- **WHEN** `gunter`, an owner of `Standard` and not an admin, opens the first page of `WMC` with `Standard` chosen
- **THEN** `gunter` adds, renames and removes competences of `Standard` there, and the legal competences and blocks are for reading

#### Scenario: Another line

- **WHEN** the teacher chooses the line `Maier` in the band
- **THEN** the grid shows the competences of `Maier` under the same legal competences and blocks, and the address names `Maier`

#### Scenario: From a class planned for itself

- **WHEN** a teacher opens the curriculum from `WMC` of `5CHIF`, which is planned for itself
- **THEN** the page shows the competences of the copy of `5CHIF` and says so

### Requirement: The first page tells where the school departs from the regulation

On the curriculum's first page, each grade SHALL tell, for the line chosen, for each legal competence the regulation names for it:

- which of its competences are taught in that grade, which are brought forward and which are moved back, each with the grade it is taught in (`competences`);
- that it has no competence, when it has none;
- which of its competences no block covers that the line uses (`subject-blocks`, "A competence that no used block covers is told as missing"), and for each the blocks that cover it and that the line leaves out or does not take;
- which of its competences are covered only by blocks the line uses and teaches in another grade than the one they are taught in, with that block and its grade.

A grade SHALL also list the competences that are taught in it and required in another, each with the grade the regulation names. All of this SHALL be derived when the page is shown, SHALL be stored nowhere, and SHALL be told in words and not by colour alone.

#### Scenario: Brought forward

- **WHEN** `5.1.3` is assigned to grade 4 and covered by the grade 4 block `Kubernetes`
- **THEN** grade 5 tells under `5.1` that `5.1.3` is taught in grade 4, and grade 4 lists `5.1.3` as required in grade 5

#### Scenario: Nothing carries it

- **WHEN** no block covers `4.2.1`, which is ticked on no page either
- **THEN** grade 4 tells under `4.2` that no block covers `4.2.1` yet

#### Scenario: Only a block left out covers it

- **WHEN** the line `Maier` leaves `Docker` out, which alone covers `4.1.4` there
- **THEN** with `Maier` chosen grade 4 tells under `4.1` that no block `Maier` uses covers `4.1.4`, and names `Docker` as left out

#### Scenario: Assigned to one grade, taught in another

- **WHEN** `5.1.3` is taught in grade 5 by its assignment and the grade 4 block `Kubernetes` alone covers it
- **THEN** grade 5 tells that `5.1.3` is covered only by `Kubernetes` of grade 4

#### Scenario: A gap in the regulation's list

- **WHEN** legal competence `5.3` has no competence
- **THEN** grade 5 tells that `5.3` has none

