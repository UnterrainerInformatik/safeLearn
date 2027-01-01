# class-curriculum Specification

## Purpose

Shows the curricula of all subjects of a study programme on one board of subjects and semesters, for the school's standard and for each class, keeps where a class departs from the school, tells what a class has held and assessed by a date, and tells where a block stands before what it needs from another subject.

## Requirements

### Requirement: One board shows all subjects of a programme over ten semesters

The exam module SHALL have a page that shows one study programme (`study-programmes`) as a board: one row for each subject of the programme, in the programme's order, and one column for each of the ten semesters of the grades 1 to 5. A subject's row SHALL start with a tile in the colour of the subject (`reader-course-colours`) that carries the curriculum's name, and the curriculum's full name beside it. A column SHALL be headed by its grade and `WS` or `SS` (`4 WS`, `4 SS`); a semester SHALL never be written as a grade, a full stop and a number, because that is how legal competences are numbered. The first column of each grade SHALL be set apart from the grade before it.

Each block of a subject's curriculum SHALL stand as a brick with its title in the cell of its subject and of the grade and semester it is taught in, in the order of the blocks of that cell. A cell of a grade the programme names no lessons for SHALL be shown as not taught and SHALL take no brick. A block that stands in such a grade SHALL still be shown there, and SHALL be told as standing outside the table of lessons.

The page SHALL show either the school's standard of a programme or one class of that programme, and SHALL offer the change between the school's standard and the classes the session sees, and between the programmes. Its heading SHALL name what is shown. The subject column and the head of the columns SHALL stay in place while the board is scrolled. On a narrow screen the board SHALL scroll sideways and the sheet at the side (see "Choosing a subject or a block opens it in a sheet at the side") SHALL stand below it. The page SHALL read in the light and in the dark scheme, and nothing on it SHALL be told by colour alone.

The page SHALL be reachable from a class's page for that class, and from the list of curricula for the school's standard, and from the bar's Planning list on every teacher page (`exam-navigation`).

#### Scenario: The school's standard of Informatik

- **WHEN** a teacher opens the school's standard of `Informatik`, in which `WMC` is taught in the grades 4 and 5
- **THEN** the board has a row for each subject of `Informatik` and ten columns from `1 WS` to `5 SS`, the row of `WMC` shows its six cells of the grades 1 to 3 as not taught, and the block `Kubernetes` stands in `4 SS`

#### Scenario: Another programme

- **WHEN** the teacher changes to `Elektronik`
- **THEN** the board shows the subjects of `Elektronik` and none of `Informatik` that `Elektronik` does not hold

#### Scenario: A subject without blocks

- **WHEN** `GGP` holds legal competences and no block
- **THEN** its row is shown with empty cells

#### Scenario: A block outside the table of lessons

- **WHEN** the block `Git` of `SYP` stands in grade 1 and the programme names no lessons of `SYP` in grade 1
- **THEN** the brick stands in `1 WS` of `SYP` and says that the grade is outside the table of lessons

#### Scenario: A phone

- **WHEN** the page is opened on a screen 390 pixels wide
- **THEN** the board scrolls sideways with the subject column in place, and the sheet stands below the board

### Requirement: A class departs from the school and stores only the departure

The board of a class SHALL show three layers: what the regulation names, the school's standard, and the class. The school's standard SHALL be the curricula as they are (`curriculum`, `curriculum-grades`). A class over its school years (`study-programmes`) SHALL be able to hold, for a block of a subject of its programme, a grade and semester of its own; held, the block SHALL be taught in that grade and semester for that class, and for every other class and for the school it SHALL stay where it is. A class SHALL follow the school in everything it holds nothing of its own for: a change of the school's standard SHALL show in every class that has not departed in that point. A class's place that equals the school's SHALL NOT be stored: placing a block where the school has it SHALL take the departure back.

A departure SHALL change nothing in the block: not its items, its ticks, its lesson plans or its prerequisites. It SHALL hold for the class in each of its school years, SHALL stay when a school year is closed, and SHALL be changeable afterwards for the class's later years. Removing a block SHALL remove the departures that name it; removing a class SHALL leave the departures of the class over the years while another of its school years exists. A grade the programme names no lessons of the subject for SHALL be refused as a class's place.

On the board of a class, a block the class has moved SHALL stand in the class's place and SHALL say in words where the school has it (`Schule: 4 SS`); in the school's place a marker SHALL name the block and where the class has it; and a curved arrow SHALL lead from the school's place to the class's. The arrow SHALL be shown without anything being chosen. Within a cell, a block the class moved there SHALL stand after the blocks the school has there.

#### Scenario: Kubernetes in grade 5

- **WHEN** the school has `Kubernetes` of `WMC` in `4 SS` and the class `5CHIF` places it in `5 WS`
- **THEN** the board of `5CHIF` shows `Kubernetes` in `5 WS` with `Schule: 4 SS`, a marker in `4 SS` and an arrow from the one to the other, and the boards of the school and of `5BHIF` show it in `4 SS`

#### Scenario: The school moves a block the class left alone

- **WHEN** an admin moves `Docker` of the school from `4 WS` to `4 SS`
- **THEN** every class that holds no place of its own for `Docker` shows it in `4 SS`

#### Scenario: The school moves a block the class moved

- **WHEN** an admin moves `Kubernetes` of the school to `5 WS`, where `5CHIF` has placed it
- **THEN** `5CHIF` holds no departure for `Kubernetes` any more, and its board shows no arrow for it

#### Scenario: Back to the school

- **WHEN** the teacher chooses "back to the school's standard" on `Kubernetes` of `5CHIF`
- **THEN** the block stands in `4 SS` for `5CHIF`, and nothing is stored for it

#### Scenario: The next school year

- **WHEN** `4CHIF` places `Kubernetes` in `5 WS` in `2026/27` and is `5CHIF` in `2027/28`
- **THEN** the board of `5CHIF` shows the departure without anything being entered again

### Requirement: Blocks are moved on the board

A session that may change a layer (see "Who may change what") SHALL be able to move a block of that layer to another semester of its subject's row by dragging its brick, and by the keyboard with `Alt` and the left or right arrow, one column at a time. On the school's standard the move SHALL change the block's grade and semester (`curriculum-grades`); on the board of a class it SHALL change the class's departure. A move SHALL be saved as it is made, SHALL be announced with the block's title, whose layer it changed and the new grade and semester, and SHALL offer Undo. The brick SHALL keep the focus after a move by the keyboard. While a brick is dragged, the cells it can land in SHALL be marked, and a cell of another subject or of a grade that is not taught SHALL take no brick.

A session that may not change a layer SHALL see its bricks without the means to move them, and the sheet SHALL say who can.

#### Scenario: By keyboard

- **WHEN** the teacher of `WMC` in `5CHIF` puts the focus on `Kubernetes` in `4 SS` and presses `Alt` and the right arrow
- **THEN** the block stands in `5 WS` for `5CHIF`, the page announces "Kubernetes steht für die 5CHIF jetzt in 5 WS." with Undo, and the brick has the focus

#### Scenario: Undo

- **WHEN** the teacher chooses Undo
- **THEN** the block stands where it stood, and the departure is as it was before the move

#### Scenario: Another subject's row

- **WHEN** a brick of `WMC` is dragged over a cell of `POSE`
- **THEN** the cell is not marked, and dropping it there changes nothing

#### Scenario: Not the session's subject

- **WHEN** a teacher who teaches `WMC` in `5CHIF` looks at `DBI` on the board of `5CHIF`
- **THEN** the bricks of `DBI` cannot be dragged, and a request that moves one is refused

### Requirement: Who may change what

A session acting as an admin SHALL be able to change the school's standard and the layer of every class.

A session that acts as a teacher and not as an admin SHALL be able to read the school's standard of every programme, and the board of each class it sees (`class-teachers`); the board of any other class SHALL be answered as a path with nothing behind it. It SHALL be able to change nothing of the school's standard on this page. It SHALL be able to change a class's layer of one subject (the places of its blocks and its competences, see "Competences are entered on the board") when it sees the class and the timetable (`course-timetable`) of a course that uses that subject's curriculum, in the class of the current school year that belongs to that class over the years, names it in a lesson. A write it may not make SHALL be refused and SHALL change nothing. The row of each subject the session may change SHALL say so ("dein Fach").

A student SHALL be refused the page and its data.

#### Scenario: The teacher's subject

- **WHEN** `gunter` has a lesson in the timetable of `WMC` of `5CHIF` in the current school year
- **THEN** on the board of `5CHIF` `gunter` moves blocks of `WMC` and changes its competences for `5CHIF`, and the row of `WMC` says "dein Fach"

#### Scenario: Entered in the class, without a lesson in the subject

- **WHEN** `amaier` is entered in `5CHIF` and has lessons in `AM` alone
- **THEN** `amaier` sees the whole board of `5CHIF` and a request of `amaier` that moves a block of `WMC` for `5CHIF` is refused

#### Scenario: The school's standard

- **WHEN** a teacher who is not an admin opens the school's standard and tries to move a block
- **THEN** no brick can be moved, the sheet says that the administration changes the school's standard, and a request that moves one is refused

#### Scenario: A class the teacher does not see

- **WHEN** a teacher not entered in `3AHIF` opens the board of `3AHIF` by its address
- **THEN** the page is answered as a path with nothing behind it

#### Scenario: An admin

- **WHEN** an admin opens the board of `5CHIF`
- **THEN** every brick can be moved and every competence changed, for the class, and on the school's standard for the school

### Requirement: A key date tells what a class has held and assessed

On the board of a class each column SHALL name the school year the class is or was in that grade in (`25/26`), also for a school year the instance does not hold yet, and the semester that runs today SHALL be marked in words. The page SHALL have a key date: today when the page opens, set by a date field, by a slider over the class's school years the instance holds, and by a control that returns to today. A line through the board SHALL mark the key date at its share of its semester (`school-calendar`), with the date written on it.

The filling of a brick SHALL tell one of two things, chosen on the page: **held** or **assessed**, each by the key date and for that class.

- Held: the share of the block's page items and online tests that the lesson logs (`lesson-plan`) of the class's courses that use the curriculum hold as held in a lesson on or before the key date, in any of the class's school years. The brick SHALL say "gehalten" when all are held, the numbers (`3/7`) when some are, and "offen" with the numbers when the key date lies after the end of the block's semester for that class and not all are held. An item done earlier in a course (`course-done-earlier`) SHALL count as held.
- Assessed: the share of the competences the block carries for that class (`competences`), not counting those the class struck, that are assessed in one of those courses (`competences`, "A student's missing assessments are told to teachers") by a gradebook column dated on or before the key date. The brick SHALL say "beurteilt" when all are, and "nicht beurteilt" when the key date lies after the end of the block's semester for that class and not all are. A block that carries no competence SHALL have no filling and no word in this view.

Both SHALL be computed when the page shows them, SHALL be stored nowhere, and SHALL read closed school years as well as the open one. The school's standard SHALL have no key date, no line and no filling, and the page SHALL say why.

#### Scenario: Half way through a block

- **WHEN** the block `Quarkus` of `4 WS` holds seven pages, and the lesson log of `WMC` of `4CHIF` holds three of them as held by the key date
- **THEN** the brick is filled to three sevenths and says `3/7`

#### Scenario: Left open

- **WHEN** the key date lies in `4 SS` and five of the seven are held
- **THEN** the brick says "offen 5/7"

#### Scenario: Last year

- **WHEN** a teacher sets the key date of `5CHIF` to a day in `2025/26`, a closed school year in which the class was `4CHIF`
- **THEN** the line stands in the column of grade 4, and the fillings tell what the lesson logs and gradebooks of `4CHIF` held by that day

#### Scenario: Assessed

- **WHEN** the filling is set to assessed, and `Kubernetes` carries `4.1.4`, `4.2.5` and `5.3.4`, of which columns with results dated before the key date assess two
- **THEN** the brick is filled to two thirds

#### Scenario: The school's standard

- **WHEN** the school's standard is shown
- **THEN** the key date and the choice of the filling are disabled, and the page says that the school's standard has no calendar

### Requirement: A block names the blocks it needs

A block SHALL be able to name other blocks as what it needs: blocks of its own curriculum or of any other. A block SHALL NOT need itself, and a need that would close a circle SHALL be refused with the blocks of the circle. Needs SHALL belong to the school's standard: they SHALL hold for every class, and only a session acting as an admin SHALL set and remove them. Removing a block SHALL remove the needs that name it.

For the school's standard and for each class, with the places that hold there, a block SHALL be told as standing **before what it needs** when a block it needs stands in a later semester, and as standing **in the same semester** when it stands in the same one. A brick that stands before what it needs SHALL say so on the board, in words and with a sign, without being chosen. While a block is chosen, lines with arrow heads SHALL lead from each block it needs to it and from it to each block that needs it, the line of a block that stands before what it needs SHALL be told apart by more than its colour, and the bricks at the other ends SHALL be marked while the rest of the board steps back.

#### Scenario: JPA before SQL

- **WHEN** `JPA Basics` of `POSE` in `3 WS` needs `SQL: Joins und Unterabfragen` of `DBI`, which stands in `3 SS`
- **THEN** the brick `JPA Basics` says that it stands before what it needs, on the school's standard and in every class that has moved neither

#### Scenario: A class repairs it

- **WHEN** the class `4CHIF` has placed `SQL: Joins und Unterabfragen` in `2 SS`
- **THEN** the board of `4CHIF` tells nothing for `JPA Basics`, and the school's standard still does

#### Scenario: A class causes it

- **WHEN** `Microservices` of `POSE` in `5 WS` needs `Container und Container-Netzwerke` of `NVS` in `4 WS`, and a class places the latter in `5 SS`
- **THEN** the board of that class tells `Microservices` as standing before what it needs

#### Scenario: A circle

- **WHEN** `A` needs `B`, and an admin lets `B` need `A`
- **THEN** it is refused, and the answer names `A` and `B`

#### Scenario: A teacher sets a need

- **WHEN** a session that is not an admin adds a need to a block
- **THEN** it is refused

### Requirement: Choosing a subject or a block opens it in a sheet at the side

The page SHALL have a sheet beside the board. Choosing a brick, a subject's row head, or an entry of the sheet that names a block SHALL choose it; choosing it again, `Escape`, or for a block a click on the empty board SHALL take the choice back. The page's address SHALL carry what is shown and chosen, so that a link opens the same view.

With nothing chosen the sheet SHALL list what needs agreeing: the blocks that stand before what they need, each with the block it needs and where that stands; the blocks in the same semester as what they need; and, for a class, the blocks in which the class departs from the school, each with both places. Each list SHALL carry its count, SHALL say so when it is empty, and each entry SHALL choose its block. The sheet SHALL also say what the session may change here.

With a block chosen the sheet SHALL show: its title and subject; the legal competences whose competences it carries, each with its number and the grade and semester the regulation names; where the school teaches it, and whether that is brought forward or moved back against the regulation, wholly or in part; for a class where the class teaches it and whether it departs, with the control that returns it to the school's standard; for a class what is held and whether it is assessed by the key date; how to move it or who can; the blocks it needs and the blocks that need it, each with where it stands relative to this block; for an admin the means to add a need by searching the blocks of the programme's subjects and to remove one; a link to the block on its curriculum's page of its grade; and the competences it carries, grouped by their legal competences.

With a subject chosen the sheet SHALL show its full name, the grades it is taught in and its legal competences in order. Each legal competence SHALL show its number and name; the three layers as "Gesetz", "Schule" and the class's name, each with the grades the blocks that carry it stand in, and whether the class departs; for a class a word for its state by the key date; and its competences with their labels (see "Competences are entered on the board"). Opening a legal competence SHALL also list the blocks that carry it.

While the pointer or the focus stands on a legal competence in the sheet, the bricks that carry one of its competences SHALL be highlighted on the board; while it stands on a competence, the bricks that carry that competence, and the competence in the row of competences. The highlighting SHALL end when the pointer or the focus leaves.

#### Scenario: Nothing chosen on the board of a class

- **WHEN** a teacher opens the board of `5CHIF`, in which two blocks stand before what they need and the class departs in `Kubernetes`
- **THEN** the sheet lists the two with what they need, and `Kubernetes` with `Schule 4 SS, 5CHIF 5 WS`

#### Scenario: A block

- **WHEN** the teacher chooses `Kubernetes`
- **THEN** the sheet names the legal competences `4.1`, `4.2` and `5.3`, the places of the school and of the class, what is held, what it needs and what needs it, and the competences `4.1.4`, `4.2.5` and `5.3.4`

#### Scenario: Pointing at a legal competence

- **WHEN** `WMC` is chosen and the pointer stands on `4.2` in the sheet
- **THEN** every brick that carries a competence of `4.2` is highlighted, and no other

#### Scenario: A link

- **WHEN** the address of the page with `Kubernetes` chosen on the board of `5CHIF` is opened by another teacher who sees `5CHIF`
- **THEN** the board of `5CHIF` opens with `Kubernetes` chosen

### Requirement: Competences are entered on the board

While a subject is chosen, a row SHALL open below the subject's row that shows its competences (`competences`), each with its label and name in the semester of the block that carries it for what is shown: of the blocks that carry it, the first in the grade it is taught in, else the first of all; a competence no block carries SHALL stand in the first semester of the grade it is taught in. A competence a class struck SHALL not stand in that row.

A session that may change the layer shown (see "Who may change what") SHALL be able to:

- change the name of one competence in that row: a click SHALL turn that one, and no other, into a field; `Enter` and leaving the field SHALL save, `Escape` SHALL leave it as it was;
- in the sheet, open one legal competence of the chosen subject for editing, by its row or by the pencil that stands at it and is named after it, and there change the names of its competences, add one and remove one; the pencil SHALL tell whether the legal competence is open and SHALL stand only where the session may change; with a block chosen, change the names of and remove the competences the block carries.

On the school's standard these SHALL change the school's competences as `curriculum` and `competences` say, and removing one SHALL say how many ticks go with it and SHALL offer Undo. On the board of a class they SHALL change the class's layer (`competences`, "A class has a layer of competences of its own"): a changed name SHALL hold for the class alone, removing a competence of the school SHALL strike it for the class, and an added one SHALL be the class's own. The sheet and the row SHALL mark a competence the class changed, struck or added, in words with the class's name, SHALL show a struck one struck through, and SHALL offer for a changed and for a struck one the return to the school's, naming the school's wording. Every change SHALL be saved as it is made and announced.

A legal competence SHALL NOT be added, changed or removed on this page: that stays on the curriculum's first page (`curriculum-grades`).

#### Scenario: One field

- **WHEN** the teacher of `WMC` in `5CHIF` clicks `5.2.3 Message Queues und MQTT` in the row of competences
- **THEN** that competence is a field with its name selected, and every other is still text

#### Scenario: A class's wording

- **WHEN** the teacher changes it to `Message Queues, MQTT und Kafka` and presses `Enter`
- **THEN** `5CHIF` shows the new name marked "in der 5CHIF geändert", and the school and every other class show the old one

#### Scenario: Struck for a class

- **WHEN** the teacher removes `5.2.4 Parallele Algorithmen` on the board of `5CHIF`
- **THEN** the sheet shows it struck through and marked "in der 5CHIF gestrichen" with the control that takes it up again, the row of competences shows it no more, and the school keeps it

#### Scenario: Entered for the school

- **WHEN** an admin opens `2.1` of `DBI` on the school's standard and adds `Ein ER-Modell entwerfen`
- **THEN** it is a competence of `DBI` for every class, labelled `2.1.1`

#### Scenario: Read only

- **WHEN** a teacher looks at a subject on the board of `5CHIF` that is not theirs there
- **THEN** the competences are text, no control changes them, and the row says that it is for reading
