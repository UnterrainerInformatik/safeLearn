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

A curriculum's page SHALL open on a view of the whole subject: one column for each grade and semester that holds something, in order, and a way to add a grade. It SHALL carry the curriculum's name as its heading and, in this order, what the work on a curriculum goes through:

1. the legal competences, each under the grade and semester the regulation names (`competences`);
2. the competences each legal competence is divided into;
3. the grade and semester the school teaches each legal competence and each competence in;
4. the blocks, by title alone, under the grade and semester they are taught in.

On that page a teacher SHALL be able to add, change, reorder and remove legal competences and competences as `curriculum` says for its competences; to assign a legal competence or a competence to another grade and semester and to take the assignment back; and to add a block to a grade and semester, rename it, reorder it, move it to another grade or semester and remove it. Moving SHALL work by dragging and by keyboard, and every move by keyboard SHALL be announced (`planning-bricks`). Each change SHALL be saved as it is made, and a removal SHALL offer Undo. The items of a block SHALL NOT be shown or changed there: a block and a grade SHALL each lead to the grade's page (see "The curriculum's blocks are filled grade by grade").

The page SHALL be reachable by every teacher and refused to students, as the curriculum's other pages are.

#### Scenario: A new subject

- **WHEN** a teacher creates the curriculum `POSE` and opens it
- **THEN** the page says that it holds nothing yet and leads on to entering the legal competences (`exam-ui-conventions`)

#### Scenario: Placing a block

- **WHEN** a teacher adds the block `OAuth` to the second semester of grade 4 and drags it before `Kubernetes`
- **THEN** grade 4 lists `OAuth` before `Kubernetes` in its second semester, on this page, on the grade's page and in the panels of the lesson plans and lesson logs of grade 4

#### Scenario: By keyboard

- **WHEN** a teacher moves the block `Kubernetes`, which stands in the first semester of grade 5, one column to the left with the keyboard
- **THEN** it stands in the second semester of grade 4, and the move is announced with the block's title and its new grade and semester

#### Scenario: A student asks

- **WHEN** a student asks for that page or its data
- **THEN** the request is refused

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

The page of `curriculum` that shows blocks with their items, the columns of competences with their ticks, the presentations still to assess and the lesson plans SHALL show one grade of the curriculum at a time: the blocks of that grade, the lesson plans of that grade (`lesson-forecast`), and as columns the competences taught in that grade and every other competence ticked on an item of that grade. It SHALL name its grade in its heading, SHALL offer the curriculum's other grades and its first page, and SHALL be opened from a course on the grade of that course. What a teacher can do on that page SHALL stay as `curriculum` says, within the grade.

#### Scenario: Grade 4 of WMC

- **WHEN** a teacher opens grade 4 of `WMC`
- **THEN** the page shows the blocks of grade 4 with their items, the lesson plans of grade 4 and the competences taught in grade 4, and none of grade 5

#### Scenario: A competence of another grade ticked here

- **WHEN** `5.1.3` is taught in grade 5 and ticked on a page of the grade 4 block `Kubernetes`
- **THEN** the page of grade 4 shows a column for `5.1.3`, marked in words as taught in grade 5

#### Scenario: From a course

- **WHEN** a teacher follows the link to the curriculum on the page of `WMC` of `5AHIF`
- **THEN** grade 5 of `WMC` opens

### Requirement: A course works on the grade of its class

The grade of a class SHALL be the leading digit of its name, from 1 to 9, and a class whose name starts with no such digit SHALL have none. The grade of a course SHALL be that of its class. It SHALL be read from the name wherever it is needed and SHALL be stored nowhere.

For a course with a grade, every page and tool that lists the blocks, the items, the planned graded work, the test slides or the lesson plans of the course's curriculum for that course SHALL list those of the course's grade and of the blocks the course takes in (see "A course takes in blocks of another grade"), and no others. The course SHALL **owe** the competences taught in its grade and the competences ticked on a page or an online test of a block it takes in; every statement about competences not assessed in a course and about the coverage of a legal competence (`competences`) SHALL be limited to what the course owes, and the coverage SHALL be told for the legal competences that have a competence the course owes. A course without a grade SHALL work on the whole curriculum and SHALL owe all its competences.

Graded work SHALL be created for a course only from items it is shown.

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

### Requirement: A course takes in blocks of another grade

In a course's lesson log, a teacher who may change it SHALL be able to open the curriculum's other grades in the panel and to take in a block of another grade, and to give it back, each with Undo. A block taken in SHALL be treated for that course as a block of its own grade: listed in the panel, counted in what is not planned yet, creating its graded work and asking for the tests of its slides, and its competences owed. Taking in a block SHALL change nothing in the curriculum, in its lesson plans or in any other course. Giving a block back SHALL remove no entry of the lesson log and no gradebook column.

A lesson plan that shows through in a course (`lesson-forecast`) SHALL show its entries whatever grade their items belong to; a block is taken in only by the course itself. What a course takes in SHALL be fixed in a closed school year, SHALL go with the course, and SHALL be cleared when the course is given another curriculum. A block of the course's own grade SHALL be refused, and so SHALL a block of another curriculum.

Marking parts as done earlier (`course-done-earlier`) SHALL work for a block taken in as for any block the course is shown.

#### Scenario: Kubernetes in grade 5 this year

- **WHEN** the teacher of `5AHIF` takes in the grade 4 block `Kubernetes` in the lesson log of `WMC`
- **THEN** the panel lists `Kubernetes` with the blocks of grade 5, its test is created as graded work for `5AHIF`, and `5AHIF` owes `5.1.3`

#### Scenario: Another class

- **WHEN** `5BHIF` uses the same curriculum and takes in nothing
- **THEN** its panel shows no `Kubernetes`, and it does not owe `5.1.3`

#### Scenario: Given back

- **WHEN** the teacher gives `Kubernetes` back after planning two of its pages
- **THEN** the two entries stay in the lesson log, the panel lists the block no more, and Undo takes it in again

#### Scenario: A block of the own grade

- **WHEN** a request takes in the grade 5 block `LLMs` for `WMC` of `5AHIF`
- **THEN** it is refused
