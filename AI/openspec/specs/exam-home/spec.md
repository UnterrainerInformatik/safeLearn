# exam-home Specification

## Purpose
The exam module's start page for a teacher. It shows what needs the teacher now and this week, leads in one click to each of their own courses, and keeps the school year's administration below that.

## Requirements

### Requirement: The start page shows what is due now and this week

The module's start page `/exam/`, for the current school year, SHALL begin with a section "Now and this week" that lists, for the courses of the classes the session sees (`class-teachers`):

- every sitting that is running, with its test, class and course, the time it ends at the latest, and how many participants are writing, have submitted and are flagged. Each entry SHALL link to the sitting's live view and to its class screen.
- every sitting scheduled from now to the end of the seventh day ahead, earliest first, with its date and time, test, class and course, and a link to the test's page.
- for each course, the columns that hold at least one result and are not released (`column-grade-release`), as one entry that gives their number and the number of results the students do not see yet. It SHALL link to the course's gradebook.

Running sittings SHALL come first, then the scheduled ones, then the unreleased columns. When none of them exists, the section SHALL say that nothing is due this week, in one line.

#### Scenario: A test is running

- **WHEN** a teacher of `4AHIF` opens `/exam/` while a sitting of `WMC 4AHIF` runs, with 10 writing, 5 submitted and 3 flagged
- **THEN** the first entry names that test, `4AHIF` and `WMC`, the numbers 10, 5 and 3, and its end time, and one click on it opens the live view

#### Scenario: A sitting on Monday

- **WHEN** it is Thursday and a sitting of `WMC 4AHIF` is scheduled for Monday 09:00
- **THEN** the section lists it with Monday's date and time and a link to the test's page

#### Scenario: Unreleased results

- **WHEN** two test columns of `WMC 4AHIF` hold 28 results together and are not released
- **THEN** the section holds one entry for `4AHIF · WMC` that names 2 columns and 28 results and links to the gradebook

#### Scenario: Another teacher's class

- **WHEN** a sitting of `3BHIF` runs and the teacher is not entered in `3BHIF`
- **THEN** the section does not list it

#### Scenario: A quiet week

- **WHEN** nothing runs, nothing is scheduled in the next seven days and every column with results is released
- **THEN** the section is one line that says nothing is due this week

### Requirement: The start page lists the teacher's own courses as cards

Below "Now and this week", the start page SHALL list, as one card each, the courses of the school year shown in the classes the session is entered in, ordered by class and subject. A card SHALL name class and subject, how many students attend, and how many tests and projects the course holds, or that it holds no test yet. It SHALL carry the links **Gradebook** and **Tests**, and with periods configured also **Lesson log**, which opens the course's lesson log (`lesson-plan`). A session acting as an admin SHALL see the cards of the classes it is entered in. When there is none, the start page SHALL say so and point to the classes of the year below.

#### Scenario: Into the gradebook in one click

- **WHEN** a teacher entered in `4AHIF`, which has `WMC` and `POS`, opens `/exam/`
- **THEN** it shows the cards `4AHIF · WMC` and `4AHIF · POS`, and Gradebook on the first opens the gradebook of `WMC 4AHIF`

#### Scenario: A course without tests

- **WHEN** `POS 4AHIF` holds no test
- **THEN** its card says that it holds no test yet and still offers Gradebook and Tests

#### Scenario: An admin entered in no class

- **WHEN** an admin entered in no class opens `/exam/`
- **THEN** the page shows no course card, says so, and the classes of the year are listed below

#### Scenario: Into the lesson log in one click

- **WHEN** periods are configured and the teacher chooses Lesson log on the card `4AHIF · WMC`
- **THEN** the lesson log of `WMC 4AHIF` opens, where "The lesson log opens at the lesson still to check off" says

#### Scenario: No lesson log without periods

- **WHEN** an instance without `SCHOOL_PERIODS` shows the cards
- **THEN** a card carries Gradebook and Tests only

### Requirement: The school year's administration is below the courses

Below the course cards the start page SHALL carry the school year's administration, under a heading that names the year and its dates:

- the table of its classes,
- making it current,
- renaming and deleting it,
- the classes proposed for the next year,
- closing it,
- the removal of leavers' records.

Each part SHALL keep the conditions and refusals it has today. On the current school year the administration SHALL be folded until the teacher opens it. Whether it is open SHALL be remembered per user, as the module's help is. When a school year other than the current one is shown, which happens after choosing it in the bar, the page SHALL show no "Now and this week" section, the course cards of that year, and its administration open.

#### Scenario: Folded on the current year

- **WHEN** a teacher opens `/exam/` for the first time
- **THEN** the administration of `2026/27` is folded below the course cards, and opening it shows the table of classes

#### Scenario: Another year

- **WHEN** a teacher chooses `2025/26` in the bar
- **THEN** the page shows the course cards of `2025/26` and its administration open, and no "Now and this week"

#### Scenario: Retention

- **WHEN** leavers' records are past the retention period on the current year
- **THEN** their removal is offered inside the administration, as before, and not above the course cards

### Requirement: The start page lets the teacher check off their past lessons

With periods configured, the module's start page SHALL show, for the current school year, a section "To check off" before "Your next lessons": the dated lessons the signed-in teacher teaches (`course-timetable`) of the last 14 days, today included, that have started, take place and hold at least one page or text entry not marked as held (`lesson-plan`), latest first. Each lesson SHALL be a tile as in "Your next lessons", with its date, period and clock times, its class and course, and its entries as the lesson log shows them — kind, link to the page, note, ✓ of a held entry, "up to" and "from" — and a link to its week in the course's lesson log.

On a tile the teacher SHALL be able to do what the lesson log offers for held entries, with the same rules and saved as it is made: mark a page or text entry as held and take the mark back, mark all the lesson's page and text entries as held at once, and "Reached up to …" on an entry, with its Undo. A task brick SHALL be shown but not offered as held. A tile whose entries became all held SHALL stay where it is, say that the lesson is checked off and keep the controls to take a mark back, until the page is loaded anew; the section SHALL then no longer list it.

The section's heading SHALL tell how many lessons are listed. When lessons older than 14 days that the teacher teaches still hold entries not held, the section SHALL say how many in one line, without listing them. When no lesson is to be checked off, the section SHALL say so in one line. The tiles SHALL flow as those of "Your next lessons" and fit a phone's width without scrolling sideways. Without periods configured, or for a teacher who has entered no lesson, the section SHALL NOT be shown.

#### Scenario: Right after the lesson

- **WHEN** `amaier` teaches `WMC` of `4BHIF` on Monday 2026-12-14, periods 1 and 5, period 1 holds `(02) In Depth (PRES)` and the text `Exercise`, none held, and opens the start page at 09:00 that day
- **THEN** "To check off" lists the lesson of period 1 with both entries, and not the lesson of period 5, which has not started

#### Scenario: Checking off an entry on the tile

- **WHEN** the teacher marks `(02) In Depth (PRES)` as held on that tile
- **THEN** its brick shows a ✓, the lesson log of `WMC 4BHIF` shows it as held, and the tile still lists the lesson because `Exercise` is not held

#### Scenario: Checking off the whole lesson

- **WHEN** the teacher chooses to mark all entries of that tile as held
- **THEN** both entries show a ✓, the tile says the lesson is checked off and stays in place, and after a reload the section no longer lists it

#### Scenario: Reached part-way from the start page

- **WHEN** the teacher chooses "Reached up to …" on `(02) In Depth (PRES)` and confirms `Chapter 4`
- **THEN** the entry is held and reads `up to: Chapter 4`, the next lesson of the course taught by the teacher holds its continuation reading `from: Chapter 4`, and the notice offers Undo

#### Scenario: Taking a mark back

- **WHEN** the teacher takes back the mark of an entry on a tile that says the lesson is checked off
- **THEN** the entry is no longer held and the tile no longer says the lesson is checked off

#### Scenario: A lesson the teacher does not teach

- **WHEN** the lesson of Monday 2026-12-14, period 5 is taught by `bhuber` alone and holds entries not held
- **THEN** `amaier`'s section does not list it

#### Scenario: Older lessons not checked off

- **WHEN** besides two lessons of the last 14 days, three lessons of November that `amaier` teaches hold entries not held
- **THEN** the section lists the two lessons, its heading tells 2, and one line says that 3 older lessons are not checked off

#### Scenario: Nothing to check off

- **WHEN** every page and text entry of the teacher's lessons of the last 14 days is held
- **THEN** the section says in one line that nothing is left to check off

#### Scenario: A cancelled lesson

- **WHEN** the lesson of Monday 2026-12-07, period 1 was cancelled and holds entries
- **THEN** the section does not list it

#### Scenario: Without periods

- **WHEN** a teacher opens the start page on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows no section "To check off"

### Requirement: The start page shows the teacher's next lessons

With periods configured, the module's start page SHALL show, for the current school year, a section "Your next lessons" after "Now and this week": the dated lessons the signed-in teacher teaches (`course-timetable`) that start from now to the end of the seventh day ahead and take place, earliest first and grouped by day, each with its date, period and clock times, its class and course, its name, and what is planned in it as the plan shows it (`lesson-plan`) — entries with their kind and a link to their page, forecast entries marked as forecast (`lesson-forecast`), a sitting of a test by the test's name. Each lesson SHALL link to its week in the course's plan.

The lessons of a day SHALL be shown as tiles of equal width that flow side by side and wrap onto further lines as the width allows, in order of time from left to right, as many in a line as fit at a readable width; at a phone's width one tile SHALL fill the line. A tile SHALL be as high as its content needs, the tiles of one line aligned at the top, and the page SHALL NOT scroll sideways. The day's heading and its events SHALL span the whole width above its tiles.

A lesson that is unprepared (`lesson-forecast`) SHALL carry the warning with what is missing, not by colour alone. A lesson that shows forecast entries SHALL offer the action that takes them over, which SHALL be saved as it is made and SHALL offer Undo. The section's heading SHALL tell the number of unprepared lessons when there are any.

Lessons that are cancelled SHALL NOT be listed. A teacher who has entered no lesson in any course SHALL be shown the section with one line that leads to entering lessons on a course's page; a teacher whose lessons of the next seven days are all cancelled SHALL be shown one line that says so. Without periods configured the section SHALL NOT be shown.

#### Scenario: Monday's lessons on Friday

- **WHEN** `amaier` teaches Monday, periods 1 and 5 in `WMC` of `4BHIF` and Tuesday, period 3 in `WMC` of `5CHIF`, and opens the start page on Friday 2026-12-18
- **THEN** the section lists Monday 2026-12-21 with the two lessons of `4BHIF` and Tuesday 2026-12-22 with the lesson of `5CHIF`, each with its entries and a link to its plan

#### Scenario: One lesson is not prepared

- **WHEN** the lesson of Monday, period 5 holds no entry and the course chose no forecast
- **THEN** the lesson carries the warning that nothing is planned, and the heading tells one unprepared lesson

#### Scenario: Only the forecast is not unprepared

- **WHEN** the lesson of Monday, period 5 holds no entry and shows `(02) Docker Compose (TECH)` as forecast
- **THEN** the lesson shows the forecast entry marked as forecast with "Take over", carries no warning, and is not counted in the heading

#### Scenario: Taking over from the start page

- **WHEN** the teacher chooses "Take over" there
- **THEN** the lesson holds the entry in the course's plan, the forecast mark is gone, and the notice offers Undo

#### Scenario: Tiles on a wide screen

- **WHEN** the teacher has five lessons on Monday and opens the start page at 1440 pixels
- **THEN** Monday's lessons stand as tiles of equal width side by side, wrapping onto a second line, in order of time

#### Scenario: Tiles on a phone

- **WHEN** the teacher opens the start page at 390 pixels
- **THEN** each tile fills the line, the tiles stand below each other, and the page does not scroll sideways

#### Scenario: In the holidays

- **WHEN** the teacher opens the start page on Monday 2026-12-28, in the Christmas break that ends on 2027-01-06
- **THEN** the section says that no lesson takes place in the next seven days

#### Scenario: A teacher without lessons

- **WHEN** a teacher who has entered no lesson opens the start page
- **THEN** the section says so in one line and leads to a course's page

#### Scenario: Without periods

- **WHEN** a teacher opens the start page on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows no such section

### Requirement: The next lessons name the coming events

With periods configured, the start page's section "Your next lessons" SHALL name the events (`calendar-events`) of its seven days that the teacher sees: those of the school, of the classes they are entered in, and of their courses. Each event SHALL appear under its day, with its kind's mark, its name and, for a class's or a course's event, the class or the course. A day that holds an event but none of the teacher's lessons SHALL be listed with its events alone. An event that spans several days SHALL be named once, under the first of its days within the seven, with its dates. Events SHALL NOT count as lessons for the line that says no lesson takes place.

#### Scenario: The written Matura next week

- **WHEN** `5AHIF` holds Matura written from 2027-05-03 to 2027-05-07, and its teacher opens the start page on Friday 2027-04-30
- **THEN** the section names Matura written of `5AHIF` from 2027-05-03 to 2027-05-07 under Monday 2027-05-03, above that day's lessons

#### Scenario: A grade deadline on a day without lessons

- **WHEN** the school holds a grade deadline on Friday 2027-06-25, on which the teacher has no lesson, and the teacher opens the start page on 2027-06-21
- **THEN** the section lists Friday 2027-06-25 with the grade deadline alone
