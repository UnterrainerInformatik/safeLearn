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

A course's page SHALL link to the page of its plan. The plan's page SHALL show a grid with one row per week of the course's school year, from the week the year starts in to the week it ends in, each row naming the date of its Monday and the number of its week, the current week's its first and last day of lessons, and with the weeks of the first and of the second semester under a heading each. The grid SHALL have one column per weekly lesson of the course — a weekday and period in which at least one teacher has entered a lesson — in order of weekday and period. A column's head SHALL lead with its weekday and period, followed by the lesson's display name where a lesson of the course has one that differs from the course's subject, and by its teachers, by name where the directory knows them and by username otherwise. Teachers that every lesson of the course shares SHALL be said once, above the grid beside the class and the year, instead of in every head. What a head leaves out for the eye SHALL stay in it for assistive technology. The week's Info SHALL stand below the week's lessons, across the row, and SHALL take room only when it holds something or is worked on.

Above the grid the page SHALL show a bar of the school year's months, each leading to its first week, with the month in view marked, and a way back to the current week while the year holds it. The bar and the columns' heads SHALL stay in view while the page scrolls; the grid SHALL scroll with the page and not in a frame of its own, except sideways where a course has more weekly lessons than the page is wide.

A cell SHALL show the entries of its dated lesson in their order: a page by its name without its position, with its kind (`material-names`), as a link to the page, and its note; a dead page marked as dead, not by colour alone; a text as its text; a task brick of a homework or a project (`lesson-log-tasks`). A held entry SHALL be shown as held by the ticked check box on its brick, and an entry's "up to" and "from" by their texts ("An entry is marked as held, and an entry reached part-way continues in the next"). A cell whose lesson is cancelled SHALL say so with the name of the time off; a week in which every lesson of the course is cancelled SHALL be shown as one band with that name.

The grid SHALL show, without anybody typing it:

- each sitting of a test of the course, online or offline, in the cells of the lessons whose periods its time overlaps, with the test's name as a link to the test, and in the week's Info with its date and time when it overlaps none;
- the hand-out and due bricks of each homework and project of the course (`lesson-log-tasks`), and in the week's Info only a task for which no lesson is left.

The Info SHALL also show the week's notes. The row of the current week SHALL stand open: framed as a card, wider spaced than the other weeks, its lessons naming their day, date and times, and it SHALL be in view when the page opens; the next lesson that takes place SHALL be marked. None of these marks SHALL rely on colour alone.

A course without lessons SHALL show no grid and SHALL lead to entering the lessons on the course's page. Without periods configured the page SHALL say that the plan needs the school's periods.

#### Scenario: The grid of 4BHIF

- **WHEN** `amaier` has entered Monday, periods 1 and 5 in `WMC` of `4BHIF` and Monday, period 4 with the display name `POSE`, and opens the plan
- **THEN** the grid has the columns `WMC` Monday 1, `POSE` Monday 4, `WMC` Monday 5, their heads leading with the weekday and period, `amaier` is named once above the grid, and there is a row for every week from the school year's first to its last

#### Scenario: Two teachers in one lesson

- **WHEN** `amaier` and `mhuber` have both entered Monday, period 5
- **THEN** the grid has one column for Monday, period 5, and both are named in its head, or above the grid when every lesson of the course has the same two

#### Scenario: The Christmas break

- **WHEN** the Christmas break runs from 2026-12-24 to 2027-01-06 and the course has lessons on Mondays only
- **THEN** the rows of 2026-12-28 and 2027-01-04 are each one band that reads `Christmas break`, and the row of 2026-12-21 shows its lessons

#### Scenario: One cancelled lesson

- **WHEN** period 5 of Monday 2027-01-11 is off for the school with the name `Conference`
- **THEN** the cell of that week in the column Monday 5 says that the lesson is cancelled with `Conference`, and the other cells of the row are ordinary

#### Scenario: A test in a lesson

- **WHEN** an offline sitting of the test `Quarkus REST Basics` of the course is planned for Monday 2026-11-30 from period 4 to period 6
- **THEN** the cells of that week in the columns Monday 4 and Monday 5 name the test and link to it

#### Scenario: Homework in its lessons

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05 and is due on 2026-11-09
- **THEN** the first lesson of 2026-10-05 holds its hand-out brick, the last lesson on or before 2026-11-09 its due brick, and the Info of neither week names `CDI 1`

#### Scenario: Held and planned in one cell

- **WHEN** the lesson of Monday 2026-12-14, period 1 holds `(02) In Depth (PRES)`, held and reading `up to: Chapter 4`, and the text `Exercise`, not held
- **THEN** the cell shows `In Depth` with a ✓ and `up to: Chapter 4`, and `Exercise` without a ✓

#### Scenario: Opening the page in December

- **WHEN** a teacher opens the plan on Friday 2026-12-18
- **THEN** the row of 2026-12-14 stands open and in view, the bar marks December, and the first lesson of Monday 2026-12-21 is marked as the next lesson

#### Scenario: A course without lessons

- **WHEN** no teacher has entered a lesson in the course
- **THEN** the page shows no grid and links to the course's page to enter the lessons

### Requirement: A lesson is filled by choosing from the curriculum

For a user who may change the plan, the page SHALL show the course's curriculum (`curriculum`) beside the grid: its blocks under their semesters with their items and dividers. An item SHALL be ticked when the plan holds an entry that was made from it or an entry of the same page; the number of lessons it is planned in SHALL be told, and in which (`Where an item of the curriculum is used`). The panel SHALL be foldable. Until the teacher has folded or opened it, the panel SHALL start open when a lesson from today on that takes place holds no entry, and folded otherwise; at a phone's width it SHALL start folded. Once the teacher folds or opens it, that choice SHALL be remembered per user and SHALL decide how the panel starts on wider screens. A course without a curriculum SHALL offer the choice of one there.

A click on a cell SHALL make its lesson the chosen lesson; when the page opens, the chosen lesson SHALL be the first lesson from today on that takes place and holds no entry. An item of the curriculum SHALL be added by dragging it from the panel into a lesson (`planning-bricks`): it SHALL become an entry at exactly the place it is dropped, a page item as that page with the item's note, a text item as its text, and that lesson SHALL become the chosen one. The item SHALL stay in the panel. Planned graded work SHALL be created instead (`planned-assessments`). A click on an item SHALL NOT add it. The list a click unfolds SHALL offer "Add to the chosen lesson", which SHALL add the item as the chosen lesson's last entry and SHALL then move the choice to the next lesson after it that takes place and holds no entry. A lesson that is cancelled SHALL NOT be filled in either way.

In a cell, a user who may change the plan SHALL also be able to add a page from the corpus picker, to type a text entry, to change an entry's note or text, which is shown as text and becomes a field that saves as it changes when worked on (`planning-bricks`), to reorder the cell's entries, and to remove an entry. In the Info of a week they SHALL be able to add, change and remove the week's notes. Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome, and removing SHALL offer Undo (`exam-ui-conventions`).

All of this SHALL be possible by keyboard: the arrow keys SHALL move the choice between cells, the items of the curriculum SHALL be reachable, SHALL unfold with Enter and SHALL be addable from there, and each cell SHALL carry an accessible name with its date, its lesson and whether it is cancelled.

#### Scenario: A semester in a row of clicks

- **WHEN** the lessons of Monday 2027-01-11, periods 1, 4 and 5, are empty, a teacher clicks the cell of period 1 and then chooses "Add to the chosen lesson" on the items `(01) Basics (PRES)`, `(02) Docker Compose (TECH)` and `(03) Database Containers for Quarkus (PRES)` of the block `Docker`
- **THEN** period 1 holds `Basics`, period 4 `Docker Compose` and period 5 `Database Containers for Quarkus`, the three items are ticked, and the chosen lesson is the first empty one of Monday 2027-01-18

#### Scenario: Two items in one lesson

- **WHEN** a teacher drags an item into a lesson and then a second item below it
- **THEN** the lesson holds both entries in that order and is still the chosen lesson

#### Scenario: Skipping the holidays

- **WHEN** the chosen lesson is the last one of Monday 2026-12-21 and the teacher chooses "Add to the chosen lesson" on an item
- **THEN** the item is entered there, and the chosen lesson is the first empty lesson of Monday 2027-01-11

#### Scenario: Filling a lesson with a held entry

- **WHEN** a teacher clicks the cell of today's first lesson, which holds a held entry, and chooses "Add to the chosen lesson" on an item
- **THEN** the item is the lesson's last entry, not held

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

#### Scenario: The panel of a planned year

- **WHEN** a teacher who has never folded or opened the panel opens a lesson log in which every lesson from today to the end of the year holds an entry
- **THEN** the panel starts folded

#### Scenario: The panel with lessons to fill

- **WHEN** the same teacher opens a lesson log in which lessons of January are empty
- **THEN** the panel starts open

#### Scenario: The teacher's choice

- **WHEN** a teacher folds the panel and later opens a lesson log with empty lessons ahead at 1440 pixels
- **THEN** the panel starts folded

#### Scenario: On a phone

- **WHEN** a teacher opens a lesson log with empty lessons ahead at a width of 390 pixels
- **THEN** the panel starts folded

#### Scenario: Dropped between two entries

- **WHEN** a lesson of Monday 2027-01-11 holds `Basics` and `Exercise`, and a teacher drags the item `(02) Docker Compose (TECH)` from the panel between them
- **THEN** the lesson holds `Basics`, `Docker Compose` and `Exercise` in that order, whichever lesson was chosen before, and the item is still in the panel, ticked

#### Scenario: A click does not add

- **WHEN** a teacher clicks the item `(01) Basics (PRES)`
- **THEN** its lessons unfold below it, and no lesson has changed

#### Scenario: Dropped on a cancelled lesson

- **WHEN** a teacher drags an item over a cancelled lesson and releases it there
- **THEN** no slot was shown and nothing was added

### Requirement: Entries, lessons and weeks are moved by dragging

A user who may change the plan SHALL be able to drag:

- an entry to a place in another cell or in its own, which SHALL move that entry there;
- a lesson, by its handle, onto another lesson, which SHALL take the lesson's entries out of their place and put them at the target, each lesson between the two taking the entries of its neighbour on the side of the target, so that nothing is merged and nothing is lost. When both lie in the same column, the lessons between SHALL be those of that column; otherwise those of all columns in order of date and period;
- a week, by its handle, onto another week, which SHALL do the same to the weeks between them, column by column, so that every entry stays in its column.

Every lesson that takes place SHALL take part, with its entries that are not held: its held entries (`An entry is marked as held, and an entry reached part-way continues in the next`) SHALL stay in it in their order, and the entries that arrive SHALL stand after them. A cancelled lesson between the two SHALL be passed over and SHALL keep what it holds, and neither SHALL be a target. A column in which the dragged week or the target week has no lesson that takes place SHALL be left as it is. An entry SHALL be droppable on any lesson that takes place, whatever it holds.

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

- **WHEN** the lessons of period 1 on the Mondays 2026-11-09, 11-16, 11-23 and 11-30 hold A, then T held together with B, then C, then D, and a teacher drags the lesson of 2026-11-09 onto that of 2026-11-30
- **THEN** 2026-11-09 holds B, 2026-11-16 holds T and then C, 2026-11-23 holds D and 2026-11-30 holds A

#### Scenario: Undo

- **WHEN** a teacher drags a week onto another and chooses Undo in the notice
- **THEN** every lesson holds what it held before, in the same order

#### Scenario: By keyboard

- **WHEN** a teacher focuses an entry and presses the key for moving with the down arrow
- **THEN** the entry is the last entry of the lesson of the same column in the next week in which that lesson takes place, and the focus is on it

### Requirement: Everything from a lesson on is shifted by one lesson

Each lesson that takes place SHALL offer, to a user who may change the plan, to push from here and to pull back from here, each for its column or for all columns. So SHALL a cancelled lesson that holds entries offer to push from here.

Pushing from a lesson SHALL move its entries that are not held to the next lesson after it that takes place, that lesson's entries that are not held to the one after it, and so on to the end of the school year: in that column only, or across all columns in order of date and period. The lesson pushed from SHALL hold only its held entries afterwards. What the last such lesson of the school year held SHALL stay in it, after the entries pushed into it. Held entries SHALL stay where they are, and entries that arrive in a lesson SHALL stand after its held entries. A cancelled lesson SHALL be passed over and SHALL keep what it holds, except the cancelled lesson pushed from, which SHALL give its entries that are not held on.

Pulling back from a lesson SHALL be offered only while that lesson holds no entry that is not held, and SHALL move the entries that are not held of the next lesson after it that takes place into it, and so on to the end of the school year, in that column or across all columns.

A week's notes, tests and homework SHALL NOT move. Each shift SHALL be saved as one change and SHALL offer Undo as a drag does.

#### Scenario: A lesson fell out

- **WHEN** the lessons of period 1 on the Mondays 2026-12-14, 2026-12-21 and 2027-01-11 hold A, B and C, the Mondays between are in the Christmas break, and a teacher pushes from 2026-12-14, period 1 in its column
- **THEN** 2026-12-14 is empty, 2026-12-21 holds A, 2027-01-11 holds B, C stands on 2027-01-18, and the columns of periods 4 and 5 are unchanged

#### Scenario: All columns

- **WHEN** Monday 2026-12-14 holds A in period 1, B in period 4 and C in period 5, and a teacher pushes from period 4 across all columns
- **THEN** period 1 still holds A, period 4 is empty, period 5 holds B, and C stands in period 1 of Monday 2026-12-21

#### Scenario: The class got only halfway

- **WHEN** the lesson of Monday 2026-12-14, period 1 holds A, held, and B, not held, and the next lessons of that column hold C and D, and a teacher pushes from 2026-12-14, period 1 in its column
- **THEN** 2026-12-14 holds A, the next lesson holds B, the one after it C, and D has moved on by one lesson

#### Scenario: Content on a lesson that was cancelled since

- **WHEN** the lesson of Monday 2027-03-01, period 1 holds A, the class is marked off for that week, and a teacher pushes from that lesson in its column
- **THEN** the cancelled lesson is empty, A stands on 2027-03-08, period 1, and what stood there and after it has moved on by one lesson

#### Scenario: Closing a gap

- **WHEN** the lesson of 2026-12-14, period 1 is empty and the following lessons of that column hold A and B, and a teacher pulls back from it in its column
- **THEN** 2026-12-14 holds A and the lesson after it B

#### Scenario: Pulling back behind a held entry

- **WHEN** the lesson of 2026-12-14, period 1 holds only T, held, and the following lessons of that column hold A and B, and a teacher pulls back from it in its column
- **THEN** 2026-12-14 holds T and then A, and the lesson after it B

#### Scenario: Pulling back into a filled lesson

- **WHEN** a lesson holds an entry that is not held
- **THEN** it does not offer pulling back, and a request to pull back from it is refused

#### Scenario: The end of the year

- **WHEN** the last lesson of a column in the school year holds Y, the one before it X, and a teacher pushes from the one before it
- **THEN** the last lesson holds X and Y, and nothing is lost

### Requirement: Content on a lesson that does not take place stays visible

A cancelled lesson that holds entries SHALL be shown with them, marked as content of a cancelled lesson, not by colour alone, and the page SHALL tell above the grid how many cancelled lessons hold content and lead to the first, and how many entries have no lesson. Entries held on a date and period that is no lesson of the course any more — its lesson was removed from the timetable, or its period is no longer configured — SHALL be listed, unfolded from that count, at the lower edge of the window, in reach of whichever week is in view, as entries without a lesson, each with its date and period, and SHALL be draggable into a cell and removable. Neither SHALL be moved or removed by the server on its own.

#### Scenario: A ski course is entered after planning

- **WHEN** the three lessons of Monday 2027-03-01 hold entries and the class is then marked off for that week
- **THEN** the row of that week shows the three cells with their entries as content of cancelled lessons, and the page says that three cancelled lessons hold content

#### Scenario: A lesson is removed from the timetable

- **WHEN** `amaier` unticks Monday, period 4, whose dated lessons hold twelve entries
- **THEN** the grid has no column for Monday, period 4, the page says that twelve entries have no lesson, and choosing that lists them at the window's lower edge, whichever week is in view

#### Scenario: Putting an orphaned entry back

- **WHEN** a teacher drags one of those entries into the cell of Monday 2027-01-11, period 5
- **THEN** it is the last entry of that lesson and is no longer listed above the grid

### Requirement: An entry is marked as held, and an entry reached part-way continues in the next

A user who may change the plan SHALL be able to mark a page or text entry of a dated lesson that takes place, on a date not after today, as held, and to take the mark back, by a check box on the entry's brick: one click or Space SHALL mark it, another SHALL take the mark back. The check box SHALL be shown on every such entry, with or without the pointer on it, and on no other brick; it SHALL be a control of the brick (`planning-bricks`), named with the entry and its lesson, and SHALL say whether the entry is held. Marking and taking back SHALL NOT be offered in the entry's menu.

Each lesson that takes place, on a date not after today, and holds a page or text entry that is not held SHALL offer in its head "Mark all as held", which marks all its page and text entries as held at once; the action SHALL be shown in the lesson's head while the lesson is past or running, without opening a menu, and SHALL NOT be shown once every entry is held. Each of these SHALL be saved as it is made and SHALL offer Undo, which SHALL restore the marks as they were. A held entry SHALL show its ticked check box, read as a ✓, and SHALL say that it is held in its accessible name, not by colour alone.

A held entry SHALL stay fixed only against moves of lessons and weeks, shifts and going back to the forecast (`lesson-forecast`): by hand it SHALL stay changeable like any entry — its note, its place in its lesson, its removal with Undo, and dragging it into another lesson. Dragged into a lesson after today it SHALL no longer be held. A task brick (`lesson-log-tasks`) SHALL NOT be marked as held. A request to mark as held an entry of a lesson after today, an entry of a cancelled lesson or a task brick SHALL be refused.

Each page or text entry of a lesson that takes place SHALL offer "Reached up to …", which asks for an optional text of up to 100 characters, for example how far the class got. Confirming it SHALL, as one change:

- add a continuation of the entry — the same page or text, marked as continued, with an empty note, carrying the text as its "from" — to the next lesson that takes place and is taught by a teacher of the entry's lesson, after that lesson's held entries and before its other entries;
- give the entry itself the text as its "up to";
- mark the entry as held when its lesson is not after today.

Without a text, neither "up to" nor "from" SHALL be set. The change SHALL offer Undo, which SHALL take back all three. When no such lesson follows in the school year, the action SHALL NOT be offered. A continuation SHALL be shown as continued and SHALL be an entry like any other afterwards, free to be moved.

A brick SHALL show its entry's "up to" as `up to: <text>` and its "from" as `from: <text>`. Where the reader may change the plan, each SHALL be changeable and removable in the brick, as its note is (`planning-bricks`), and SHALL save as it changes; elsewhere each SHALL be shown as text.

#### Scenario: Marking an entry as held

- **WHEN** a teacher clicks the check box of the entry `(02) In Depth (PRES)` of the lesson of Monday 2026-12-14, period 1 on 2026-12-14
- **THEN** its brick shows the ticked box, still after a reload, the other entries of that lesson are not held, and the cell itself carries no held mark

#### Scenario: Taking the mark back

- **WHEN** the teacher clicks the same check box again
- **THEN** the entry is no longer held, and the save status confirms it

#### Scenario: Undo of a mark

- **WHEN** a teacher ticks an entry by mistake and chooses Undo in the notice
- **THEN** the entry is not held, as before

#### Scenario: No check box in the future

- **WHEN** a teacher looks at a lesson of next week that holds two pages
- **THEN** neither brick shows a check box, and the entries' menus offer no marking as held

#### Scenario: An entry in the future

- **WHEN** a request marks an entry of a lesson of next week as held
- **THEN** it is refused and nothing changes

#### Scenario: A whole lesson at once

- **WHEN** the lesson of Monday 2026-12-14, period 5 holds two pages, a text and the due brick of `CDI 1`, and a teacher chooses "Mark all as held" in its head
- **THEN** the two pages and the text are held, the due brick is not and shows no check box, and the lesson's head no longer offers "Mark all as held"

#### Scenario: By keyboard

- **WHEN** the focus is on the brick `In Depth` of a past lesson and the teacher moves with the arrow keys to its check box and presses Space
- **THEN** the entry is held, and the focus stays on the check box

#### Scenario: Reached up to chapter 4

- **WHEN** `amaier` teaches Monday, periods 1 and 5, `mhuber` period 4, and on Monday 2026-11-30 `amaier` chooses "Reached up to …" on `(02) In Depth (PRES)` in the lesson of period 1 and enters `Chapter 4`
- **THEN** that entry is held and reads `up to: Chapter 4`, and the lesson of Monday 2026-11-30, period 5 has `In Depth` as its first entry, marked as continued and reading `from: Chapter 4`, before what it held

#### Scenario: Reached up to, planned ahead

- **WHEN** a teacher chooses "Reached up to …" with `Step 2` on an entry of the lesson of Monday 2027-01-11, period 1, while today is 2026-12-19
- **THEN** that entry reads `up to: Step 2` and is not held, and its continuation reading `from: Step 2` stands in the next lesson of that teacher

#### Scenario: Without a text

- **WHEN** a teacher confirms "Reached up to …" on an entry of today's lesson without a text
- **THEN** the entry is held without "up to", and its continuation is marked as continued without "from"

#### Scenario: Reached up to before the holidays

- **WHEN** a teacher chooses "Reached up to …" on an entry of the last lesson of Monday 2026-12-21
- **THEN** the continuation is the first entry of the first lesson of Monday 2027-01-11 that the same teacher teaches

#### Scenario: Undoing it

- **WHEN** a teacher chooses Undo in the notice after "Reached up to …"
- **THEN** the continuation is gone, and the entry is neither held nor reads "up to", as before

#### Scenario: Correcting the text

- **WHEN** a teacher changes `up to: Chapter 4` on a brick to `Chapter 5`
- **THEN** the brick reads `up to: Chapter 5` after a reload, and its continuation still reads `from: Chapter 4`

#### Scenario: A held entry stays changeable

- **WHEN** a teacher changes the note of a held entry of last week and then drags it into another lesson of last week
- **THEN** both changes are stored, and the entry is still held

#### Scenario: Dragged into the future

- **WHEN** a teacher drags a held entry into a lesson of next week
- **THEN** it stands there and is no longer held

#### Scenario: A lesson held before this change

- **WHEN** the lesson of Monday 2026-12-07, period 1 was marked as held before this change and holds two pages and a hand-out brick
- **THEN** afterwards the two pages are held, marked by the same teacher at the same time, the hand-out brick is not, and the lesson carries no mark of its own

### Requirement: Students see the plan of their courses

A student SHALL be able to open the plan of every course of a class whose roster holds them (`class-roster`), in school years that are not closed, on a page of their own; the student's page of tests and results SHALL link to it per course. For a course of another class the page SHALL be answered as not found.

The page SHALL show the same grid for the whole school year, the future included, and nothing that changes it: the columns with the lesson's name, weekday, period and teachers; the entries with their kind and note, and with their "up to" and "from" texts, a page as a link when the student may read it under the page's own permissions at that moment and as its name without a link otherwise; a dead page as its name; cancelled lessons with the name of their time off; the bar of the months; the current week open and in view. It SHALL show the first sittings of the course's tests and the make-ups the student is entered in, by the test's name without a link, and the hand-out and due bricks of the course's homework and projects (`lesson-log-tasks`), a homework's hand-out brick linked to its handout once that is visible to the student (`homework-handout`). It SHALL show the weeks' notes. It SHALL NOT show the curriculum, entries without a lesson, another student's make-up, whether an entry is held, or any action.

The page SHALL fit a phone's width without scrolling sideways: there each week SHALL be shown as a block with its lessons below each other, each with its day and time.

#### Scenario: A student of 4BHIF

- **WHEN** a student on the roster of `4BHIF` opens the plan of `WMC` on 2026-12-18
- **THEN** the page shows every week of the school year with its entries, the week of 2026-12-14 standing open, and the weeks of January with what is planned in them

#### Scenario: A page the student may not read yet

- **WHEN** an entry names `(05) WebSockets (TECH)`, which is readable by teachers only
- **THEN** the student reads `WebSockets` with the kind `TECH` and no link, and a student of the class reads it as a link once the page is opened to `4BHIF`

#### Scenario: A homework's handout

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05, and a student opens the plan on 2026-10-06
- **THEN** the first lesson of 2026-10-05 holds the hand-out brick of `CDI 1` with a link to the handout and its due date

#### Scenario: How far the class got

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-11-30, period 1 is held and reads `up to: Chapter 4`, and its continuation in period 5 reads `from: Chapter 4`
- **THEN** the student reads `up to: Chapter 4` and `from: Chapter 4` on the two bricks, and neither brick shows a ✓ or says that it is held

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

The lesson log's grid SHALL show by the clock which lesson counts now, without anybody marking it:

- the lesson that has started and not ended and takes place SHALL be the running one; while none runs, the next lesson that takes place SHALL be the next one. That lesson alone SHALL stand on a light orange ground, and SHALL say "Now" or "Next lesson" in words; while a lesson runs, no lesson SHALL be marked as the next;
- a lesson whose end has passed SHALL be past: in the current week it SHALL say "over" beside its times; in every week the cell's name for assistive technology SHALL say that it is past;
- every other lesson SHALL stand on the page's plain ground, past or to come.

A held entry SHALL be told by the ticked check box on its brick, not by a colour of its own; a lesson SHALL carry no held mark and SHALL NOT change its look by what is held. On the teacher's page, a past lesson that takes place within the window of "The lesson log opens at the lesson still to check off" (the last 14 days, today included) and holds page or text entries not marked as held SHALL say in its head, in words, how many of its entries are not checked off yet (for example "2 not checked off"), and SHALL say nothing of the kind once every one is held; the count SHALL follow every mark and Undo without a reload and SHALL be part of the cell's name for assistive technology. The count SHALL NOT be told by colour alone. A cancelled lesson (a holiday, a day off) SHALL stand on a grey ground with the name of its time off, before and after its end alike, SHALL count nothing, and SHALL never be the running or the next lesson; a week that is all holidays SHALL be grey across. The current week SHALL say "This week" beside its dates, and no other week SHALL. When the next lesson lies in a later week, the head of the current week SHALL name its day and time and lead to it. The page SHALL open at the current week, unless it opens at a lesson still to check off ("The lesson log opens at the lesson still to check off"). The marked lesson and the chosen lesson SHALL be told apart from each other, and a lesson that is both SHALL show both.

Being past SHALL NOT change what a lesson or an entry is for moving, shifting and the lesson plan's coverage: only an entry's mark as held does, for that entry (`lesson-plan`, `lesson-forecast`).

The looks SHALL follow the clock while the page stays open: when a lesson starts or ends, they SHALL change without a reload, without moving the focus and without discarding what is being typed. The students' page SHALL show the same looks, read-only and compact: no room SHALL be kept for grips, menus, check boxes or note fields, a lesson's head SHALL take room only when it says something, and no count of entries not checked off SHALL be shown.

Times SHALL be read in the school's time zone, as the next lesson is.

#### Scenario: Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, and the course has lessons on Monday, periods 1, 4 and 5, none of their entries marked as held
- **THEN** the page opens at the week of 2026-12-14, which stands open and alone says "This week", its three lessons say "over", the first lesson of Monday 2026-12-21 that takes place stands on the orange ground and says "Next lesson", and every other lesson that takes place stands on the plain ground

#### Scenario: During a lesson

- **WHEN** a teacher opens the lesson log on Monday 2026-12-14 while period 4 runs
- **THEN** the lesson of period 1 says "over", that of period 4 stands on the orange ground and says "Now", that of period 5 stands on the plain ground, and no lesson says "Next lesson"

#### Scenario: A lesson ends while the page is open

- **WHEN** the page is open with the focus in a note's field of period 5 and period 4 ends
- **THEN** the lesson of period 4 says "over" and loses the orange ground, that of period 5 takes it and says "Next lesson", and the field keeps the focus and what was typed

#### Scenario: Held and past

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-12-07, period 1 was marked as held, and it is the lesson's only entry
- **THEN** its cell stands on the plain ground like every past lesson, the brick of `In Depth` shows its ticked check box, and the cell has no held mark and no count of its own

#### Scenario: A past lesson not checked off

- **WHEN** the lesson of Monday 2026-12-14, period 5 is over and holds two pages and a text, one page marked as held
- **THEN** its head reads that 2 are not checked off
- **WHEN** the teacher ticks the other two
- **THEN** the count is gone without a reload

#### Scenario: Older than the window

- **WHEN** a teacher opens the lesson log on Monday 2026-12-21 and the lesson of Monday 2026-11-30, period 1 is over and holds two pages, neither marked as held
- **THEN** its head counts nothing, while the past lessons from Tuesday 2026-12-08 on with unheld entries carry their counts

#### Scenario: Past, not held, still moves

- **WHEN** a teacher drags the lesson of Monday 2026-12-07, period 5, which is past and holds no held entry, onto that of Monday 2026-12-21, period 5
- **THEN** the move happens as for any lesson that takes place

#### Scenario: A cancelled lesson last week

- **WHEN** the lesson of Monday 2026-12-07, period 4 was cancelled by `Conference`
- **THEN** its cell names `Conference` on a grey ground, counts nothing, and is never marked as the next lesson

#### Scenario: A student on Saturday

- **WHEN** a student opens the lesson log of their course on Saturday 2026-12-19
- **THEN** the lessons of Monday 2026-12-14 say "over", the next lesson stands on the orange ground, no lesson keeps empty room for controls, and no lesson counts entries not checked off

### Requirement: The lesson log opens at the lesson still to check off

When the signed-in user teaches lessons of the course in the last 14 days, today included, that have started, take place and hold a page or text entry not marked as held, the teacher's lesson log SHALL open at the oldest of these lessons instead of the current week: its week in view and that lesson's cell chosen. Otherwise it SHALL open at the current week. A link to a given week (from "Your next lessons" or a course's next lesson) SHALL still open at that week. The students' page and the page of a closed school year SHALL open at the current week. Opening SHALL NOT mark or change anything.

#### Scenario: Last Monday not checked off

- **WHEN** `amaier` teaches `WMC` of `4BHIF` on Mondays, periods 1 and 5, marked every entry of 2026-12-07 as held, but none of Monday 2026-12-14, period 5, and opens the lesson log on Saturday 2026-12-19
- **THEN** the page opens at the week of 2026-12-14 with the lesson of period 5 chosen

#### Scenario: Everything checked off

- **WHEN** every page and text entry of `amaier`'s lessons of the last 14 days is marked as held
- **THEN** the page opens at the current week, as before

#### Scenario: Only older lessons left

- **WHEN** the only entries not held are in a lesson of 2026-11-23, more than 14 days ago
- **THEN** the page opens at the current week

#### Scenario: A colleague's lesson

- **WHEN** the lesson of Monday 2026-12-14, period 5 is taught by `bhuber` alone and holds an entry not held, and `amaier` opens the lesson log
- **THEN** that lesson does not decide where the page opens

#### Scenario: A link to a week

- **WHEN** a teacher follows the link of a tile of "Your next lessons" to the week of 2026-12-21
- **THEN** the page opens at the week of 2026-12-21

### Requirement: A week row is clearly bounded

In the lesson log's grid, on the teacher's page and on the students' page, each week row SHALL be set apart from the rows above and below it by a line, while the lessons within a row have none between them except in the open current week, whose frame is stronger than the lines inside it, so that a reader looking at one lesson perceives where its week begins and ends. The boundary SHALL run across the whole row, the date and the Info included, and across a band of a week without lessons. It SHALL be visible in light and in dark mode against every ground of a lesson (plain, now or next, cancelled), with a contrast of at least 3:1, SHALL be the same in Chromium and in Firefox, and at a phone's width SHALL set each week's block apart likewise. It SHALL NOT be told by colour alone where the time marks are.

#### Scenario: Looking at one lesson

- **WHEN** a teacher looks at the lesson of Monday 2026-12-21, period 4 in a grid with lessons in the weeks before and after
- **THEN** the row of 2026-12-21 has a line above and below, and none between its periods 1, 4 and 5

#### Scenario: Dark mode

- **WHEN** the teacher reads the grid in dark mode
- **THEN** the boundaries between the weeks are as clearly visible as in light mode

#### Scenario: A phone

- **WHEN** a student opens the lesson log at a width of 390 pixels
- **THEN** each week's block is set apart from the next by the same line

### Requirement: The lesson log takes the keyboard where it opens

When the teacher's lesson log opens, the keyboard focus SHALL be on a lesson that is in view: the chosen lesson when it lies in the week the page opens at, otherwise the first lesson of that week that takes place, otherwise that week's head. Putting the focus there SHALL NOT change the chosen lesson, and SHALL NOT scroll the page away from where it opened. From there the arrow keys SHALL move as before (`A lesson is filled by choosing from the curriculum`).

The grid SHALL have exactly one lesson that is a stop of the Tab key: the chosen lesson. When no lesson from today on takes place and holds no entry, the chosen lesson SHALL be the next lesson that takes place, and after the last lesson of the year the last lesson that takes place, so that a grid with lessons always has one. The tools of the chosen lesson, of its week and of its bricks SHALL be the only tools of the grid that are stops of the Tab key (`planning-bricks`); the grips, menus and fields of every other lesson and week SHALL be reached by moving the choice there.

The students' page and the page of a closed school year, which offer nothing to change, SHALL keep the focus at the top of the page.

#### Scenario: Opening on a Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, every entry of the last 14 days is held, and the first empty lesson from today on is Monday 2026-12-21, period 4
- **THEN** the page opens at the week of 2026-12-14, the focus is on the first lesson of that week that takes place, and the chosen lesson is still that of 2026-12-21, period 4

#### Scenario: Opening at a lesson to check off

- **WHEN** the lesson log opens at the lesson of Monday 2026-12-14, period 5, which still has to be checked off
- **THEN** that lesson is chosen and holds the focus, and the down arrow key moves to the lesson of 2026-12-21, period 5

#### Scenario: Every lesson is planned

- **WHEN** every lesson from today to the end of the school year holds an entry
- **THEN** the chosen lesson is the next lesson that takes place, and pressing Tab from the page's head reaches it

#### Scenario: Tools of another week

- **WHEN** the chosen lesson is in the week of 2026-12-14 and a teacher moves through the page with the Tab key
- **THEN** the focus does not land on a grip, a menu or a field of the week of 2026-11-30

### Requirement: A week's note and a lesson's new text are stored on leaving the field

The field for a new note of a week and the field for a new text of a lesson SHALL store what was typed when the teacher presses Enter and likewise when the focus leaves the field, by Tab or by a click elsewhere. Text that is only whitespace SHALL store nothing. Escape in the field SHALL empty it and store nothing. After storing, the field SHALL be empty and the note or entry SHALL stand at its place; when it was stored with Enter, the focus SHALL be in the field again, and when the focus left, the focus SHALL be where the teacher put it. A refusal SHALL keep the text in the field and SHALL be told as every refusal of the page (`exam-ui-conventions`).

#### Scenario: A note left by Tab

- **WHEN** a teacher types `End of grade entry: 5 Feb` into "Note for the week" of the week of 2027-02-01 and presses Tab
- **THEN** the note is stored, the Info of that week shows it, the save status confirms it, and it is still there after a reload

#### Scenario: A text left by a click

- **WHEN** a teacher types `Repetition` into "Add a text" of the chosen lesson and clicks another lesson
- **THEN** the first lesson holds the text entry `Repetition`, and the lesson clicked is the chosen one

#### Scenario: Changing one's mind

- **WHEN** a teacher types `Repe` into "Add a text" and presses Escape
- **THEN** the field is empty and the lesson holds no new entry

### Requirement: A drag reaches every week and a move by keyboard is announced

While an entry, a lesson or a week is dragged and the pointer nears the upper or lower edge of what is in view of the grid, or the left or right edge of a grid that scrolls sideways in its frame, the page or the frame SHALL scroll in that direction, so that a drop can land on a week that was not in view when the drag began. The slot or mark of the drop SHALL follow what is under the pointer while the view scrolls.

A move by keyboard (`Entries, lessons and weeks are moved by dragging`) SHALL be announced to assistive technology without taking the focus: what was moved and where it now stands, by date and period for an entry and a lesson and by the week's date for a week. A move by keyboard that is not possible, because no lesson lies in that direction, SHALL be announced as such.

#### Scenario: From October to December

- **WHEN** a teacher picks up an entry of Monday 2026-10-12 and holds the pointer at the lower edge of the window
- **THEN** the page scrolls down, and releasing over a lesson of Monday 2026-12-14 puts the entry there

#### Scenario: An entry moved by key

- **WHEN** a teacher focuses the entry `Queries` (PRES) of Monday 2026-12-14, period 1 and presses the key for moving with the down arrow
- **THEN** the entry stands in the lesson of 2026-12-21, period 1, keeps the focus, and assistive technology is told that `Queries` now stands on Monday 2026-12-21, period 1

#### Scenario: Nowhere to go

- **WHEN** the teacher presses the key for moving with the down arrow on an entry of the last lesson of the school year
- **THEN** nothing moves, and assistive technology is told that there is no later lesson

### Requirement: The lesson log's columns fit beside the curriculum

At a window width of 1440 pixels, with the reader's navigation and the curriculum's panel open, the lesson log of a course with up to three lessons a week SHALL show every lesson's column, and the Info below them, without scrolling sideways. With more lessons a week, or less room, the grid SHALL scroll sideways in its frame (`planning-bricks`).

#### Scenario: Three lessons a week

- **WHEN** a teacher opens the lesson log of `WMC` of `4BHIF`, taught on Monday in periods 1, 4 and 5, at 1440 pixels with the panel open
- **THEN** the week, the three lessons and the Info are all in view, and nothing scrolls sideways

### Requirement: A lesson's tools stand apart from a brick's and its menu is grouped

In a lesson log a lesson's grip and menu SHALL stand in the lesson's head, in a place and a form of their own, so that they are not mistaken for the grip and the menu of the lesson's first brick: the lesson's menu SHALL NOT look like a brick's menu, and the two SHALL NOT stand one above the other at the same distance from the edge. The lesson's menu SHALL group its actions under headings in this order: moving (push from here, pull back from here), held (marking all entries as held, when it is offered), and the lesson plan (taking over, going back). Push from here and pull back from here SHALL each appear once; choosing one SHALL then ask for its reach, this column or all columns, before anything changes, and Escape there SHALL change nothing. An action that is not offered for the lesson SHALL NOT be listed. A menu of a lesson, a week or a brick that would hold a single action SHALL instead be a button that does that action and names it.

The menus and their groups SHALL be reachable and named by keyboard and for assistive technology as before.

#### Scenario: The lesson's menu and the first brick's

- **WHEN** a teacher looks at the chosen lesson, which holds `In Depth` (PRES) as its first entry
- **THEN** the lesson's tools stand in its head and look different from the menu of `In Depth`

#### Scenario: Pushing in one column

- **WHEN** a teacher opens the menu of Monday 2026-12-14, period 1, chooses push from here and then this column
- **THEN** the push happens in that column only, as pushing from a lesson says, and the menu listed push from here once

#### Scenario: Changing one's mind about the reach

- **WHEN** a teacher chooses pull back from here and presses Escape when asked for the reach
- **THEN** nothing changes and the focus is back on the lesson's menu

#### Scenario: A lesson that offers one action

- **WHEN** a cancelled lesson holds entries and offers only to push from here
- **THEN** its head shows one button that pushes from here, asking for the reach, and no menu

### Requirement: The lesson log puts one row of head before its grid

The teacher's lesson log SHALL show before its grid the page's heading and one row that holds the page's tools and notices, among them "View as a student", the counts of cancelled lessons that hold content and of entries without a lesson ("Content on a lesson that does not take place stays visible"), and the page's save status. A notice that has nothing to say SHALL NOT be shown. Everything the page showed before its grid SHALL stay reachable from that row: the list of entries without a lesson SHALL open from its count at the window's lower edge, in reach of whichever week is in view, and the first cancelled lesson with content SHALL be reached from its count. At a phone's width the row SHALL wrap without the page scrolling sideways.

#### Scenario: A lesson log without notices

- **WHEN** a teacher opens the lesson log of a course without cancelled lessons with content and without entries without a lesson
- **THEN** one row of tools stands between the page's heading and the grid

#### Scenario: Entries without a lesson

- **WHEN** twelve entries have no lesson after Monday, period 4 was removed from the timetable
- **THEN** the row says that twelve entries have no lesson, and choosing it lists them at the window's lower edge with date and period, each draggable into a cell and removable

### Requirement: Where an item of the curriculum is used

A click on an item of the curriculum's panel, or Enter with the focus on it, SHALL unfold below it the lessons that hold it, in order of date and period, each with its weekday, date and period. An item SHALL count as used in a lesson that holds an entry made from it or of the same page, and planned graded work in the lesson that holds its hand-out brick or its test's sitting; what only shows through from the lesson plan SHALL NOT be listed. An item used nowhere SHALL say so. At most one item SHALL be unfolded; a second click or Escape SHALL fold it.

A click on a lesson of that list SHALL scroll to it, make it the chosen lesson and highlight the item's brick there. Pointing at an item, or moving the keyboard focus onto it, SHALL highlight every brick of it the page shows, in the look a task's two bricks are highlighted in (`lesson-log-tasks`), and pointing at a lesson of the list only the brick there. The highlight SHALL go when the pointer or focus leaves.

#### Scenario: Finding a topic again

- **WHEN** `(02) In Depth (PRES)` stands in the lessons of Monday 2026-10-05, period 4 and Monday 2026-11-30, period 1, and a teacher clicks it in the panel and then the second date
- **THEN** both lessons were listed with their dates, the page scrolls to the week of 2026-11-30, the lesson of period 1 is the chosen one, and its brick `In Depth` is highlighted

#### Scenario: Pointing at an item

- **WHEN** the pointer rests on that item
- **THEN** its two bricks are highlighted until the pointer leaves

#### Scenario: Not used yet

- **WHEN** a teacher clicks an item no lesson holds
- **THEN** the list says that it is not used yet and offers "Add to the chosen lesson"

### Requirement: Every lesson of the lesson log shows its date

Every lesson of a lesson log SHALL show its weekday and its date, day and month, in its head, on the teacher's page and on the students' page, in every week and not only in the current one, a cancelled lesson included. At a phone's width the lesson's label SHALL carry its weekday, its date and its period. The date SHALL be part of the lesson's name for assistive technology once, not twice. A week shown as one band SHALL keep the band's name and the week's dates.

The week column SHALL name a week by the weekday and date of its Monday without the year; the heading of each semester SHALL name the year or years its weeks lie in.

The date SHALL NOT make a lesson's head look like a tool or a link, and SHALL NOT make the lesson log of a course with up to three lessons a week scroll sideways at 1440 pixels ("The lesson log's columns fit beside the curriculum").

#### Scenario: A lesson in March

- **WHEN** a teacher opens the lesson log of `4BHIF WMC` and looks at the week of 2027-03-01
- **THEN** its lesson of period 4 reads Monday and 1 March in its head, and the week column reads Monday and 1 March without a year

#### Scenario: A student on a phone

- **WHEN** a student opens the lesson log at a width of 390 pixels
- **THEN** each lesson's label reads its weekday, its date and its period, such as Thursday, 14 January, period 5

#### Scenario: The semester's heading

- **WHEN** the first semester runs from September 2026 to February 2027
- **THEN** its heading names 2026/27, and no week of it names a year

#### Scenario: A cancelled lesson

- **WHEN** the lesson of Monday 2027-01-11, period 5 is cancelled by `Conference`
- **THEN** its cell shows its date and `Conference`

### Requirement: This week and each semester are one step away

The bar that stays in view above the lesson log's grid SHALL lead, beside the months, to the current week and to the first week of each semester, on the teacher's and on the students' page. At a phone's width these controls SHALL stay in view while the page scrolls, without the page scrolling sideways and without being pushed out of view by the months.

The way to the current week SHALL be offered while today lies in the school year, in the holidays too, and SHALL say when the current week is already in view. Each control SHALL bring its week below the bars and heads that stay in view, SHALL be reachable by keyboard, and SHALL NOT change the chosen lesson. A reader who asked for reduced motion SHALL be taken there without an animation.

#### Scenario: Back from June on a phone

- **WHEN** a student at a width of 390 pixels has scrolled to June 2027 on 2027-01-12 and taps "This week"
- **THEN** the week of 2027-01-11 is in view below the bar

#### Scenario: To the second semester

- **WHEN** a teacher chooses the second semester in the bar
- **THEN** the heading and the first week of the second semester are in view, and the chosen lesson is the one chosen before

#### Scenario: After the school year

- **WHEN** a teacher opens the lesson log after the school year has ended
- **THEN** the bar offers the months and the semesters and no way to the current week

### Requirement: The lesson log explains its looks

The lesson log SHALL have a legend that shows each look with a real tray or brick beside its words: the running or next lesson, a past and a cancelled lesson, the chosen lesson, the check box of a held entry and the count not checked off, a continued entry with "up to" and "from", an entry of the lesson plan showing through and a planned brick, a hand-out and a due brick, a running project, a test's sitting, and each kind's tag with its kind in full.

On the teacher's page the legend SHALL be part of the page's help (`exam-ui-conventions`, "Explanations fold away"). On the students' page it SHALL stand above the grid as one line that unfolds, folded at first, its state remembered in that browser. The students' legend SHALL explain only what a student's page can show: neither the chosen lesson, nor held entries, nor the count. The looks of the lesson plan SHALL be explained only for a course that uses one.

The legend's bricks SHALL NOT be stops of the Tab key, SHALL offer no action, and SHALL read in light and in dark mode as the grid's do.

#### Scenario: A teacher asks what the dashed brick means

- **WHEN** a teacher opens the help of a lesson log whose course uses a lesson plan
- **THEN** it shows a dashed brick with the words that it comes from the lesson plan and is not an entry yet

#### Scenario: A student's legend

- **WHEN** a student opens the lesson log for the first time
- **THEN** one folded line offers the legend, and unfolding it shows the kinds in full, the next lesson, a cancelled lesson and the homework bricks, and nothing about held entries

#### Scenario: Without a lesson plan

- **WHEN** the course uses no lesson plan
- **THEN** the legend does not mention one

### Requirement: The students' plan feeds the reader's sidebar

The module SHALL answer the reader's pages with the courses of the signed-in user that have a plan, and with one course's material by blocks as that user may see it, for the reader's tabs and material view (`reader-topic-tabs`): the blocks of the course's curriculum that hold a page of the students' lesson log, each with its title and these pages, every page with the lessons that name it and whether it is an entry or shows through from the lesson plan. For a student the answer SHALL hold no page, link, name or date that the students' page of the plan does not show that student, and the rule that a student is never told whether an entry is held SHALL hold here as well. The answer SHALL be given only to an authenticated session, SHALL treat a course that is not the user's as one that does not exist, and SHALL hold nothing of a closed school year.

#### Scenario: A student asks for their course

- **WHEN** a student of `4AHIF` asks for the material of `WMC`
- **THEN** the answer holds, by block, the pages, links and dates the students' page of that plan shows them, and no field says that an entry is held

#### Scenario: A closed year

- **WHEN** the school year of a course has been closed
- **THEN** the course is not among the user's courses and a request for it is answered as for a course that does not exist

#### Scenario: Without a session

- **WHEN** the request comes without an authenticated session
- **THEN** it is refused as every request to the module is
