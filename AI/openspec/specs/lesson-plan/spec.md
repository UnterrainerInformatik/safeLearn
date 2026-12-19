# lesson-plan Specification

## Purpose

Lets the teachers of a course plan what is taught in which lesson — on the course's dated lessons, with dates, time off, tests and homework taken from what the server already knows — fill the plan from a curriculum by clicks, move it by dragging when a lesson falls out, and show it to the course's students so they can read ahead.

## Requirements

### Requirement: A course's plan holds entries on its dated lessons

With periods configured (`school-periods`), a course SHALL have a lesson plan over its dated lessons: every date of the course's school year on whose weekday the course has a lesson (`course-timetable`), with that lesson's period. A dated lesson SHALL take place unless it is cancelled by time off (`school-calendar`).

A dated lesson SHALL hold entries in an order. An entry SHALL be a page of the corpus, stored by its path, with an optional note of up to 200 characters, or a text of 1 to 200 characters. The same page SHALL be allowed in several entries and lessons. An entry whose path names no page of the corpus SHALL be kept and SHALL count as dead. A week SHALL also hold notes, each a text of 1 to 200 characters, that belong to the week and to no lesson.

A plan SHALL belong to the year's record of its course: in a closed school year it SHALL be shown and SHALL NOT be changeable (`school-year-change`). Deleting a course SHALL remove its plan. Copying a course into the class of the next school year SHALL NOT copy its plan. Every teacher who may see the course's class (`class-teachers`), and an admin, SHALL be able to read and to change the plan, whoever teaches the lesson; for any other teacher the course SHALL be answered as not found.

An entry SHALL never be lost by a change elsewhere: when its lesson is cancelled, when the lesson is removed from the course's timetable, or when its period is no longer configured, the entry SHALL be kept on its date and period.

Without periods configured, a course SHALL have no plan, and an entry SHALL be refused.

#### Scenario: Three entries in one lesson

- **WHEN** a teacher of `4BHIF` enters `(04) Queries (PRES)`, `(05) Quarkus and Panache (PRES)` and the text `Loading the starter code` in the lesson of `WMC` on Monday 2026-12-14, period 5
- **THEN** that lesson holds the three entries in that order

#### Scenario: A colleague's lesson

- **WHEN** `mhuber`, entered as a teacher of `4BHIF`, adds an entry to a lesson that `amaier` teaches
- **THEN** the entry is stored

#### Scenario: A date without a lesson

- **WHEN** an entry is sent for Wednesday 2026-12-16, period 2, on which the course has no lesson
- **THEN** it is refused and nothing is stored

#### Scenario: The lesson is cancelled later

- **WHEN** a lesson on Monday 2027-03-01 holds two entries, and the class is then marked off from 2027-03-01 to 2027-03-05
- **THEN** the two entries are still held on that date and period

#### Scenario: A closed year

- **WHEN** a teacher sends an entry for a course of a closed school year
- **THEN** it is refused, and the plan is still shown

#### Scenario: A class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin asks for the plan of its course `WMC`
- **THEN** the course is answered as not found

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

### Requirement: A lesson is filled by choosing from the curriculum

For a user who may change the plan, the page SHALL show the course's curriculum (`curriculum`) beside the grid: its blocks under their semesters with their items and dividers. An item SHALL be ticked when the plan holds an entry that was made from it or an entry of the same page; the number of lessons it is planned in SHALL be told. The panel SHALL be foldable, and its state SHALL be remembered per user. A course without a curriculum SHALL offer the choice of one there.

A click on a cell SHALL make its lesson the chosen lesson; when the page opens, the chosen lesson SHALL be the first lesson from today on that takes place, was not held and holds no entry. A click on an item of the curriculum SHALL add it to the chosen lesson as its last entry — a page item as that page with the item's note, a text item as its text — and SHALL then move the choice to the next lesson after it that takes place, was not held and holds no entry. Holding Shift while clicking SHALL add the item and leave the choice where it is. A lesson that is cancelled or held SHALL NOT be filled this way.

In a cell, a user who may change the plan SHALL also be able to add a page from the corpus picker, to type a text entry, to change an entry's note or text in a field that saves as it changes, to reorder the cell's entries, and to remove an entry. In the Info of a week they SHALL be able to add, change and remove the week's notes. Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome, and removing SHALL offer Undo (`exam-ui-conventions`).

All of this SHALL be possible by keyboard: the arrow keys SHALL move the choice between cells, the items of the curriculum SHALL be reachable and addable with Enter, and each cell SHALL carry an accessible name with its date, its lesson and whether it is cancelled or held.

#### Scenario: A semester in a row of clicks

- **WHEN** the lessons of Monday 2027-01-11, periods 1, 4 and 5, are empty, a teacher clicks the cell of period 1 and then clicks the items `(01) Basics (PRES)`, `(02) Docker Compose (TECH)` and `(03) Database Containers for Quarkus (PRES)` of the block `Docker`
- **THEN** period 1 holds `Basics`, period 4 `Docker Compose` and period 5 `Database Containers for Quarkus`, the three items are ticked, and the chosen lesson is the first empty one of Monday 2027-01-18

#### Scenario: Two items in one lesson

- **WHEN** a teacher clicks a cell, clicks an item with Shift held and then a second item
- **THEN** the lesson holds both entries, and the choice has moved on only after the second

#### Scenario: Skipping the holidays

- **WHEN** the chosen lesson is the last one of Monday 2026-12-21 and the teacher clicks an item
- **THEN** the item is entered there, and the chosen lesson is the first empty lesson of Monday 2027-01-11

#### Scenario: A note in the cell

- **WHEN** a teacher types `up to Inheritance` into the note of the entry `(02) In Depth (PRES)` and leaves the field
- **THEN** the note is stored, the save status confirms it, and the cell still reads it after a reload

#### Scenario: Removing an entry

- **WHEN** a teacher removes an entry and chooses Undo in the notice
- **THEN** the entry is back at its place in the lesson with its note

#### Scenario: A week's note

- **WHEN** a teacher adds the note `End of grade entry: 5 Feb` to the Info of the week of 2027-02-01
- **THEN** the Info of that week shows it below what was derived

#### Scenario: A read-only plan

- **WHEN** a teacher opens the plan of a course of a closed school year
- **THEN** the grid shows the entries, and the page offers no curriculum, no fields and no actions that change it

### Requirement: Entries, lessons and weeks are moved by dragging

A user who may change the plan SHALL be able to drag:

- an entry to a place in another cell or in its own, which SHALL move that entry there;
- a lesson, by its handle, onto another lesson, which SHALL take the lesson's entries out of their place and put them at the target, each lesson between the two taking the entries of its neighbour on the side of the target, so that nothing is merged and nothing is lost. When both lie in the same column, the lessons between SHALL be those of that column; otherwise those of all columns in order of date and period;
- a week, by its handle, onto another week, which SHALL do the same to the weeks between them, column by column, so that every entry stays in its column.

Only lessons that take place and were not held SHALL take part: a cancelled or held lesson between the two SHALL be passed over and SHALL keep what it holds, and neither SHALL be a target. A column in which the dragged week or the target week has no such lesson SHALL be left as it is. An entry SHALL be droppable on any lesson that takes place, held or not.

Each drag SHALL be saved as one change and SHALL offer Undo, which SHALL restore the plan's entries as they were before; Undo SHALL be refused when the plan was changed since. While dragging, the page SHALL show where the drop will land. Each drag SHALL have a keyboard equivalent: with an entry focused, a key with the arrow keys SHALL move it to the neighbouring lesson in that direction, and with a lesson's or week's handle focused, to the place of the neighbouring lesson or week.

#### Scenario: An entry to another lesson

- **WHEN** a teacher drags `(05) First REST Service 2 (EXE)` from Monday 2026-10-12, period 4 to the first place of Monday 2026-10-19, period 5
- **THEN** it is the first entry of that lesson with its note, and the lesson it came from no longer holds it

#### Scenario: A lesson moved three lessons later in its column

- **WHEN** the lessons of period 1 on the Mondays 2026-11-09, 11-16, 11-23 and 11-30 hold A, B, C and D, and a teacher drags the lesson of 2026-11-09 onto that of 2026-11-30
- **THEN** they hold B, C, D and A, and no other column changed

#### Scenario: Across columns

- **WHEN** Monday 2026-11-09 holds A in period 1, B in period 4 and C in period 5, and a teacher drags the lesson of period 5 onto that of period 1
- **THEN** period 1 holds C, period 4 holds A and period 5 holds B

#### Scenario: Past the holidays

- **WHEN** a teacher drags the lesson of Monday 2026-12-14, period 1 onto that of Monday 2027-01-11, period 1, with the Mondays 2026-12-28 and 2027-01-04 cancelled
- **THEN** the lesson of 2026-12-21 takes its place on 2026-12-14, it stands on 2027-01-11, the content of 2027-01-11 stands on 2026-12-21, and the two cancelled lessons are unchanged

#### Scenario: A week

- **WHEN** a teacher drags the week of 2026-11-16 onto the week of 2026-11-30
- **THEN** in every column the content of 2026-11-23 stands on 2026-11-16, that of 2026-11-30 on 2026-11-23 and that of 2026-11-16 on 2026-11-30

#### Scenario: A held lesson stays

- **WHEN** the lesson of 2026-11-16, period 1 was held, and a teacher drags the lesson of 2026-11-09, period 1 onto that of 2026-11-30
- **THEN** the lesson of 2026-11-16 holds what it held, and the others have moved around it

#### Scenario: Undo

- **WHEN** a teacher drags a week onto another and chooses Undo in the notice
- **THEN** every lesson holds what it held before, in the same order

#### Scenario: By keyboard

- **WHEN** a teacher focuses an entry and presses the key for moving with the down arrow
- **THEN** the entry is the last entry of the lesson of the same column in the next week in which that lesson takes place, and the focus is on it

### Requirement: Everything from a lesson on is shifted by one lesson

Each lesson that takes place and was not held SHALL offer, to a user who may change the plan, to push from here and to pull back from here, each for its column or for all columns. So SHALL a cancelled lesson that holds entries offer to push from here.

Pushing from a lesson SHALL move its entries to the next lesson after it that takes place and was not held, that lesson's entries to the one after it, and so on to the end of the school year: in that column only, or across all columns in order of date and period. The lesson pushed from SHALL be empty afterwards. What the last such lesson of the school year held SHALL stay in it, after the entries pushed into it. A lesson that is cancelled or held SHALL be passed over and SHALL keep what it holds, except the cancelled lesson pushed from, which SHALL give its entries on.

Pulling back from a lesson SHALL be offered only while that lesson holds no entry, and SHALL move the entries of the next lesson after it that takes place and was not held into it, and so on to the end of the school year, in that column or across all columns.

A week's notes, tests and homework SHALL NOT move. Each shift SHALL be saved as one change and SHALL offer Undo as a drag does.

#### Scenario: A lesson fell out

- **WHEN** the lessons of period 1 on the Mondays 2026-12-14, 2026-12-21 and 2027-01-11 hold A, B and C, the Mondays between are in the Christmas break, and a teacher pushes from 2026-12-14, period 1 in its column
- **THEN** 2026-12-14 is empty, 2026-12-21 holds A, 2027-01-11 holds B, C stands on 2027-01-18, and the columns of periods 4 and 5 are unchanged

#### Scenario: All columns

- **WHEN** Monday 2026-12-14 holds A in period 1, B in period 4 and C in period 5, and a teacher pushes from period 4 across all columns
- **THEN** period 1 still holds A, period 4 is empty, period 5 holds B, and C stands in period 1 of Monday 2026-12-21

#### Scenario: Content on a lesson that was cancelled since

- **WHEN** the lesson of Monday 2027-03-01, period 1 holds A, the class is marked off for that week, and a teacher pushes from that lesson in its column
- **THEN** the cancelled lesson is empty, A stands on 2027-03-08, period 1, and what stood there and after it has moved on by one lesson

#### Scenario: Closing a gap

- **WHEN** the lesson of 2026-12-14, period 1 is empty and the following lessons of that column hold A and B, and a teacher pulls back from it in its column
- **THEN** 2026-12-14 holds A and the lesson after it B

#### Scenario: Pulling back into a filled lesson

- **WHEN** a lesson holds an entry
- **THEN** it does not offer pulling back, and a request to pull back from it is refused

#### Scenario: The end of the year

- **WHEN** the last lesson of a column in the school year holds Y, the one before it X, and a teacher pushes from the one before it
- **THEN** the last lesson holds X and Y, and nothing is lost

### Requirement: Content on a lesson that does not take place stays visible

A cancelled lesson that holds entries SHALL be shown with them, marked as content of a cancelled lesson, not by colour alone, and the page SHALL tell above the grid how many cancelled lessons hold content and lead to the first. Entries held on a date and period that is no lesson of the course any more — its lesson was removed from the timetable, or its period is no longer configured — SHALL be listed above the grid as entries without a lesson, each with its date and period, and SHALL be draggable into a cell and removable. Neither SHALL be moved or removed by the server on its own.

#### Scenario: A ski course is entered after planning

- **WHEN** the three lessons of Monday 2027-03-01 hold entries and the class is then marked off for that week
- **THEN** the row of that week shows the three cells with their entries as content of cancelled lessons, and the page says that three cancelled lessons hold content

#### Scenario: A lesson is removed from the timetable

- **WHEN** `amaier` unticks Monday, period 4, whose dated lessons hold twelve entries
- **THEN** the grid has no column for Monday, period 4, and the twelve entries are listed above it as entries without a lesson

#### Scenario: Putting an orphaned entry back

- **WHEN** a teacher drags one of those entries into the cell of Monday 2027-01-11, period 5
- **THEN** it is the last entry of that lesson and is no longer listed above the grid

### Requirement: A lesson is marked as held, and an unfinished entry continues in the next

A user who may change the plan SHALL be able to mark a dated lesson that takes place, on a date not after today, as held, and to take the mark back; both SHALL be saved as they are made. A held lesson's entries SHALL stay changeable.

Each entry of a lesson that takes place SHALL offer "Not finished": it SHALL add a continuation of that entry — the same page or text, marked as continued, with an empty note — as the first entry of the next lesson that takes place, was not held and is taught by a teacher of the entry's lesson, and SHALL offer Undo. A continuation SHALL be shown as continued and SHALL be an entry like any other afterwards. When no such lesson follows in the school year, the action SHALL NOT be offered.

#### Scenario: Marking a lesson as held

- **WHEN** a teacher marks the lesson of Monday 2026-12-14, period 1 as held on 2026-12-14
- **THEN** the cell is shown as held, still after a reload, and a later drag of another lesson passes it over

#### Scenario: A lesson in the future

- **WHEN** a request marks a lesson of next week as held
- **THEN** it is refused

#### Scenario: Not finished

- **WHEN** `amaier` teaches Monday, periods 1 and 5, `mhuber` period 4, and `amaier` chooses "Not finished" on `(02) In Depth (PRES)` in the lesson of Monday 2026-11-30, period 1
- **THEN** the lesson of Monday 2026-11-30, period 5 has `In Depth` as its first entry, marked as continued, before what it held

#### Scenario: Not finished before the holidays

- **WHEN** a teacher chooses "Not finished" on an entry of the last lesson of Monday 2026-12-21
- **THEN** the continuation is the first entry of the first lesson of Monday 2027-01-11 that the same teacher teaches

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

### Requirement: Teachers preview the students' plan

The teacher's page of a course's plan SHALL offer "View as a student", which opens the students' page of that plan as a student of the course's class would see it, for every teacher who may see the class and for nobody else. A page SHALL be linked when its own whole-file directive admits the class, `student` or `students` with an open window, and shown by its name otherwise. A homework's handout SHALL be linked to the teachers' preview of it while it is served to the course's students. No make-up SHALL be shown. The course's info page SHALL be shown below the grid when the class may read it, rendered as a student's handout is: the private variant and the optional blocks hidden. The preview SHALL say that it is one, and it SHALL change nothing.

#### Scenario: Previewing the plan

- **WHEN** the teacher of `WMC` of `4BHIF` chooses "View as a student" on the plan, in which one lesson names a page readable by `4BHIF` and one readable by teachers only
- **THEN** the students' grid opens with the first page linked and the second by its name, and a note says that it is a preview for `4BHIF`

#### Scenario: A teacher outside the class

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin asks for the preview
- **THEN** it is answered as not found

### Requirement: A course's info page stands below the students' plan

A course SHALL be able to name one page of the corpus as its info page, chosen in the corpus picker on the course's page by every teacher who may see the course's class, and removable there; in a closed school year it SHALL NOT be changeable. The students' page of the plan SHALL show that page's content below the grid, rendered as when the page is opened on its own and under the page's own permissions for the reader: a reader who may not read the page SHALL be shown nothing in its place. The teacher's page of the plan SHALL link to the info page. An info page whose path names no page of the corpus SHALL be shown to teachers as dead on the course's page and SHALL show nothing to students. Copying a course into the class of the next school year SHALL NOT copy the info page.

#### Scenario: The grading key below the plan

- **WHEN** the course `WMC` of `4BHIF` names `4BHIF/Info WMC.md`, readable by `4BHIF`, as its info page, and a student of the class opens the plan
- **THEN** the page shows the grid and below it the content of that page, with its tables and links

#### Scenario: A page the class may not read

- **WHEN** the info page is readable by teachers only
- **THEN** a student sees the grid and nothing below it, and the course's page tells the teacher that the class cannot read the info page

#### Scenario: No info page

- **WHEN** a course names no info page
- **THEN** the students' page ends with the grid

### Requirement: The course's page shows a teacher their next lesson

With periods configured, the page of a course SHALL show the signed-in teacher their next lesson in that course: the first dated lesson from now on that they teach and that takes place, with its date, period and name, its entries as on the plan with links to their pages, and a link to that week in the plan. When that lesson holds no entry, the page SHALL say that nothing is planned for it. A teacher without a lesson in the course, and a course whose school year holds no further lesson of the teacher, SHALL be shown no next lesson.

#### Scenario: Monday's lesson on Friday

- **WHEN** `mhuber` teaches Monday, period 4 in `WMC` of `4BHIF`, the lesson of 2026-12-21 holds `(06) REST API Design with Panache (TECH)`, and `mhuber` opens the course's page on Friday 2026-12-18
- **THEN** the page shows Monday 2026-12-21, period 4 with that page as a link

#### Scenario: Across the holidays

- **WHEN** `mhuber` opens the course's page on Tuesday 2026-12-22
- **THEN** the next lesson shown is that of Monday 2027-01-11

#### Scenario: Nothing planned

- **WHEN** the teacher's next lesson holds no entry
- **THEN** the page names the lesson and says that nothing is planned for it

#### Scenario: A colleague without lessons

- **WHEN** a teacher of the class who has entered no lesson in the course opens its page
- **THEN** the page shows no next lesson

### Requirement: A week's Info names its events

The Info of a week in a course's lesson log SHALL name every event (`calendar-events`) the course sees that touches one of the week's days. Each event SHALL be shown with its kind's mark, its name and its dates, before the week's tasks without a lesson and its sittings. This SHALL hold on the teacher's page and on the students' page alike. On the students' page, an event SHALL be shown without a link to the calendar.

#### Scenario: The teacher's lesson log

- **WHEN** the school holds a grade deadline on 2027-06-25, and a teacher opens the lesson log of `WMC` of `4BHIF`
- **THEN** the Info of the week of 2027-06-21 names the grade deadline with its date

#### Scenario: A student sees the Matura

- **WHEN** `5AHIF` holds Matura oral from 2027-06-14 to 2027-06-16, and a student of `5AHIF` opens the lesson log of a course of the class
- **THEN** the Info of the week of 2027-06-14 names Matura oral with its dates

### Requirement: The lesson log marks what is over and what runs now

The lesson log's grid SHALL show each dated lesson by the clock in one of three looks, without anybody marking it:

- a lesson whose end has passed SHALL be past: its tray green, whether it was marked as held or not, its bricks as they are, without a wash over them; the cell's name for assistive technology SHALL say that it is past, and no word "past" SHALL be shown on the page;
- the lesson that has started and not ended and takes place SHALL be the running one; while none runs, the next lesson that takes place SHALL be the next one. That lesson alone SHALL keep the plain tray with an orange outline, and SHALL say "Now" or "Next lesson" in words beside it; while a lesson runs, no lesson SHALL be marked as the next;
- every lesson after it that takes place SHALL be future: its tray light grey.

A held lesson SHALL be told only by its words "✓ Held", not by a colour of its own. A cancelled lesson (a holiday, a day off) SHALL keep its hatching and its name, SHALL be green under it once its end has passed and grey before, and SHALL never be the running or the next lesson. The date column SHALL follow the weeks: a week's head green once the week is over, in an orange tint for the current week, grey for the weeks to come; a week that is all holidays SHALL be green across once over and grey before. No week SHALL carry the words "This week", and the page SHALL open at the current week. The orange outline and the chosen lesson SHALL be told apart from each other, from the green and the grey, and from the bricks' colours.

Being past SHALL NOT change what a lesson is for moving, shifting and the lesson plan's coverage: only the mark as held does (`lesson-plan`, `lesson-forecast`).

The looks SHALL follow the clock while the page stays open: when a lesson starts or ends, they SHALL change without a reload, without moving the focus and without discarding what is being typed. The students' page SHALL show the same looks, read-only and compact: no room SHALL be kept for grips, menus or note fields, and a lesson's head SHALL take room only when it says something.

Times SHALL be read in the school's time zone, as the next lesson is.

#### Scenario: Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, and the course has lessons on Monday, periods 1, 4 and 5, none of them marked as held
- **THEN** the three lessons of Monday 2026-12-14 and those before them are green, the first lesson of Monday 2026-12-21 that takes place is outlined in orange and says "Next lesson", the later ones are grey, the date of 2026-12-14 is tinted orange, those before it green and those after it grey, the page opens at the row of 2026-12-14, and no row says "This week"

#### Scenario: During a lesson

- **WHEN** a teacher opens the lesson log on Monday 2026-12-14 while period 4 runs
- **THEN** the lesson of period 1 is green, that of period 4 is outlined in orange and says "Now", that of period 5 is grey, and no lesson says "Next lesson"

#### Scenario: A lesson ends while the page is open

- **WHEN** the page is open with the focus in a note's field of period 5 and period 4 ends
- **THEN** the lesson of period 4 turns green, that of period 5 is outlined in orange and says "Next lesson", and the field keeps the focus and what was typed

#### Scenario: Held and past

- **WHEN** the lesson of Monday 2026-12-07, period 1 was marked as held
- **THEN** its cell is green like every past lesson and says "✓ Held"

#### Scenario: Past, not held, still moves

- **WHEN** a teacher drags the lesson of Monday 2026-12-07, period 5, which is past and not held, onto that of Monday 2026-12-21, period 5
- **THEN** the move happens as for any lesson that takes place and was not held

#### Scenario: A cancelled lesson last week

- **WHEN** the lesson of Monday 2026-12-07, period 4 was cancelled by `Conference`
- **THEN** its cell names `Conference`, keeps its hatching and is green under it, and is never marked as the next lesson

#### Scenario: A student on Saturday

- **WHEN** a student opens the lesson log of their course on Saturday 2026-12-19
- **THEN** the lessons of Monday 2026-12-14 are green, the next lesson is outlined in orange, the later ones are grey, and no lesson keeps empty room for controls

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
