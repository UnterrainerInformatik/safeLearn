## MODIFIED Requirements

### Requirement: The plan's page shows the school year as a grid of weeks and lessons

A course's page SHALL link to the page of its plan. The plan's page SHALL show a grid with one row per week of the course's school year, from the week the year starts in to the week it ends in, each row naming the date of its Monday and the number of its week, and with the weeks of the first and of the second semester under a heading each. The grid SHALL have one column per weekly lesson of the course — a weekday and period in which at least one teacher has entered a lesson — in order of weekday and period. A column's head SHALL name the lesson by its display name, or by the course's subject when it has none, its weekday and period, and its teachers, by name where the directory knows them and by username otherwise. A last column, Info, SHALL belong to the week.

A cell SHALL show the entries of its dated lesson in their order: a page by its name without its position, with its kind (`material-names`), as a link to the page, and its note; a dead page marked as dead, not by colour alone; a text as its text; a task brick of a homework or a project (`lesson-log-tasks`). A cell whose lesson is cancelled SHALL say so with the name of the time off; a week in which every lesson of the course is cancelled SHALL be shown as one band with that name. A cell whose lesson was held SHALL be shown as held, not by colour alone.

The grid SHALL show, without anybody typing it:

- each sitting of a test of the course, online or offline, in the cells of the lessons whose periods its time overlaps, with the test's name as a link to the test, and in the week's Info with its date and time when it overlaps none;
- the hand-out and due bricks of each homework and project of the course (`lesson-log-tasks`), and in the week's Info only a task for which no lesson is left.

The Info SHALL also show the week's notes. The row of the current week SHALL be highlighted and SHALL be in view when the page opens; the next lesson that takes place SHALL be marked. None of these marks SHALL rely on colour alone.

A course without lessons SHALL show no grid and SHALL lead to entering the lessons on the course's page. Without periods configured the page SHALL say that the plan needs the school's periods.

#### Scenario: The grid of 4BHIF

- **WHEN** `amaier` has entered Monday, periods 1 and 5 in `WMC` of `4BHIF` and Monday, period 4 with the display name `POSE`, and opens the plan
- **THEN** the grid has the columns `WMC` Monday 1, `POSE` Monday 4, `WMC` Monday 5 and Info, each lesson column naming `amaier`, and a row for every week from the school year's first to its last

#### Scenario: Two teachers in one lesson

- **WHEN** `amaier` and `mhuber` have both entered Monday, period 5
- **THEN** the grid has one column for Monday, period 5, and its head names both

#### Scenario: The Christmas break

- **WHEN** the Christmas break runs from 2026-12-24 to 2027-01-06 and the course has lessons on Mondays only
- **THEN** the rows of 2026-12-28 and 2027-01-04 are each one band that reads `Christmas break`, and the row of 2026-12-21 shows its lessons

#### Scenario: One cancelled lesson

- **WHEN** period 5 of Monday 2027-01-11 is off for the school with the name `Conference`
- **THEN** the cell of that week in the column Monday 5 says that the lesson is cancelled with `Conference`, and the other cells of the row are ordinary

#### Scenario: A test in a lesson

- **WHEN** an offline sitting of the test `Quarkus REST Basics` of the course is planned for Monday 2026-11-30 from period 4 to period 6
- **THEN** the cells of that week in the columns Monday 4 and Monday 5 name the test and link to it

#### Scenario: Homework in the Info column

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05 and is due on 2026-11-09
- **THEN** the first lesson of 2026-10-05 holds its hand-out brick, the last lesson on or before 2026-11-09 its due brick, and the Info of neither week names `CDI 1`

#### Scenario: Opening the page in December

- **WHEN** a teacher opens the plan on Friday 2026-12-18
- **THEN** the row of 2026-12-14 is highlighted and in view, and the first lesson of Monday 2026-12-21 is marked as the next lesson

#### Scenario: A course without lessons

- **WHEN** no teacher has entered a lesson in the course
- **THEN** the page shows no grid and links to the course's page to enter the lessons

### Requirement: Students see the plan of their courses

A student SHALL be able to open the plan of every course of a class whose roster holds them (`class-roster`), in school years that are not closed, on a page of their own; the student's page of tests and results SHALL link to it per course. For a course of another class the page SHALL be answered as not found.

The page SHALL show the same grid for the whole school year, the future included, and nothing that changes it: the columns with the lesson's name, weekday, period and teachers; the entries with their kind and note, a page as a link when the student may read it under the page's own permissions at that moment and as its name without a link otherwise; a dead page as its name; cancelled lessons with the name of their time off; held lessons as held; the current week highlighted and in view. It SHALL show the first sittings of the course's tests and the make-ups the student is entered in, by the test's name without a link, and the hand-out and due bricks of the course's homework and projects (`lesson-log-tasks`), a homework's hand-out brick linked to its handout once that is visible to the student (`homework-handout`). It SHALL show the weeks' notes. It SHALL NOT show the curriculum, entries without a lesson, another student's make-up, or any action.

The page SHALL fit a phone's width without scrolling sideways: there each week SHALL be shown as a block with its lessons below each other.

#### Scenario: A student of 4BHIF

- **WHEN** a student on the roster of `4BHIF` opens the plan of `WMC` on 2026-12-18
- **THEN** the page shows every week of the school year with its entries, the week of 2026-12-14 highlighted, and the weeks of January with what is planned in them

#### Scenario: A page the student may not read yet

- **WHEN** an entry names `(05) WebSockets (TECH)`, which is readable by teachers only
- **THEN** the student reads `WebSockets` with the kind `TECH` and no link, and a student of the class reads it as a link once the page is opened to `4BHIF`

#### Scenario: A homework's handout

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05, and a student opens the plan on 2026-10-06
- **THEN** the first lesson of 2026-10-05 holds the hand-out brick of `CDI 1` with a link to the handout and its due date

#### Scenario: Another class's course

- **WHEN** a student of `4AHIF` asks for the plan of `WMC` of `4BHIF`
- **THEN** the page is answered as not found

#### Scenario: On a phone

- **WHEN** a student opens the plan at a width of 390 pixels
- **THEN** each week is a block naming its date, with its lessons below each other, and the page does not scroll sideways

### Requirement: A week's Info names its events

The Info of a week in a course's lesson log SHALL name every event (`calendar-events`) the course sees that touches one of the week's days. Each event SHALL be shown with its kind's mark, its name and its dates, before the week's tasks without a lesson and its sittings. This SHALL hold on the teacher's page and on the students' page alike. On the students' page, an event SHALL be shown without a link to the calendar.

#### Scenario: The teacher's lesson log

- **WHEN** the school holds a grade deadline on 2027-06-25, and a teacher opens the lesson log of `WMC` of `4BHIF`
- **THEN** the Info of the week of 2027-06-21 names the grade deadline with its date

#### Scenario: A student sees the Matura

- **WHEN** `5AHIF` holds Matura oral from 2027-06-14 to 2027-06-16, and a student of `5AHIF` opens the lesson log of a course of the class
- **THEN** the Info of the week of 2027-06-14 names Matura oral with its dates

## ADDED Requirements

### Requirement: A week row is clearly bounded

In the lesson log's grid, on the teacher's page and on the students' page, each week row SHALL be set apart from the rows above and below it by a boundary that is clearly stronger than the borders between the lessons within the row, so that a reader looking at one lesson perceives where its week begins and ends. The boundary SHALL run across the whole row, the date and Info columns included, and across a band of a week without lessons. It SHALL be visible in light and in dark mode against every look of a lesson (past, now or next, future, cancelled, chosen), SHALL be the same in Chromium and in Firefox, and at a phone's width SHALL set each week's block apart likewise. It SHALL NOT be told by colour alone where the time marks are.

#### Scenario: Looking at one lesson

- **WHEN** a teacher looks at the lesson of Monday 2026-12-21, period 4 in a grid with lessons in the weeks before and after
- **THEN** the row of 2026-12-21 has a boundary above and below that is clearly stronger than the line between its periods 1, 4 and 5

#### Scenario: Dark mode

- **WHEN** the teacher reads the grid in dark mode
- **THEN** the boundaries between the weeks are as clearly visible as in light mode

#### Scenario: A phone

- **WHEN** a student opens the lesson log at a width of 390 pixels
- **THEN** each week's block is set apart from the next by the same boundary
