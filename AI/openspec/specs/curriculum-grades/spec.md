# curriculum-grades Specification

## Purpose
Lets one curriculum hold a subject over all its grades, and keeps the grade the regulation names for a competence apart from the grade the school teaches it in, so that each course works on its own grade.

## Requirements

### Requirement: A curriculum covers a subject over its grades

A curriculum (`curriculum`) SHALL stand for one subject over all the grades it is taught in. Each of its blocks SHALL belong to one grade, from 1 to 9, and within it to the first or the second semester; the blocks of one grade and semester SHALL be in an order of their own. A block without a grade SHALL be refused. A curriculum SHALL be allowed to hold blocks in some grades and none in others.

Who may read and change a curriculum SHALL stay as `curriculum` says.

#### Scenario: Two grades

- **WHEN** `WMC` holds the blocks `JPA` and `Kubernetes` in grade 4 and `LLMs` in grade 5
- **THEN** it is one curriculum, and each block is listed under its grade and semester

#### Scenario: A block is moved to another grade

- **WHEN** `Kubernetes` is moved from the first semester of grade 5 to the second semester of grade 4
- **THEN** it holds the items, notes and ticks it held, and the lesson plans and lesson logs that name its items still name them

#### Scenario: No grade

- **WHEN** a block is written without a grade
- **THEN** it is refused

### Requirement: The curriculum's first page plans the subject over its grades

A curriculum's page SHALL open on a view of the whole subject, built as the board of a class's curriculum is (`class-curriculum`): a band with the subject's name on its colour (`reader-course-colours`), its full name, the ways to its grades and to the boards that hold it; below it a grid with one column for each grade and semester that holds something, in order, named as the board names a semester (`4 SS`), with a way to add a grade; and a sheet at the side of the grid. The heads of the grid SHALL stay in place while it scrolls. The page SHALL carry the curriculum's name as its heading, and the grid SHALL hold, in this order from the top, what the work on a curriculum goes through:

1. the legal competences, each under the grade and semester the regulation names (`competences`);
2. the competences each legal competence is divided into;
3. the grade and semester the school teaches each legal competence and each competence in;
4. the blocks, by title alone, each a brick in the tint of the subject's colour, under the grade and semester they are taught in.

The first two SHALL stand in one row, where the regulation names them, the third in a row of its own, and the blocks in a third row. While nothing is chosen the sheet SHALL tell where the school departs from the regulation (see "The first page tells where the school departs from the regulation") and SHALL list the curriculum's lesson plans with their grades; a legal competence or a competence chosen in the grid SHALL open there with its fields, as `curriculum` says. On a narrow screen the grid SHALL show one grade at a time and the sheet SHALL stand below it.

On that page a session acting as an admin SHALL be able to add, change, reorder and remove legal competences and competences as `curriculum` says for its competences; to assign a legal competence or a competence to another grade and semester and to take the assignment back; and to add a block to a grade and semester, rename it, reorder it, move it to another grade or semester and remove it. Moving SHALL work by dragging and by keyboard, and every move by keyboard SHALL be announced (`planning-bricks`). Each change SHALL be saved as it is made, and a removal SHALL offer Undo. The items of a block SHALL NOT be shown or changed there: a block and a grade SHALL each lead to the grade's page (see "The curriculum's blocks are filled grade by grade").

The page SHALL be reachable by every teacher and refused to students, as the curriculum's other pages are. A teacher who is not an admin SHALL see all of it without the controls that change it, SHALL be told that the administration changes it, and SHALL be led to the board of their classes (`class-curriculum`) for what they change for a class. The page SHALL lead to the board of each programme that holds the curriculum (`study-programmes`).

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
- **THEN** every legal competence, competence and block is shown, none can be changed or moved, and a request that moves a block is refused

### Requirement: The first page tells where the school departs from the regulation

On the curriculum's first page, each grade SHALL tell for each legal competence the regulation names for it:

- which of its competences are taught in that grade, which are brought forward and which are moved back, each with the grade it is taught in (`competences`);
- that it has no competence, when it has none;
- which of its competences no page and no online test of any block carries;
- which of its competences are carried only by blocks of another grade than the one they are taught in, with that block and its grade.

A grade SHALL also list the competences that are taught in it and required in another, each with the grade the regulation names. All of this SHALL be derived when the page is shown, SHALL be stored nowhere, and SHALL be told in words and not by colour alone.

#### Scenario: Brought forward

- **WHEN** `5.1.3` is assigned to grade 4 and ticked on pages of the grade 4 block `Kubernetes`
- **THEN** grade 5 tells under `5.1` that `5.1.3` is taught in grade 4, and grade 4 lists `5.1.3` as required in grade 5

#### Scenario: Nothing carries it

- **WHEN** `4.2.1` is ticked on no page and no online test
- **THEN** grade 4 tells under `4.2` that nothing carries `4.2.1` yet

#### Scenario: Assigned to one grade, taught in another

- **WHEN** `5.1.3` is taught in grade 5 by its assignment and is ticked on pages of the grade 4 block `Kubernetes` alone
- **THEN** grade 5 tells that `5.1.3` is carried only by `Kubernetes` of grade 4

#### Scenario: A gap in the regulation's list

- **WHEN** legal competence `5.3` has no competence
- **THEN** grade 5 tells that `5.3` has none

### Requirement: The curriculum's blocks are filled grade by grade

The page of `curriculum` that shows blocks with their items, the ticks of the competences, the presentations still to assess and the lesson plans SHALL show one grade of the curriculum at a time: the blocks of that grade, the lesson plans of that grade (`lesson-forecast`), and as its competences those taught in that grade and every other competence ticked on an item of that grade. It SHALL be built as the board of a class's curriculum is (`class-curriculum`): a band with the subject's name on its colour, the ways to the other grades and the first page and the page's notices; below it the two semesters of the grade side by side as columns, named as the board names a semester (`4 WS`, `4 SS`), their heads in place while the blocks scroll, each block with its head in the tint of the subject's colour; and a sheet at the side that holds the grade's competences, its lesson plans and the presentations still to assess, or the tick boxes of a chosen brick (`curriculum`). On a narrow screen the semesters SHALL stand below each other and the sheet below them. It SHALL name its grade in its heading, SHALL offer the curriculum's other grades and its first page, and SHALL be opened from a course on the grade of that course. What a teacher can do on that page SHALL stay as `curriculum` says, within the grade.

#### Scenario: Grade 4 of WMC

- **WHEN** a teacher opens grade 4 of `WMC`
- **THEN** the page shows the blocks of grade 4 with their items, the lesson plans of grade 4 and the competences taught in grade 4, and none of grade 5

#### Scenario: A competence of another grade ticked here

- **WHEN** `5.1.3` is taught in grade 5 and ticked on a page of the grade 4 block `Kubernetes`
- **THEN** the sheet of grade 4 lists `5.1.3` among its competences, and the brick's mark names it

#### Scenario: From a course

- **WHEN** a teacher follows the link to the curriculum on the page of `WMC` of `5AHIF`
- **THEN** grade 5 of `WMC` opens

### Requirement: A course works on the grade of its class

The grade of a class SHALL be the leading digit of its name, from 1 to 9, and a class whose name starts with no such digit SHALL have none. The grade of a course SHALL be that of its class. It SHALL be read from the name wherever it is needed and SHALL be stored nowhere.

The blocks of a course's grade SHALL be the blocks of its curriculum that its class teaches in that grade: those the class places there (`class-curriculum`, "A class departs from the school and stores only the departure"), and those the school places there and the class places nowhere else. For a course with a grade, every page and tool that lists the blocks, the items, the planned graded work, the test slides or the lesson plans of the course's curriculum for that course SHALL list those of the blocks of the course's grade, and the lesson plans of that grade (`lesson-forecast`), and no others. A block the class places in the course's grade and the school in another SHALL be treated as any block of the grade: listed in the panel, counted in what is not planned yet, creating its graded work and asking for the tests of its slides; the panel SHALL say where the school has it. The lesson log's panel SHALL offer no way to take a block of another grade in: it SHALL lead to the board of the class instead.

The course SHALL **owe**:

- the competences the school teaches in its grade (`competences`), but for those the class struck and those that only blocks carry that the class teaches in another grade;
- the competences ticked on a page or an online test of a block that the class places in its grade and the school in another;
- the class's own competences taught in its grade (`competences`, "A class has a layer of competences of its own").

Every statement about competences not assessed in a course and about the coverage of a legal competence (`competences`) SHALL be limited to what the course owes, and the coverage SHALL be told for the legal competences that have a competence the course owes. A course without a grade SHALL work on the whole curriculum and SHALL owe all its competences but those its class struck.

A lesson plan that shows through in a course (`lesson-forecast`) SHALL show its entries whatever grade their items belong to. Graded work SHALL be created for a course only from items it is shown. A change of where a class teaches a block SHALL remove no entry of a lesson log and no gradebook column.

#### Scenario: A course of grade 4

- **WHEN** a teacher opens the lesson log of `WMC` of `4AHIF`, which uses `WMC`
- **THEN** the panel shows the blocks of grade 4, says what of them is not planned yet, and shows nothing of grade 5

#### Scenario: Brought forward and owed

- **WHEN** `5.1.3` is assigned to grade 4
- **THEN** `WMC` of `4AHIF` owes it and `WMC` of `5AHIF` does not, and the gradebook of `5AHIF` tells nothing as open for it

#### Scenario: A class without a digit

- **WHEN** the class `kolleg-a` has a course that uses `WMC`
- **THEN** the course's lesson log shows the blocks of every grade under their grades, and the course owes every competence of `WMC`

#### Scenario: The class is renamed

- **WHEN** an admin renames `4ahif` to `5ahif`
- **THEN** its courses work on grade 5 from the next reading on

#### Scenario: The class teaches Kubernetes in grade 5

- **WHEN** the school has `Kubernetes` in grade 4 and `5CHIF` places it in `5 WS`
- **THEN** the panel of `WMC` of `5CHIF` lists `Kubernetes` with the blocks of grade 5 and says that the school has it in `4 SS`, its test is created as graded work for `5CHIF`, and `5CHIF` owes the competences ticked on its pages

#### Scenario: Not owed in the grade it left

- **WHEN** `4.2.5` is taught in grade 4, only `Kubernetes` carries it, and the class that is `4CHIF` this year places `Kubernetes` in `5 WS`
- **THEN** `WMC` of `4CHIF` does not owe `4.2.5`, and its gradebook does not tell it as not assessed

#### Scenario: Another class

- **WHEN** `5BHIF` uses the same curriculum and has departed in nothing
- **THEN** its panel shows no `Kubernetes`, and it does not owe the competences of that block that are taught in grade 4

#### Scenario: Moved after planning

- **WHEN** `5CHIF` returns `Kubernetes` to the school's place after two of its pages are in the lesson log
- **THEN** the two entries stay in the lesson log, and the panel lists the block no more
