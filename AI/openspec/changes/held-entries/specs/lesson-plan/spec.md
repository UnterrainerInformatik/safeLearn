## ADDED Requirements

### Requirement: An entry is marked as held, and an entry reached part-way continues in the next

A user who may change the plan SHALL be able to mark a page or text entry of a dated lesson that takes place, on a date not after today, as held, and to take the mark back, from the entry's actions. Each lesson that takes place, on a date not after today, and holds a page or text entry that is not held SHALL also offer to mark all its page and text entries as held at once. Each of these SHALL be saved as it is made. A held entry SHALL show a ✓ on its brick and SHALL say that it is held in its accessible name, not by colour alone.

A held entry SHALL stay fixed only against moves of lessons and weeks, shifts and going back to the forecast (`lesson-forecast`): by hand it SHALL stay changeable like any entry — its note, its place in its lesson, its removal with Undo, and dragging it into another lesson. Dragged into a lesson after today it SHALL no longer be held. A task brick (`lesson-log-tasks`) SHALL NOT be marked as held. A request to mark as held an entry of a lesson after today, an entry of a cancelled lesson or a task brick SHALL be refused.

Each page or text entry of a lesson that takes place SHALL offer "Reached up to …", which asks for an optional text of up to 100 characters, for example how far the class got. Confirming it SHALL, as one change:

- add a continuation of the entry — the same page or text, marked as continued, with an empty note, carrying the text as its "from" — to the next lesson that takes place and is taught by a teacher of the entry's lesson, after that lesson's held entries and before its other entries;
- give the entry itself the text as its "up to";
- mark the entry as held when its lesson is not after today.

Without a text, neither "up to" nor "from" SHALL be set. The change SHALL offer Undo, which SHALL take back all three. When no such lesson follows in the school year, the action SHALL NOT be offered. A continuation SHALL be shown as continued and SHALL be an entry like any other afterwards, free to be moved.

A brick SHALL show its entry's "up to" as `up to: <text>` and its "from" as `from: <text>`. Where the reader may change the plan, each SHALL be changeable and removable in the brick, as its note is (`planning-bricks`), and SHALL save as it changes; elsewhere each SHALL be shown as text.

#### Scenario: Marking an entry as held

- **WHEN** a teacher marks the entry `(02) In Depth (PRES)` of the lesson of Monday 2026-12-14, period 1 as held on 2026-12-14
- **THEN** its brick shows a ✓, still after a reload, the other entries of that lesson are not held, and the cell itself carries no held mark

#### Scenario: An entry in the future

- **WHEN** a request marks an entry of a lesson of next week as held
- **THEN** it is refused and nothing changes

#### Scenario: A whole lesson at once

- **WHEN** the lesson of Monday 2026-12-14, period 5 holds two pages, a text and the due brick of `CDI 1`, and a teacher chooses to mark all its entries as held
- **THEN** the two pages and the text are held, and the due brick is not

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

## MODIFIED Requirements

### Requirement: The plan's page shows the school year as a grid of weeks and lessons

A course's page SHALL link to the page of its plan. The plan's page SHALL show a grid with one row per week of the course's school year, from the week the year starts in to the week it ends in, each row naming the date of its Monday and the number of its week, and with the weeks of the first and of the second semester under a heading each. The grid SHALL have one column per weekly lesson of the course — a weekday and period in which at least one teacher has entered a lesson — in order of weekday and period. A column's head SHALL name the lesson by its display name, or by the course's subject when it has none, its weekday and period, and its teachers, by name where the directory knows them and by username otherwise. A last column, Info, SHALL belong to the week.

A cell SHALL show the entries of its dated lesson in their order: a page by its name without its position, with its kind (`material-names`), as a link to the page, and its note; a dead page marked as dead, not by colour alone; a text as its text; a task brick of a homework or a project (`lesson-log-tasks`). A held entry SHALL be shown as held by its ✓, and an entry's "up to" and "from" by their texts ("An entry is marked as held, and an entry reached part-way continues in the next"). A cell whose lesson is cancelled SHALL say so with the name of the time off; a week in which every lesson of the course is cancelled SHALL be shown as one band with that name.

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

#### Scenario: Held and planned in one cell

- **WHEN** the lesson of Monday 2026-12-14, period 1 holds `(02) In Depth (PRES)`, held and reading `up to: Chapter 4`, and the text `Exercise`, not held
- **THEN** the cell shows `In Depth` with a ✓ and `up to: Chapter 4`, and `Exercise` without a ✓

#### Scenario: Opening the page in December

- **WHEN** a teacher opens the plan on Friday 2026-12-18
- **THEN** the row of 2026-12-14 is highlighted and in view, and the first lesson of Monday 2026-12-21 is marked as the next lesson

#### Scenario: A course without lessons

- **WHEN** no teacher has entered a lesson in the course
- **THEN** the page shows no grid and links to the course's page to enter the lessons

### Requirement: A lesson is filled by choosing from the curriculum

For a user who may change the plan, the page SHALL show the course's curriculum (`curriculum`) beside the grid: its blocks under their semesters with their items and dividers. An item SHALL be ticked when the plan holds an entry that was made from it or an entry of the same page; the number of lessons it is planned in SHALL be told. The panel SHALL be foldable, and its state SHALL be remembered per user. A course without a curriculum SHALL offer the choice of one there.

A click on a cell SHALL make its lesson the chosen lesson; when the page opens, the chosen lesson SHALL be the first lesson from today on that takes place and holds no entry. A click on an item of the curriculum SHALL add it to the chosen lesson as its last entry — a page item as that page with the item's note, a text item as its text — and SHALL then move the choice to the next lesson after it that takes place and holds no entry. Holding Shift while clicking SHALL add the item and leave the choice where it is. A lesson that is cancelled SHALL NOT be filled this way.

In a cell, a user who may change the plan SHALL also be able to add a page from the corpus picker, to type a text entry, to change an entry's note or text in a field that saves as it changes, to reorder the cell's entries, and to remove an entry. In the Info of a week they SHALL be able to add, change and remove the week's notes. Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome, and removing SHALL offer Undo (`exam-ui-conventions`).

All of this SHALL be possible by keyboard: the arrow keys SHALL move the choice between cells, the items of the curriculum SHALL be reachable and addable with Enter, and each cell SHALL carry an accessible name with its date, its lesson and whether it is cancelled.

#### Scenario: A semester in a row of clicks

- **WHEN** the lessons of Monday 2027-01-11, periods 1, 4 and 5, are empty, a teacher clicks the cell of period 1 and then clicks the items `(01) Basics (PRES)`, `(02) Docker Compose (TECH)` and `(03) Database Containers for Quarkus (PRES)` of the block `Docker`
- **THEN** period 1 holds `Basics`, period 4 `Docker Compose` and period 5 `Database Containers for Quarkus`, the three items are ticked, and the chosen lesson is the first empty one of Monday 2027-01-18

#### Scenario: Two items in one lesson

- **WHEN** a teacher clicks a cell, clicks an item with Shift held and then a second item
- **THEN** the lesson holds both entries, and the choice has moved on only after the second

#### Scenario: Skipping the holidays

- **WHEN** the chosen lesson is the last one of Monday 2026-12-21 and the teacher clicks an item
- **THEN** the item is entered there, and the chosen lesson is the first empty lesson of Monday 2027-01-11

#### Scenario: Filling a lesson with a held entry

- **WHEN** a teacher clicks the cell of today's first lesson, which holds a held entry, and clicks an item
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

### Requirement: Students see the plan of their courses

A student SHALL be able to open the plan of every course of a class whose roster holds them (`class-roster`), in school years that are not closed, on a page of their own; the student's page of tests and results SHALL link to it per course. For a course of another class the page SHALL be answered as not found.

The page SHALL show the same grid for the whole school year, the future included, and nothing that changes it: the columns with the lesson's name, weekday, period and teachers; the entries with their kind and note, and with their "up to" and "from" texts, a page as a link when the student may read it under the page's own permissions at that moment and as its name without a link otherwise; a dead page as its name; cancelled lessons with the name of their time off; the current week highlighted and in view. It SHALL show the first sittings of the course's tests and the make-ups the student is entered in, by the test's name without a link, and the hand-out and due bricks of the course's homework and projects (`lesson-log-tasks`), a homework's hand-out brick linked to its handout once that is visible to the student (`homework-handout`). It SHALL show the weeks' notes. It SHALL NOT show the curriculum, entries without a lesson, another student's make-up, whether an entry is held, or any action.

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

#### Scenario: How far the class got

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-11-30, period 1 is held and reads `up to: Chapter 4`, and its continuation in period 5 reads `from: Chapter 4`
- **THEN** the student reads `up to: Chapter 4` and `from: Chapter 4` on the two bricks, and neither brick shows a ✓ or says that it is held

#### Scenario: Another class's course

- **WHEN** a student of `4AHIF` asks for the plan of `WMC` of `4BHIF`
- **THEN** the page is answered as not found

#### Scenario: On a phone

- **WHEN** a student opens the plan at a width of 390 pixels
- **THEN** each week is a block naming its date, with its lessons below each other, and the page does not scroll sideways

### Requirement: The lesson log marks what is over and what runs now

The lesson log's grid SHALL show each dated lesson by the clock in one of three looks, without anybody marking it:

- a lesson whose end has passed SHALL be past: its tray green, whether its entries were marked as held or not, its bricks as they are, without a wash over them; the cell's name for assistive technology SHALL say that it is past, and no word "past" SHALL be shown on the page;
- the lesson that has started and not ended and takes place SHALL be the running one; while none runs, the next lesson that takes place SHALL be the next one. That lesson alone SHALL keep the plain tray with an orange outline, and SHALL say "Now" or "Next lesson" in words beside it; while a lesson runs, no lesson SHALL be marked as the next;
- every lesson after it that takes place SHALL be future: its tray light grey.

A held entry SHALL be told only by the ✓ on its brick, not by a colour of its own; a lesson SHALL carry no held mark. A cancelled lesson (a holiday, a day off) SHALL keep its hatching and its name, SHALL be green under it once its end has passed and grey before, and SHALL never be the running or the next lesson. The date column SHALL follow the weeks: a week's head green once the week is over, in an orange tint for the current week, grey for the weeks to come; a week that is all holidays SHALL be green across once over and grey before. No week SHALL carry the words "This week", and the page SHALL open at the current week. The orange outline and the chosen lesson SHALL be told apart from each other, from the green and the grey, and from the bricks' colours.

Being past SHALL NOT change what a lesson or an entry is for moving, shifting and the lesson plan's coverage: only an entry's mark as held does, for that entry (`lesson-plan`, `lesson-forecast`).

The looks SHALL follow the clock while the page stays open: when a lesson starts or ends, they SHALL change without a reload, without moving the focus and without discarding what is being typed. The students' page SHALL show the same looks, read-only and compact: no room SHALL be kept for grips, menus or note fields, and a lesson's head SHALL take room only when it says something.

Times SHALL be read in the school's time zone, as the next lesson is.

#### Scenario: Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, and the course has lessons on Monday, periods 1, 4 and 5, none of their entries marked as held
- **THEN** the three lessons of Monday 2026-12-14 and those before them are green, the first lesson of Monday 2026-12-21 that takes place is outlined in orange and says "Next lesson", the later ones are grey, the date of 2026-12-14 is tinted orange, those before it green and those after it grey, the page opens at the row of 2026-12-14, and no row says "This week"

#### Scenario: During a lesson

- **WHEN** a teacher opens the lesson log on Monday 2026-12-14 while period 4 runs
- **THEN** the lesson of period 1 is green, that of period 4 is outlined in orange and says "Now", that of period 5 is grey, and no lesson says "Next lesson"

#### Scenario: A lesson ends while the page is open

- **WHEN** the page is open with the focus in a note's field of period 5 and period 4 ends
- **THEN** the lesson of period 4 turns green, that of period 5 is outlined in orange and says "Next lesson", and the field keeps the focus and what was typed

#### Scenario: Held and past

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-12-07, period 1 was marked as held
- **THEN** its cell is green like every past lesson, the brick of `In Depth` shows a ✓, and the cell has no held mark of its own

#### Scenario: Past, not held, still moves

- **WHEN** a teacher drags the lesson of Monday 2026-12-07, period 5, which is past and holds no held entry, onto that of Monday 2026-12-21, period 5
- **THEN** the move happens as for any lesson that takes place

#### Scenario: A cancelled lesson last week

- **WHEN** the lesson of Monday 2026-12-07, period 4 was cancelled by `Conference`
- **THEN** its cell names `Conference`, keeps its hatching and is green under it, and is never marked as the next lesson

#### Scenario: A student on Saturday

- **WHEN** a student opens the lesson log of their course on Saturday 2026-12-19
- **THEN** the lessons of Monday 2026-12-14 are green, the next lesson is outlined in orange, the later ones are grey, and no lesson keeps empty room for controls

## REMOVED Requirements

### Requirement: A lesson is marked as held, and an unfinished entry continues in the next

**Reason**: Held is a mark of an entry now, not of a lesson, and "Not finished" is replaced by "Reached up to …", which records how far the class got.

**Migration**: See "An entry is marked as held, and an entry reached part-way continues in the next". Every page and text entry of a lesson marked as held becomes held, with the same teacher and time; the lesson marks go, and a held lesson without such entries keeps no mark.
