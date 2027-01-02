# class-curriculum Specification

## Purpose

Shows the curricula of all subjects of a study programme on one board of subjects and semesters, for the school's standard and for each class, keeps where a class departs from the school, tells what a class has held and assessed by a date, and tells where a block stands before what it needs from another subject.

## Requirements

### Requirement: One board shows all subjects of a programme over ten semesters

The exam module SHALL have a page that shows one study programme (`study-programmes`) as a board: one row for each subject of the table of lessons shown, in its order, and one column for each of the ten semesters of the grades 1 to 5. A subject's row SHALL start with a tile in the colour of the subject (`reader-course-colours`) that carries the curriculum's name, and the curriculum's full name beside it. A column SHALL be headed by its grade and `WS` or `SS` (`4 WS`, `4 SS`); a semester SHALL never be written as a grade, a full stop and a number, because that is how legal competences are numbered. The first column of each grade SHALL be set apart from the grade before it.

Each block of a subject's curriculum SHALL stand as a brick with its title in the cell of its subject and of the grade and semester it is taught in, in the order of the blocks of that cell. A cell of a grade the table shown names no lessons for SHALL be shown as not taught and SHALL take no brick. A block that stands in such a grade SHALL still be shown there, and SHALL be told as standing outside the table of lessons.

The page SHALL show one of three things: the school's standard of a programme, one line (`curriculum-lines`) of a subject of that programme, or one class of that programme. It SHALL offer the change between the school's standard, the lines of the programme's subjects, each named with its subject, and the classes the session sees, and between the programmes. Shown a line, the board SHALL show the line's subject as the line has it and every other subject as the school has it. Its heading SHALL name what is shown, a line with its subject and its owners. The board of a class SHALL show the table of lessons and the legal competences that hold for the class (`regulations`). The board of the school's standard and of a line SHALL show those of one starting year: where the programme or one of its subjects holds more than one table or regulation, the page SHALL offer the ranges of starting years between which something changes, SHALL open on the range of the classes that start in the current school year, for a line on that range or the one nearest to it in which the line's regulation holds, and its address SHALL carry the choice. Ranges in which the line shown does not hold SHALL NOT be offered on its board. With one table and one regulation each, nothing of this SHALL be shown.

The subject column and the head of the columns SHALL stay in place while the board is scrolled. On a narrow screen the board SHALL scroll sideways and the sheet at the side (see "Choosing a subject or a block opens it in a sheet at the side") SHALL stand below it. The page SHALL read in the light and in the dark scheme, and nothing on it SHALL be told by colour alone.

The page SHALL be reachable from a class's page for that class, and from the list of curricula for the school's standard, and from the bar's Planning list on every teacher page (`exam-navigation`).

#### Scenario: The school's standard of Informatik

- **WHEN** a teacher opens the school's standard of `Informatik`, in which `WMC` is taught in the grades 4 and 5
- **THEN** the board has a row for each subject of `Informatik` and ten columns from `1 WS` to `5 SS`, the row of `WMC` shows its six cells of the grades 1 to 3 as not taught, and the block `Kubernetes` stands in `4 SS`

#### Scenario: A line

- **WHEN** a teacher chooses the line `Standard` of `WMC` on the board of `Informatik`
- **THEN** the heading names `WMC`, `Standard` and its owners, the row of `WMC` shows the blocks where `Standard` places them, and every other row shows the school's standard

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

#### Scenario: The standard for the new classes

- **WHEN** `Informatik` holds a table from 2028 on, `WMC` a regulation from 2029 on, and a teacher opens the school's standard
- **THEN** the page offers the starting years up to 2027, 2028, and from 2029 on, and each shows its table and its legal competences over the same blocks

#### Scenario: Two classes, two tables

- **WHEN** in 2031/32 a teacher opens the boards of `4AHIF`, started in 2028, and of `5AHIF`, started in 2027
- **THEN** `4AHIF` shows the subjects and lessons of the table from 2028 on and `5AHIF` those of the first

### Requirement: The board shows where a line or a class departs from the school

The board SHALL show three layers: what the regulation names, the school's standard, and the line or the class shown. The school's standard SHALL be the curricula's blocks as they are placed (`curriculum`, `curriculum-grades`). A line SHALL teach a block where it places it, else where the school does (`curriculum-lines`, "A line places blocks where the school does not"). A class SHALL teach a block where the line it follows teaches it, or, planned for itself, where its own copy does (`curriculum-lines`, "A class follows a line"). A grade the programme names no lessons of the subject for SHALL be refused as a place of a line and of a class.

On the board of a line and of a class, a block that stands elsewhere than the school has it SHALL stand in that place and SHALL say in words where the school has it (`Schule: 4 SS`); in the school's place a marker SHALL name the block and where it stands in the layer shown; and one curved arrow SHALL lead from the school's place to that place, whoever moved the block: the line the class follows, or the class itself. The arrow SHALL be shown without anything being chosen. Within a cell, a block moved there SHALL stand after the blocks the school has there.

A change of where a class teaches a block SHALL change nothing in the block: not its items, its lesson plans or its prerequisites. What a class is taught SHALL hold in each of its school years, SHALL stay when a school year is closed, and SHALL be changeable afterwards for the class's later years.

#### Scenario: Kubernetes in grade 5

- **WHEN** the school has `Kubernetes` of `WMC` in `4 SS` and the class `5CHIF`, planned for itself, places it in `5 WS`
- **THEN** the board of `5CHIF` shows `Kubernetes` in `5 WS` with `Schule: 4 SS`, a marker in `4 SS` and an arrow from the one to the other, and the boards of the school and of `5BHIF` show it in `4 SS`

#### Scenario: Moved by the line

- **WHEN** `4AHIF` follows the line `Maier`, which places `Docker` in `4 SS`, and the school has it in `4 WS`
- **THEN** the board of `4AHIF` shows `Docker` in `4 SS` with `Schule: 4 WS` and one arrow, as the board of `Maier` does

#### Scenario: The school moves a block the class left alone

- **WHEN** an admin moves `Docker` of the school from `4 WS` to `4 SS`
- **THEN** every line and every class that holds no place of its own for `Docker` shows it in `4 SS`

#### Scenario: The school moves a block the class moved

- **WHEN** an admin moves `Kubernetes` of the school to `5 WS`, where `5CHIF` has it
- **THEN** the board of `5CHIF` shows `Kubernetes` in `5 WS` without a marker and without an arrow

#### Scenario: Back to the school

- **WHEN** the teacher chooses "back to the school's standard" on `Kubernetes` of `5CHIF`
- **THEN** the block stands in `4 SS` for `5CHIF`, and no arrow is shown for it

#### Scenario: The next school year

- **WHEN** `4CHIF` places `Kubernetes` in `5 WS` in `2026/27` and is `5CHIF` in `2027/28`
- **THEN** the board of `5CHIF` shows it there without anything being entered again

### Requirement: Blocks are moved on the board

A session that may change a layer (see "Who may change what") SHALL be able to move a block of that layer to another semester of its subject's row by dragging its brick, and by the keyboard with `Alt` and the left or right arrow, one column at a time. On the school's standard the move SHALL change the block's grade and semester (`curriculum-grades`); on the board of a line it SHALL change the line's place of the block; on the board of a class it SHALL change the class's planning, which cuts the class loose from its line when it still follows one (`curriculum-lines`, "A class that is planned for itself holds a copy"). A move SHALL be saved as it is made, SHALL be announced with the block's title, whose layer it changed and the new grade and semester, and SHALL offer Undo. The brick SHALL keep the focus after a move by the keyboard. While a brick is dragged, the cells it can land in SHALL be marked, and a cell of another subject or of a grade that is not taught SHALL take no brick.

A session that may not change a layer SHALL see its bricks without the means to move them, and the sheet SHALL say who can.

#### Scenario: By keyboard

- **WHEN** the teacher of `WMC` in `5CHIF` puts the focus on `Kubernetes` in `4 SS` and presses `Alt` and the right arrow
- **THEN** the block stands in `5 WS` for `5CHIF`, the page announces "Kubernetes steht für die 5CHIF jetzt in 5 WS." with Undo, and the brick has the focus

#### Scenario: On a line

- **WHEN** an owner of `Standard` moves `Docker` to `4 SS` on the board of `Standard`
- **THEN** `Docker` stands in `4 SS` for `Standard` and for every class that follows it, and the school's standard is unchanged

#### Scenario: Undo

- **WHEN** the teacher chooses Undo
- **THEN** the block stands where it stood, and the layer is as it was before the move

#### Scenario: Another subject's row

- **WHEN** a brick of `WMC` is dragged over a cell of `POSE`
- **THEN** the cell is not marked, and dropping it there changes nothing

#### Scenario: Not the session's subject

- **WHEN** a teacher who teaches `WMC` in `5CHIF` looks at `DBI` on the board of `5CHIF`
- **THEN** the bricks of `DBI` cannot be dragged, and a request that moves one is refused

### Requirement: Who may change what

A session acting as an admin SHALL be able to change the school's standard, every line and the planning of every class.

A session that acts as a teacher and not as an admin SHALL be able to read the school's standard of every programme, every line, and the board of each class it sees (`class-teachers`); the board of any other class SHALL be answered as a path with nothing behind it. It SHALL be able to change nothing of the school's standard on this page. It SHALL be able to change a line as `curriculum-lines`, "Who may change a line", says: the lines it owns. It SHALL be able to change a class's planning of one subject (the line the class follows, the places of its blocks, its competences and what its blocks cover, see "Competences are entered on the board") when it sees the class and the timetable (`course-timetable`) of a course that uses that subject's curriculum, in the class of the current school year that belongs to that class over the years, names it in a lesson. A write it may not make SHALL be refused and SHALL change nothing. The row of each subject the session may change in the layer shown SHALL say so ("dein Fach" for a class, "deine Vorlage" for a line).

A student SHALL be refused the page and its data.

#### Scenario: The teacher's subject

- **WHEN** `gunter` has a lesson in the timetable of `WMC` of `5CHIF` in the current school year
- **THEN** on the board of `5CHIF` `gunter` moves blocks of `WMC` and changes its competences for `5CHIF`, and the row of `WMC` says "dein Fach"

#### Scenario: Entered in the class, without a lesson in the subject

- **WHEN** `amaier` is entered in `5CHIF` and has lessons in `AM` alone
- **THEN** `amaier` sees the whole board of `5CHIF` and a request of `amaier` that moves a block of `WMC` for `5CHIF` is refused

#### Scenario: A line of a colleague

- **WHEN** `amaier` opens the board of the line `Standard` of `WMC`, which `gunter` and `franz` own
- **THEN** no brick can be moved, the sheet names `gunter` and `franz` and offers to copy the line, and a request that moves a block of it is refused

#### Scenario: The school's standard

- **WHEN** a teacher who is not an admin opens the school's standard and tries to move a block
- **THEN** no brick can be moved, the sheet says that the administration changes the school's standard, and a request that moves one is refused

#### Scenario: A class the teacher does not see

- **WHEN** a teacher not entered in `3AHIF` opens the board of `3AHIF` by its address
- **THEN** the page is answered as a path with nothing behind it

#### Scenario: An admin

- **WHEN** an admin opens the board of `5CHIF`
- **THEN** every brick can be moved and every competence changed, for the class, on every line, and on the school's standard for the school

### Requirement: A key date tells what a class has held and assessed

On the board of a class each column SHALL name the school year the class is or was in that grade in (`25/26`), also for a school year the instance does not hold yet, and the semester that runs today SHALL be marked in words. The page SHALL have a key date: today when the page opens, set by a date field, by a slider over the class's school years the instance holds, and by a control that returns to today. A line through the board SHALL mark the key date at its share of its semester (`school-calendar`), with the date written on it.

The filling of a brick SHALL tell one of two things, chosen on the page: **held** or **assessed**, each by the key date and for that class.

- Held: the share of the block's page items and online tests that the class's line uses (`block-page-offers`, "A line takes an offer and leaves a page out") - in a semester shown by an earlier line, that line - that the lesson logs (`lesson-plan`) of the class's courses that use the curriculum hold as held in a lesson on or before the key date, in any of the class's school years. A page or an online test the line does not use SHALL count on neither side, also when a lesson holds it as held. The brick SHALL say "gehalten" when all are held, the numbers (`3/7`) when some are, and "offen" with the numbers when the key date lies after the end of the block's semester for that class and not all are held. An item done earlier in a course (`course-done-earlier`) SHALL count as held. A page or an online test that one of those courses marks as not done, on purpose (`course-not-done`), and that none of them holds as held in a lesson on or before the key date or marks as done earlier, SHALL count on neither side; the sheet of the block SHALL say how many there are and name them. A block of which the line uses no page and no online test, or none but such, SHALL have no filling and no word in this view.
- Assessed: the share of the competences the block covers for that class (`curriculum-lines`, "A block covers competences in a line") that are assessed in one of those courses (`competences`, "A student's missing assessments are told to teachers") by a gradebook column dated on or before the key date. The brick SHALL say "beurteilt" when all are, and "nicht beurteilt" when the key date lies after the end of the block's semester for that class and not all are. A block that carries no competence SHALL have no filling and no word in this view.

Both SHALL be computed when the page shows them, SHALL be stored nowhere, and SHALL read closed school years as well as the open one. The school's standard and a line SHALL have no key date, no date line and no filling, and the page SHALL say why.

#### Scenario: Half way through a block

- **WHEN** the block `Quarkus` of `4 WS` holds seven pages, and the lesson log of `WMC` of `4CHIF` holds three of them as held by the key date
- **THEN** the brick is filled to three sevenths and says `3/7`

#### Scenario: Left open

- **WHEN** the key date lies in `4 SS` and five of the seven are held
- **THEN** the brick says "offen 5/7"

#### Scenario: An offer nobody took

- **WHEN** `4CHIF` held all seven pages of `Quarkus`, and a teacher then adds an eighth page to `Quarkus` as an offer, which the line of `4CHIF` does not take
- **THEN** the brick says "gehalten", as before

#### Scenario: A page left out

- **WHEN** the line of `4CHIF` leaves one of the seven pages out, and the class held the other six
- **THEN** the brick says "gehalten"

#### Scenario: A deepening not done on purpose

- **WHEN** `Kubernetes` holds six pages the line of `4BHIF` uses, the course of `WMC` of `4BHIF` marks `(06) Complex Deployment (PRES)` as not done, and the class held the other five
- **THEN** the brick says "gehalten", and the sheet of `Kubernetes` says that one page was not done on purpose and names it

#### Scenario: Held all the same

- **WHEN** a lesson of `4BHIF` before the key date holds `Complex Deployment` as held although it is marked as not done
- **THEN** it counts as held, and the brick counts six pages

#### Scenario: Last year

- **WHEN** a teacher sets the key date of `5CHIF` to a day in `2025/26`, a closed school year in which the class was `4CHIF`
- **THEN** the line stands in the column of grade 4, and the fillings tell what the lesson logs and gradebooks of `4CHIF` held by that day

#### Scenario: Assessed

- **WHEN** the filling is set to assessed, and `Kubernetes` carries `4.1.4`, `4.2.5` and `5.3.4`, of which columns with results dated before the key date assess two
- **THEN** the brick is filled to two thirds

#### Scenario: The school's standard

- **WHEN** the school's standard or a line is shown
- **THEN** the key date and the choice of the filling are disabled, and the page says that only a class has a calendar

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

With nothing chosen the sheet SHALL list what needs agreeing: the blocks that stand before what they need, each with the block it needs and where that stands; the blocks in the same semester as what they need; and, for a line and for a class, the blocks that stand elsewhere than the school has them, each with both places. Each list SHALL carry its count, SHALL say so when it is empty, and each entry SHALL choose its block. The sheet SHALL also say what the session may change here.

With a block chosen the sheet SHALL show: its title and subject; the legal competences whose competences it carries, each with its number and the grade and semester the regulation names; where the school teaches it, and whether that is brought forward or moved back against the regulation, wholly or in part; for a line and for a class where it is taught there and whether that departs from the school, with the control that returns it to the school's place; for a class what is held and whether it is assessed by the key date; how to move it or who can; the blocks it needs and the blocks that need it, each with where it stands relative to this block; for an admin the means to add a need by searching the blocks of the programme's subjects and to remove one; a link to the block on its curriculum's page of its grade; and the competences it covers in the line shown (`curriculum-lines`), grouped by their legal competences, with, for a session that may change the layer shown, the means to add a competence of the line to what the block covers and to take one away. On the school's standard the sheet SHALL say that competences belong to lines and SHALL name the curriculum's default line.

With a subject chosen the sheet SHALL show its full name, the grades it is taught in and its legal competences in order. For a class it SHALL first say which line the class follows in the subject, or that the class is planned for itself, since when and copied from which line, and SHALL offer, to a session that may change the subject in the class, the choice of a line, with the proposed lines first, and the way back to a line (`curriculum-lines`). Each legal competence SHALL show its number and name; the layers as "Gesetz", "Schule" and the line's or the class's name, each with the grades the blocks that carry it stand in, and whether the layer shown departs from the school; for a class a word for its state by the key date; and its competences with their labels (see "Competences are entered on the board"). Opening a legal competence SHALL also list the blocks that carry it.

While the pointer or the focus stands on a legal competence in the sheet, the bricks that carry one of its competences SHALL be highlighted on the board; while it stands on a competence, the bricks that carry that competence, and the competence in the row of competences. The highlighting SHALL end when the pointer or the focus leaves.

#### Scenario: Nothing chosen on the board of a class

- **WHEN** a teacher opens the board of `5CHIF`, in which two blocks stand before what they need and the class departs in `Kubernetes`
- **THEN** the sheet lists the two with what they need, and `Kubernetes` with `Schule 4 SS, 5CHIF 5 WS`

#### Scenario: A subject of a class

- **WHEN** the teacher chooses `WMC` on the board of `5CHIF`, which is planned for itself
- **THEN** the sheet says "eigene Planung seit 31.12.2026, kopiert von Standard" and offers the way back to a line

#### Scenario: What a block covers

- **WHEN** an owner of `Standard` chooses `Docker` on the board of `Standard` and adds `4.1.4` to what it covers
- **THEN** `Docker` carries `4.1.4` in `Standard`, and the sheet lists it under `4.1`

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

While a subject is chosen on the board of a line or of a class, a row SHALL open below the subject's row that shows the competences of the layer shown (`competences`, `curriculum-lines`), each with its label and name in the semester of the block that covers it there: of the blocks that cover it, the first in the grade it is taught in, else the first of all; a competence no block covers SHALL stand in the first semester of the grade it is taught in. On the school's standard the row SHALL show no competence and SHALL say that competences belong to lines, naming the curriculum's default line with the way to its board.

A session that may change the layer shown (see "Who may change what") SHALL be able to:

- change the name of one competence in that row: a click SHALL turn that one, and no other, into a field; `Enter` and leaving the field SHALL save, `Escape` SHALL leave it as it was;
- in the sheet, open one legal competence of the chosen subject for editing, by its row or by the pencil that stands at it and is named after it, and there change the names of its competences, add one and remove one; the pencil SHALL tell whether the legal competence is open and SHALL stand only where the session may change; with a block chosen, change the names of the competences the block covers, add one of the line's competences or a new one to what it covers, and take one away from what it covers without removing it from the line.

On the board of a line these SHALL change the line's competences and links (`curriculum-lines`). On the board of a class they SHALL change the class's planning: a class that still follows a line SHALL be cut loose by the first of them, and the page SHALL announce it with the line's name and Undo. Removing a competence SHALL say how many ticks go with it and SHALL offer Undo. A class planned for itself SHALL show, for each competence, whether its copy words it differently than the line it was copied from, or holds it alone, in words. Every change SHALL be saved as it is made and announced.

A legal competence SHALL NOT be added, changed or removed on this page: that stays on the curriculum's first page (`curriculum-grades`).

#### Scenario: One field

- **WHEN** the teacher of `WMC` in `5CHIF` clicks `5.2.3 Message Queues und MQTT` in the row of competences
- **THEN** that competence is a field with its name selected, and every other is still text

#### Scenario: A class's wording

- **WHEN** the teacher changes it to `Message Queues, MQTT und Kafka` and presses `Enter`, and `5CHIF` followed `Standard` until then
- **THEN** `5CHIF` is planned for itself and shows the new name marked as worded differently than `Standard`, and `Standard` and every class that follows it show the old one

#### Scenario: Struck for a class

- **WHEN** the teacher removes `5.2.4 Parallele Algorithmen` on the board of `5CHIF`
- **THEN** the row of competences and the sheet of `5CHIF` show it no more, `WMC` of `5CHIF` owes it no more, and `Standard` keeps it

#### Scenario: Entered in a line

- **WHEN** an owner of the line `Gunter` of `DBI` opens `2.1` on the board of `Gunter` and adds `Ein ER-Modell entwerfen`
- **THEN** it is a competence of `Gunter` for every class that follows it, labelled `2.1.1`

#### Scenario: Entered for the school

- **WHEN** an admin chooses `WMC` on the school's standard
- **THEN** the row shows no competence and no field to add one, says that competences belong to lines and leads to the board of `Standard`

#### Scenario: Read only

- **WHEN** a teacher looks at a subject on the board of `5CHIF` that is not theirs there
- **THEN** the competences are text, no control changes them, and the row says that it is for reading

### Requirement: The board offers blocks at the side and marks what is left out

On the board, the row of a subject whose curriculum holds offered blocks (`subject-blocks`) SHALL end in a tray named "Angebote" that holds, as bricks, the offered blocks the layer shown does not take, each with its title and the semester it is meant for. A brick in the tray SHALL be told apart from a taught block in words and by its outline, not by colour alone. The tray SHALL also hold the way to add an offered block, which asks for a title and a semester of the subject, for every teacher. A subject without offered blocks SHALL show the tray only as that way, and a student SHALL never be shown the board. On a narrow screen the tray SHALL stand below the subject's row.

On the board of a line and of a class, a session that may change the layer (see "Who may change what") SHALL be able to:

- **take** an offered block, by dragging its brick from the tray into a semester of the subject's row, by the keyboard as a block is moved (`planning-bricks`), and by "Nehmen" in the block's sheet, which places it where it is meant for;
- **give it back**, by dragging it into the tray and by "Zurückgeben" in its sheet;
- **leave a block of the school's standard out**, by "Weglassen" in its sheet;
- **teach it again**, by "Wieder unterrichten" in the sheet of its mark.

A block the layer takes SHALL stand in its semester as any block and SHALL say in words that it is not in the school's standard. A block the layer leaves out SHALL NOT stand among the blocks of its semester: in the place where the school has it a mark SHALL name the block and say that it is left out, built as the marker of a moved block is, and no arrow SHALL lead from it. Choosing the mark SHALL open the block's sheet.

Each of the four SHALL be saved as it is made, SHALL be announced, and SHALL offer Undo. After leaving out and giving back the announcement SHALL name the competences that are missing by it (`subject-blocks`). On the board of a class that still follows a line each SHALL cut the class loose, and the announcement SHALL say so, as for a block that is moved.

On the board of the school's standard the tray SHALL show every offered block for reading. A session acting as an admin SHALL be able to make an offered block a block of the school's standard by dragging it into a semester and in its sheet, and a block of the school's standard an offered block in its sheet; the latter SHALL first name the lines and classes that would stop teaching it and ask for a confirmation.

The sheet of a block SHALL say, for the layer shown, whether the block is in the school's standard or offered, whether the layer uses it, and, for a block the layer uses, each block it needs that the layer does not use. The sheet of a subject SHALL list the competences missing in the layer shown, each with the blocks that would cover it.

#### Scenario: The tray of WMC

- **WHEN** `WMC` holds the offered blocks `Podman` and `Flutter`, and a teacher opens the board of `Maier`, which takes `Podman`
- **THEN** the tray of the row `WMC` holds `Flutter`, and `Podman` stands in `4 WS` and says that it is not in the school's standard

#### Scenario: Taking by dragging

- **WHEN** an owner of `Maier` drags `Flutter` from the tray into `4 SS`
- **THEN** `Flutter` stands in `4 SS` for `Maier`, the tray of `Maier` is empty, and Undo puts it back

#### Scenario: Leaving Docker out

- **WHEN** the owner chooses `Docker` on the board of `Maier` and then "Weglassen"
- **THEN** `4 WS` shows a mark "Docker, weggelassen" in place of the brick, the announcement names `4.1.4` and `4.2.5` as missing, and the row of competences marks the two as missing

#### Scenario: A class that follows

- **WHEN** the teacher of `WMC` in `4BHIF`, which follows `Standard`, leaves `Kubernetes` out on the board of `4BHIF`
- **THEN** the board says that `4BHIF` is planned for itself from now on, and Undo lets it follow `Standard` again with `Kubernetes`

#### Scenario: Not allowed

- **WHEN** a teacher who neither owns `Maier` nor is an admin opens the board of `Maier`
- **THEN** no brick can be dragged out of the tray, the sheets offer neither "Nehmen" nor "Weglassen", and the way to add an offered block is there

#### Scenario: Adding from the board

- **WHEN** that teacher chooses "Block anbieten" in the tray of `WMC`, types `Bun` and chooses `4 SS`
- **THEN** `Bun` is an offered block of `WMC` and stands in the tray on every board that shows `WMC`

#### Scenario: Out of the standard

- **WHEN** an admin chooses "Aus dem Standard nehmen" on `Kubernetes` on the board of the school's standard
- **THEN** the sheet names the lines and classes that would stop teaching it, and nothing changes until the admin confirms

#### Scenario: By keyboard

- **WHEN** the owner focuses `Flutter` in the tray and moves it with `Alt` and the left arrow key
- **THEN** it stands in the last semester of the row, and the move is announced

### Requirement: The board of a class shows each semester by the line that held in it

On the board of a class, each subject's row SHALL show each semester by the line that held for the class in that subject on the last day of that semester, and the semester that runs today and every later one by the line that holds today (`line-takeover`, "A class's line holds from a day"). A class with one stretch SHALL be shown as before this requirement.

In a semester shown by an earlier line, the blocks SHALL stand where that line had them, the marks of blocks left out and the competences under the semester SHALL be that line's, and the filling by the key date SHALL count, for assessed, the competences the block covered in that line. Such a semester SHALL say which line it shows. Nothing SHALL be changeable there: moving a block within, into or out of such a semester, taking or leaving a block there and changing what a block covers there SHALL be refused, and the page SHALL say that the class followed another line until the day the stretch ended.

In the semester a change of line falls in, the blocks the earlier line had there and of which a page or an online test was held before the day of the change SHALL be shown too, marked as of the earlier line, unless the line that holds today has them there itself.

A block the line that holds today teaches in a semester shown by an earlier line SHALL NOT be drawn there. When the class has not held every page and online test of it, it SHALL be told as **open from the takeover** (`line-takeover`, "What a class had is compared with what a line expects"): the subject's row head SHALL carry the number of such blocks, and the sheet of the subject SHALL list them with what is held of each. Placing such a block in a semester from the change on SHALL be a change of the class's own (`curriculum-lines`, "A class that is planned for itself holds a copy").

A block MAY so stand twice in a row: in an earlier semester where the class was taught it, and later where the line that holds today has it. The later brick SHALL be filled by what is held as any brick is.

Each change of line SHALL be marked in its subject's row at its day, at the day's share of its semester, with the day and the names of the two lines.

#### Scenario: Grade 4 stays

- **WHEN** `5CHIF` followed `Standard` until 12.09.2027 and follows `Maier` since, and `Maier` has `Docker` in `4 SS` where `Standard` had it in `4 WS`
- **THEN** the board of `5CHIF` shows `Docker` in `4 WS` with what was held of it, the semesters of grades 1 to 4 say `Standard`, and the row of `WMC` carries a mark at 13.09.2027 that names `Standard` and `Maier`

#### Scenario: Open from the takeover

- **WHEN** `Maier` teaches `Podman` in `4 WS`, and `5CHIF` has held nothing of it
- **THEN** `Podman` stands in no semester, the row head of `WMC` says that one block is open from the takeover, and the sheet of `WMC` lists `Podman` with `0/6`

#### Scenario: Placing what is open

- **WHEN** the teacher of `WMC` places `Podman` in `5 WS` for `5CHIF`
- **THEN** `5CHIF` is planned for itself from then on, copied from `Maier`, `Podman` stands in `5 WS`, and nothing is open from the takeover any more

#### Scenario: Twice

- **WHEN** `4CHIF` held all of `Kubernetes` in `4 SS` under `Standard`, and `Maier` teaches it in `5 WS`
- **THEN** `Kubernetes` stands in `4 SS` and in `5 WS`, and both bricks say "gehalten"

#### Scenario: A change in March

- **WHEN** `4AHIF` changes from `Standard` to `Maier` on 15.03.2027, three pages of `JPA` were held in February in `4 SS`, and `Maier` teaches `JPA` in `5 WS`
- **THEN** `4 SS` shows the blocks `Maier` has there and `JPA` as of `Standard`, and the mark stands in `4 SS` at 15.03.2027

#### Scenario: Moving into the past

- **WHEN** the teacher drags a block of `5 WS` into `4 SS` on the board of `5CHIF`
- **THEN** it is refused, and the page says that `5CHIF` followed `Standard` until 12.09.2027

#### Scenario: One stretch

- **WHEN** `4BHIF` has followed `Standard` from the start
- **THEN** its board shows no mark, names no line at a semester, and every block can be moved as before

### Requirement: The sheet of a subject holds the history of a class's lines and the change with its day

With a subject chosen on the board of a class, the sheet SHALL list the class's stretches in that subject (`line-takeover`): each with its days, the line's name or that the class was planned for itself, the line a copy was made from, and for an ended stretch the day its copy was made. A class with one stretch SHALL be told as before this requirement.

The choice of a line SHALL ask from when it holds: for the whole stretch that holds today, or from a day on, with a field for the day that starts at today and accepts only the days a change accepts. Before the choice is confirmed the sheet SHALL show the comparison for that line and day (`line-takeover`, "What a class had is compared with what a line expects"): the blocks that are open, held already and not taught by the line, each with its numbers, and the legal competences with what the class had and what the line expects, those with something open first. A choice for the whole stretch of a class planned for itself SHALL still name what goes (`curriculum-lines`); a choice from a day on SHALL say that nothing is lost.

After a change the sheet SHALL keep showing the comparison of the last change, and SHALL offer, to a session that may change the subject in the class, to move its day and to take it back (`line-takeover`, "The last change of line can be corrected"). A block told as held already SHALL carry a link to the course of the current school year, where it can be marked as done earlier (`course-done-earlier`).

A session that may not change the subject in the class SHALL read all of this and SHALL be offered none of the controls, and the sheet SHALL say who can.

#### Scenario: The history

- **WHEN** a teacher chooses `WMC` on the board of `5CHIF`, which followed `Standard` until 12.09.2027 and follows `Maier` since
- **THEN** the sheet says "seit 13.09.2027: Maier" and "bis 12.09.2027: Standard, Stand vom 13.09.2027"

#### Scenario: Compared before it is chosen

- **WHEN** the teacher of `WMC` in `5CHIF` picks `Maier` in the choice of a line and leaves the day at today
- **THEN** the sheet shows `Podman` as open, `Kubernetes` as held already and `Docker` as not taught by the line, says that nothing is lost, and nothing has changed yet

#### Scenario: Confirmed

- **WHEN** the teacher confirms
- **THEN** `5CHIF` follows `Maier` from today, the page announces it with Undo, and the board shows the mark

#### Scenario: A day that is refused

- **WHEN** the teacher sets the day to one in the closed year `2025/26`
- **THEN** the field says that the day must lie in an open school year, and the choice cannot be confirmed

#### Scenario: Not this teacher's subject

- **WHEN** a teacher who has lessons in `AM` alone in `5CHIF` chooses `WMC`
- **THEN** the sheet shows the history and the comparison of the last change, offers no control, and names who can change it
