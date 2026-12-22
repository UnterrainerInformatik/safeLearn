## ADDED Requirements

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

The teacher's lesson log SHALL show before its grid the page's heading and one row that holds the page's tools and notices, among them "View as a student", the counts of cancelled lessons that hold content and of entries without a lesson ("Content on a lesson that does not take place stays visible"), and the page's save status. A notice that has nothing to say SHALL NOT be shown. Everything the page showed before its grid SHALL stay reachable from that row: the list of entries without a lesson SHALL open from its count, and the first cancelled lesson with content SHALL be reached from its count. At a phone's width the row SHALL wrap without the page scrolling sideways.

#### Scenario: A lesson log without notices

- **WHEN** a teacher opens the lesson log of a course without cancelled lessons with content and without entries without a lesson
- **THEN** one row of tools stands between the page's heading and the grid

#### Scenario: Entries without a lesson

- **WHEN** twelve entries have no lesson after Monday, period 4 was removed from the timetable
- **THEN** the row says that twelve entries have no lesson, and choosing it lists them with date and period, each draggable into a cell and removable

## MODIFIED Requirements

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

### Requirement: The lesson log marks what is over and what runs now

The lesson log's grid SHALL show each dated lesson by the clock in one of three looks, without anybody marking it:

- a lesson whose end has passed SHALL be past: its tray green, whether its entries were marked as held or not, its bricks as they are, without a wash over them; the cell's name for assistive technology SHALL say that it is past, and no word "past" SHALL be shown on the page;
- the lesson that has started and not ended and takes place SHALL be the running one; while none runs, the next lesson that takes place SHALL be the next one. That lesson alone SHALL keep the plain tray with an orange outline, and SHALL say "Now" or "Next lesson" in words beside it; while a lesson runs, no lesson SHALL be marked as the next;
- every lesson after it that takes place SHALL be future: its tray light grey.

A held entry SHALL be told by the ticked check box on its brick, not by a colour of its own; a lesson SHALL carry no held mark and SHALL NOT change its look by what is held. On the teacher's page, a past lesson that takes place within the window of "The lesson log opens at the lesson still to check off" (the last 14 days, today included) and holds page or text entries not marked as held SHALL say in its head, in words, how many of its entries are not checked off yet (for example "2 not checked off"), and SHALL say nothing of the kind once every one is held; the count SHALL follow every mark and Undo without a reload and SHALL be part of the cell's name for assistive technology. The count SHALL NOT be told by colour alone and SHALL NOT turn the lesson's tray from green. A cancelled lesson (a holiday, a day off) SHALL keep its hatching and its name, SHALL be green under it once its end has passed and grey before, SHALL count nothing, and SHALL never be the running or the next lesson. The date column SHALL follow the weeks: a week's head green once the week is over, in an orange tint for the current week, grey for the weeks to come; a week that is all holidays SHALL be green across once over and grey before. No week SHALL carry the words "This week", and the page SHALL open at the current week, unless it opens at a lesson still to check off ("The lesson log opens at the lesson still to check off"). The orange outline and the chosen lesson SHALL be told apart from each other, from the green and the grey, and from the bricks' colours.

Being past SHALL NOT change what a lesson or an entry is for moving, shifting and the lesson plan's coverage: only an entry's mark as held does, for that entry (`lesson-plan`, `lesson-forecast`).

The looks SHALL follow the clock while the page stays open: when a lesson starts or ends, they SHALL change without a reload, without moving the focus and without discarding what is being typed. The students' page SHALL show the same looks, read-only and compact: no room SHALL be kept for grips, menus, check boxes or note fields, a lesson's head SHALL take room only when it says something, and no count of entries not checked off SHALL be shown.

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

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-12-07, period 1 was marked as held, and it is the lesson's only entry
- **THEN** its cell is green like every past lesson, the brick of `In Depth` shows its ticked check box, and the cell has no held mark and no count of its own

#### Scenario: A past lesson not checked off

- **WHEN** the lesson of Monday 2026-12-14, period 5 is over and holds two pages and a text, one page marked as held
- **THEN** its tray is green and its head reads that 2 are not checked off
- **WHEN** the teacher ticks the other two
- **THEN** the count is gone without a reload

#### Scenario: Older than the window

- **WHEN** a teacher opens the lesson log on Monday 2026-12-21 and the lesson of Monday 2026-11-30, period 1 is over and holds two pages, neither marked as held
- **THEN** its tray is green and its head counts nothing, while the past lessons from Tuesday 2026-12-08 on with unheld entries carry their counts

#### Scenario: Past, not held, still moves

- **WHEN** a teacher drags the lesson of Monday 2026-12-07, period 5, which is past and holds no held entry, onto that of Monday 2026-12-21, period 5
- **THEN** the move happens as for any lesson that takes place

#### Scenario: A cancelled lesson last week

- **WHEN** the lesson of Monday 2026-12-07, period 4 was cancelled by `Conference`
- **THEN** its cell names `Conference`, keeps its hatching and is green under it, counts nothing, and is never marked as the next lesson

#### Scenario: A student on Saturday

- **WHEN** a student opens the lesson log of their course on Saturday 2026-12-19
- **THEN** the lessons of Monday 2026-12-14 are green, the next lesson is outlined in orange, the later ones are grey, no lesson keeps empty room for controls, and no lesson counts entries not checked off

### Requirement: A lesson is filled by choosing from the curriculum

For a user who may change the plan, the page SHALL show the course's curriculum (`curriculum`) beside the grid: its blocks under their semesters with their items and dividers. An item SHALL be ticked when the plan holds an entry that was made from it or an entry of the same page; the number of lessons it is planned in SHALL be told. The panel SHALL be foldable. Until the teacher has folded or opened it, the panel SHALL start open when a lesson from today on that takes place holds no entry, and folded otherwise; at a phone's width it SHALL start folded. Once the teacher folds or opens it, that choice SHALL be remembered per user and SHALL decide how the panel starts on wider screens. A course without a curriculum SHALL offer the choice of one there.

A click on a cell SHALL make its lesson the chosen lesson; when the page opens, the chosen lesson SHALL be the first lesson from today on that takes place and holds no entry. A click on an item of the curriculum SHALL add it to the chosen lesson as its last entry — a page item as that page with the item's note, a text item as its text — and SHALL then move the choice to the next lesson after it that takes place and holds no entry. Holding Shift while clicking SHALL add the item and leave the choice where it is. A lesson that is cancelled SHALL NOT be filled this way.

In a cell, a user who may change the plan SHALL also be able to add a page from the corpus picker, to type a text entry, to change an entry's note or text, which is shown as text and becomes a field that saves as it changes when worked on (`planning-bricks`), to reorder the cell's entries, and to remove an entry. In the Info of a week they SHALL be able to add, change and remove the week's notes. Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome, and removing SHALL offer Undo (`exam-ui-conventions`).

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
