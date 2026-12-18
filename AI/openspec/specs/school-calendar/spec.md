# school-calendar Specification

## Purpose

Lets the instance know when lessons do not take place — for the whole school, for a class or for a course — by filling in the holidays itself and letting teachers mark the rest in a calendar with few clicks, so that everything that works with a course's lessons can tell which of them are cancelled.

## Requirements

### Requirement: Time off is held for the school, a class or a course

A school year SHALL hold time off on three levels: of the school, of one of its classes, and of one of its courses. An entry of time off SHALL be either a range of whole days, from a first to a last date within the school year, or a range of periods on a single date, from a first to a last of the school's periods (`school-periods`). An entry SHALL be able to carry a name of 1 to 60 characters; a name that is empty or only whitespace SHALL count as none, and a longer one SHALL be refused. An entry SHALL have one of three kinds: a public holiday, school holidays, or free.

A level SHALL inherit the time off of the levels above it: a class is off when the school is, a course when its class or the school is. A lesson of a course (`course-timetable`) on a date SHALL be cancelled when an entry of the school, of the course's class or of the course covers that date and, for an entry of periods, that lesson's period. Time off of a level SHALL NOT be changeable on a level below, and a level below SHALL NOT be able to declare lessons on a day that is off above.

Without periods configured, time off SHALL be whole days only, and an entry of periods SHALL be refused.

Students SHALL NOT be shown the calendar. A student SHALL be shown time off only in the plan of a course of a class whose roster holds them (`lesson-plan`), and only as far as it cancels a lesson of that course: that the lesson is cancelled, and the name of the time off.

#### Scenario: A public holiday cancels a lesson

- **WHEN** 2026-10-26 is off for the school, and `amaier` has entered Monday, period 2 in `WMC` of `4BHIF`
- **THEN** that lesson is cancelled on Monday 2026-10-26 and takes place on Monday 2026-11-09

#### Scenario: A class is away

- **WHEN** 2027-03-01 to 2027-03-05 is off for `4BHIF` with the name `Ski course`
- **THEN** every lesson of every course of `4BHIF` in that week is cancelled, and the lessons of `4AHIF` take place

#### Scenario: A conference

- **WHEN** periods 5 to 8 of 2027-01-12 are off for the school with the name `Conference`
- **THEN** a lesson in period 6 of that day is cancelled, and a lesson in period 2 of that day takes place

#### Scenario: One lesson of one course

- **WHEN** period 2 of Monday 2027-01-11 is off for the course `WMC` of `4BHIF`
- **THEN** the lesson of `WMC` in that period is cancelled, and a lesson of `DBI` of the same class in that period takes place

#### Scenario: A student reads the plan

- **WHEN** 2027-03-01 to 2027-03-05 is off for `4BHIF` with the name `Ski course`, and a student of `4BHIF` opens the plan of `WMC`
- **THEN** the lessons of that week read as cancelled with `Ski course`, and the student's request for the calendar of `4BHIF` is refused

#### Scenario: Outside the school year

- **WHEN** time off from 2027-07-05 to 2027-07-16 is sent for a school year that ends on 2027-07-09
- **THEN** it is refused and nothing is stored

#### Scenario: Periods without configured periods

- **WHEN** time off for periods 5 to 8 of a day is sent on an instance without `SCHOOL_PERIODS`
- **THEN** it is refused

### Requirement: Marking and clearing change only the level they are made on

Time off SHALL be changed by marking a range off or clearing it, on one level: a range of dates, or a range of periods on one date. Marking SHALL make that range one entry on that level, with the name given and the kind given, replacing whatever that level held in the range. Without a kind, the entry SHALL be of the kind free. On the school's level every one of the three kinds SHALL be accepted. On a class or a course only free SHALL be accepted; another kind SHALL be refused, and nothing SHALL be stored. Clearing SHALL remove that level's time off in the range and nothing else: an entry that reaches beyond the range SHALL keep its parts outside it, with its kind and its name. Neither SHALL change an entry of another level, and marking a range that is already off on a level above SHALL be accepted. Marking a range that is already marked with the same kind and name, and clearing one that holds nothing, SHALL change nothing and SHALL NOT be an error.

The kind of an entry SHALL be changeable afterwards, as its name is, under the same rule: any of the three on the school's level, only free below.

Whole-day entries of one level that follow each other without a Monday to Friday between them and agree in kind and name SHALL be one entry.

#### Scenario: Marking a week

- **WHEN** a teacher of `4BHIF` marks 2027-03-01 to 2027-03-05 off for the class with the name `Ski course`
- **THEN** the class holds one entry `Ski course` over those five days

#### Scenario: Clearing a day out of a week

- **WHEN** the teacher then clears Wednesday 2027-03-03 for the class
- **THEN** the class holds `Ski course` from 2027-03-01 to 2027-03-02 and `Ski course` from 2027-03-04 to 2027-03-05, and Wednesday's lessons take place

#### Scenario: Clearing one period of a day off

- **WHEN** Friday 2027-05-07 is off for the school, and an admin clears period 1 of that day for the school
- **THEN** the school holds time off on that day from period 2 on, and a lesson in period 1 takes place

#### Scenario: Two days in a row become one entry

- **WHEN** an admin marks Friday 2027-05-07 off for the school without a name, and then Monday 2027-05-10
- **THEN** the school holds one entry from 2027-05-07 to 2027-05-10

#### Scenario: A class cannot undo the school's day off

- **WHEN** 2026-12-07 is off for the school, and a teacher clears that day for `4BHIF`
- **THEN** nothing changes, and the day is still off for the class

#### Scenario: Marking across a public holiday

- **WHEN** a teacher marks 2026-10-19 to 2026-10-30 off for `4BHIF`, which includes the public holiday 2026-10-26
- **THEN** the class holds one entry over the whole range, and the school's entry is unchanged

#### Scenario: A school-autonomous day as school holidays

- **WHEN** an admin marks Friday 2027-05-07 off for the school with the kind school holidays and the name `Schulautonomer Tag`
- **THEN** the school holds that day as school holidays named `Schulautonomer Tag`, and every lesson of that day is cancelled

#### Scenario: Changing the kind afterwards

- **WHEN** an admin has marked Friday 2027-05-07 off for the school without a kind, and then sets the entry's kind to school holidays
- **THEN** the entry is of the kind school holidays, with its dates and its name unchanged

#### Scenario: Kind below the school

- **WHEN** a teacher of `4BHIF` marks 2027-03-01 off for the class with the kind school holidays
- **THEN** it is refused, and the class's time off is unchanged

### Requirement: Public holidays and school holidays are filled in by rule

The instance SHALL compute, for a school year, Austria's public holidays that fall within it: 1 January, 6 January, Easter Monday, 1 May, Ascension Day, Whit Monday, Corpus Christi, 15 August, 26 October, 1 November, 8 December, 25 December and 26 December. It SHALL compute the school holidays and school-free days of Austrian school law that fall within it: the autumn break from 27 to 31 October, All Souls' Day on 2 November, the Christmas break from 24 December to 6 January, the Easter break from the Saturday before Palm Sunday to Easter Monday, the Whitsun break from the Saturday before Whit Sunday to Whit Monday, and, for the school year's federal state, the semester break of one week, Monday to Saturday, in the week the law gives the state or a week an ordinance moved it to for that school year, and the day of the state's patron saint.

A school year SHALL carry its federal state, one of Austria's nine or none. A new school year SHALL take the federal state of the school year before it and SHALL be filled with the computed entries when it is created. An admin SHALL be able to set the federal state of a school year and to fill in its holidays at any time. Filling in SHALL enter, as time off of the school, every day of a computed entry on which the school holds no time off, wholly or in part, with the computed entry's kind. This SHALL hold whether the computed entry is missing altogether or was cleared in part. A day entered this way SHALL take the name that the school's remaining entries of the same computed entry carry, so that it joins them as one entry. Filling in SHALL leave every entry the school already holds as it is. Filling in a year that is complete SHALL change nothing. Without a federal state, the semester break and the patron saint's day SHALL be left out.

A filled-in entry SHALL be named by what it is, in the reader's language (`ui-language`), as long as nobody has given it a name. Once filled in, it SHALL be an entry like any other: an admin SHALL be able to clear it, wholly or in part, and to name it.

#### Scenario: Upper Austria 2026/27

- **WHEN** an admin fills in the holidays of the school year `2026/27` (2026-09-14 to 2027-07-09) with the federal state Upper Austria
- **THEN** the school is off, among others, on 2026-10-26, from 2026-10-27 to 2026-10-31, on 2026-11-02, on 2026-12-08, from 2026-12-24 to 2027-01-06, from 2027-02-15 to 2027-02-20, from 2027-03-20 to 2027-03-29, on 2027-05-04, on 2027-05-06, from 2027-05-15 to 2027-05-17 and on 2027-05-27, and 2027-08-15 is not entered

#### Scenario: The semester break depends on the state

- **WHEN** the holidays of the same school year are filled in with the federal state Vienna
- **THEN** the semester break runs from 2027-02-01, and the patron saint's day is 2026-11-15

#### Scenario: A semester break moved by ordinance

- **WHEN** the holidays of the same school year are filled in with the federal state Tyrol, whose semester break of 2027 an ordinance moved to the third week of February
- **THEN** the semester break runs from 2027-02-15 to 2027-02-20, and the patron saint's day is 2027-03-19

#### Scenario: No federal state

- **WHEN** the holidays of a school year without a federal state are filled in
- **THEN** the public holidays and the autumn, Christmas, Easter and Whitsun breaks are entered, and no semester break

#### Scenario: A new year

- **WHEN** a teacher creates the school year `2027/28` while `2026/27` has the federal state Upper Austria
- **THEN** `2027/28` has the federal state Upper Austria, and its holidays are entered

#### Scenario: Filling in again

- **WHEN** an admin has cleared the autumn break of `2026/27`, named the Christmas break `Christmas`, and fills in the holidays again
- **THEN** the autumn break is entered again, the Christmas break is still named `Christmas`, and no entry exists twice

#### Scenario: Filling in a block cleared in part

- **WHEN** an admin has named the Christmas break of `2026/27` `Christmas`, cleared the week of 2026-12-28 for the school, and fills in the holidays again
- **THEN** the school holds one entry `Christmas` of the kind school holidays from 2026-12-24 to 2027-01-06

#### Scenario: Filling in keeps what the admin entered

- **WHEN** an admin has cleared 2026-10-30 out of the autumn break, marked periods 1 to 4 of that day off for the school with the name `Sports day`, and fills in the holidays again
- **THEN** 2026-10-30 holds only `Sports day` in periods 1 to 4, and the rest of the autumn break is unchanged

#### Scenario: Filling in a complete year

- **WHEN** an admin fills in the holidays of a year whose computed days are all off for the school
- **THEN** the school's time off is unchanged

#### Scenario: Names in the reader's language

- **WHEN** a teacher with the German interface and one with the English interface look at 2026-12-24 in the calendar
- **THEN** the one reads `Weihnachtsferien` and the other `Christmas break`

### Requirement: Who may change the time off of which level

The time off of the school SHALL be changed, and its holidays filled in, by an admin only; every teacher SHALL be able to read it. The time off of a class and of a course SHALL be read and changed by every teacher who may see that class (`class-teachers`), and by an admin; for anyone else the class or course SHALL be answered as not found. A student SHALL be refused.

In a closed school year time off SHALL be shown and SHALL NOT be changeable (`school-year-change`). Deleting a class or a course SHALL remove its time off. Creating the class or the course of the next school year from an old one SHALL NOT copy time off.

#### Scenario: A teacher marks a day for the school

- **WHEN** a teacher who is not an admin sends time off for the school
- **THEN** it is refused, and the calendar is unchanged

#### Scenario: A colleague of the class

- **WHEN** `mhuber`, entered as a teacher of `4BHIF`, marks a week off for `4BHIF`, and `amaier`, also entered there, clears one of its days
- **THEN** both changes are accepted

#### Scenario: A class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin asks for the calendar of `4BHIF`
- **THEN** the class is answered as not found

#### Scenario: A closed year

- **WHEN** an admin opens the calendar of a closed school year
- **THEN** it shows the time off, and nothing can be marked

### Requirement: The calendar shows the school year at a glance

The module SHALL have a calendar page for a school year, for a class and for a course, reachable from the start page's administration of the year, from the class's page and from the course's page. The page SHALL name the level it shows and SHALL link to the levels above it.

Its year view SHALL show every month of the school year, from the month it starts in to the month it ends in, each with its days from Monday to Sunday and the numbers of its weeks; on a wide screen the whole school year SHALL be visible without scrolling at 1440 × 900. A day SHALL show whether it is off: by an entry of the page's level, by an entry inherited from a level above, which SHALL look quieter and SHALL NOT be changeable there, or in some periods only. The three kinds SHALL be told apart, and none of this SHALL rely on colour alone; a legend SHALL name the marks. A day's tooltip and accessible name SHALL give the name of its time off, the level it comes from, and its periods when it does not cover the whole day. The calendar of a class SHALL also show the time off of the class's courses, without letting it be changed there. Days outside the school year SHALL be shown as such and SHALL NOT be markable.

The year view SHALL mark the semester boundaries on every level: the first day of the school year, the first day of the summer semester and the last day of the school year. Each SHALL carry a mark that does not rely on colour alone and does not hide whether the day is off, and its tooltip and accessible name SHALL say which boundary it is. The legend SHALL name the mark. The week view SHALL name the boundary in the head of the day that is one.

Below the calendar the page SHALL list the entries of its level in order of date, each with its dates, its periods if any, its name as a field that saves as it changes (`exam-ui-conventions`), and an action that removes it. On the school's calendar, for an admin in an open school year, each entry SHALL also have its kind as a field that saves as it changes; elsewhere the list SHALL show the kind as text.

A school year that holds no filled-in entry SHALL say so on the school's calendar and SHALL offer an admin the choice of the federal state and filling in the holidays.

#### Scenario: The school's calendar

- **WHEN** an admin opens the calendar of `2026/27`, whose holidays are filled in
- **THEN** the page shows September 2026 to July 2027, 24 December to 6 January are marked as school holidays, 26 October as a public holiday, and the list below names each entry

#### Scenario: A class's calendar

- **WHEN** a teacher opens the calendar of `4BHIF`, which is away from 2027-03-01 to 2027-03-05
- **THEN** that week is marked as the class's, the Christmas break is marked quietly as the school's, and the list below holds the class's entry only

#### Scenario: A day off in part

- **WHEN** periods 5 to 8 of 2027-01-12 are off for the school with the name `Conference`
- **THEN** that day is marked as off in part, and its tooltip reads `Conference`, the school and periods 5 to 8

#### Scenario: Naming an entry in the list

- **WHEN** a teacher types `Ski course` into the name field of the class's entry and leaves it
- **THEN** the name is stored, the save status confirms it, and the days' tooltips read `Ski course`

#### Scenario: Changing the kind in the list

- **WHEN** an admin sets the kind of the school's entry on 2027-05-07 to school holidays in the list
- **THEN** the kind is stored, the save status confirms it, and the day is drawn as school holidays

#### Scenario: Removing an entry

- **WHEN** the teacher removes that entry in the list and chooses Undo in the notice
- **THEN** the week is off again with the name `Ski course`

#### Scenario: A year without holidays

- **WHEN** an admin opens the calendar of a school year created before the calendar existed
- **THEN** the page says that no holidays are entered and offers the federal state and "Fill in holidays", and a teacher who is not an admin reads that an admin can fill them in

#### Scenario: Semester boundaries

- **WHEN** a teacher opens the calendar of `4BHIF` in `2026/27` (2026-09-14 to 2027-07-09), whose summer semester starts on 2027-02-22
- **THEN** 2026-09-14, 2027-02-22 and 2027-07-09 carry the semester mark, and the tooltip of 2027-02-22 names the start of the summer semester

#### Scenario: A boundary on a day off

- **WHEN** the first day of the summer semester is off for the school
- **THEN** the day carries the semester mark and is drawn as off, and its tooltip names both

#### Scenario: Semester boundary in the week view

- **WHEN** a teacher opens the week of 2027-02-22 in the calendar of `4BHIF`
- **THEN** the head of Monday names the start of the summer semester

### Requirement: Time off is marked with single clicks

The calendar page SHALL have a switch for marking, off when a user first opens the calendar and remembered per user afterwards. A user who may not change the page's level, and every user in a closed school year, SHALL not be offered it.

While the switch is on, the page SHALL offer beside it the choice of what to mark, set to free whenever the page is opened. On the school's calendar, the choice SHALL be one of the three kinds of time off or one of the four kinds of event (`calendar-events`). On a class's or a course's calendar, it SHALL be free or one of the four kinds of event. With a kind of time off chosen, every mark made SHALL be time off of that kind. With a kind of event chosen, every mark made SHALL be an event of that kind, and time off SHALL stay unchanged.

While the switch is on, in the year view:

- a click on a day SHALL mark it on the page's level when it is not marked with the choice there, and SHALL clear it when it is. For time off, "marked" means off on that level. For an event, it means holding an event of the chosen kind on that level. On a day that is marked so only by a level above, a click SHALL change nothing, and the page SHALL say which level the day is marked for;
- pressing on one day and releasing on another SHALL do to the whole range what a click would do to the day it began on;
- a click on a week's number SHALL act on that week's Monday to Friday, and a click on a month's name on that month. It SHALL mark the range, unless every Monday to Friday in it is already marked with the choice on the page's level or above; in that case it SHALL clear the page's level in it;
- with the grade deadline chosen, a range of more than one day SHALL change nothing, and the page SHALL say that a grade deadline is a single day.

Each of these SHALL be saved as it is made, without a separate save button, and SHALL offer Undo (`exam-ui-conventions`). Undo SHALL restore the level's time off or events as they were before, names and kinds included. After marking, the page SHALL offer a field for the name at the marked range. The field SHALL be saved as it changes and SHALL NOT have to be filled in.

While the switch is off, a click on a day or on a week's number SHALL change nothing and SHALL open that week in the week view, where there is one.

Everything SHALL be reachable by keyboard: the arrow keys SHALL move between days, Space and Enter SHALL act as a click, and Shift with an arrow key SHALL extend a range that Space or Enter then acts on. The switch and the choice SHALL tell assistive technology their state.

#### Scenario: One day

- **WHEN** an admin switches marking on in the school's calendar and clicks Monday 2026-12-07
- **THEN** that day is off for the school, the notice offers Undo, and the day is still off after a reload

#### Scenario: Marking with a kind

- **WHEN** an admin switches marking on in the school's calendar, chooses school holidays as what to mark, clicks Friday 2027-05-07 and types `Schulautonomer Tag` into the field that appears
- **THEN** the school holds that day as school holidays named `Schulautonomer Tag`, the day is drawn as school holidays, and Undo in the notice clears it again

#### Scenario: The kind starts as free

- **WHEN** the admin reloads the school's calendar and clicks Monday 2027-05-10
- **THEN** that day is off for the school with the kind free

#### Scenario: No kind below the school

- **WHEN** a teacher of `4BHIF` switches marking on in the class's calendar
- **THEN** the choice offers free and the four kinds of event and no other kind of time off, and a click with free makes the day off for the class with the kind free

#### Scenario: Marking an event

- **WHEN** a teacher of `5AHIF` chooses Matura written in the class's calendar and clicks the number of the week of 2027-05-03
- **THEN** the class holds Matura written from 2027-05-03 to 2027-05-07, the days are not off, and Undo in the notice removes the event

#### Scenario: A grade deadline by dragging

- **WHEN** an admin chooses grade deadline and presses on 2027-06-24 and releases on 2027-06-25
- **THEN** nothing is marked, and the page says that a grade deadline is a single day

#### Scenario: A week in one click

- **WHEN** a teacher of `4BHIF` switches marking on in the class's calendar, clicks the number of the week of 2027-03-01 and types `Ski course` into the field that appears
- **THEN** the class is off from 2027-03-01 to 2027-03-05 with the name `Ski course`

#### Scenario: The same week again

- **WHEN** the teacher clicks that week's number once more
- **THEN** the class's time off in that week is cleared

#### Scenario: A week that is partly a holiday

- **WHEN** an admin clicks the number of the week of 2026-10-26, in which Monday to Friday are already off for the school as a public holiday and the autumn break
- **THEN** the school's time off in that week is cleared, and Undo brings the public holiday and the autumn break back with their kinds

#### Scenario: Dragging

- **WHEN** a teacher presses on Wednesday 2027-04-14 and releases on Friday 2027-04-16, none of which is off
- **THEN** the three days are off for the page's level as one entry

#### Scenario: An inherited day

- **WHEN** a teacher clicks 2026-12-28 in the calendar of `4BHIF`, a day of the school's Christmas break
- **THEN** nothing changes, and the page says the day is off for the school

#### Scenario: The switch is off

- **WHEN** a teacher opens the class's calendar for the first time and clicks Monday 2027-03-01
- **THEN** nothing is marked, and the page shows the week of 2027-03-01

#### Scenario: A teacher on the school's calendar

- **WHEN** a teacher who is not an admin opens the school's calendar
- **THEN** the page shows the time off and the events and offers no switch

#### Scenario: By keyboard

- **WHEN** a teacher with marking switched on focuses Monday 2027-03-01, presses Shift with the right arrow four times and then Space
- **THEN** 2027-03-01 to 2027-03-05 are off for the page's level

### Requirement: The week view cancels single lessons

With periods configured, the calendar page SHALL have a week view: a grid with the weekdays Monday to Friday of one week as columns, each with its date, and the configured periods as rows, each with its number and clock times, and controls for the week before, the week after and the return to the year view. The grid SHALL show the lessons entered (`course-timetable`): in a class's calendar those of every course of the class, each with its name and its teachers; in a course's calendar those of the course; in the school's calendar none. A cell that is off SHALL show it as a day does in the year view, with the name of its time off, and a lesson in it SHALL be shown as cancelled.

While the switch for marking is on:

- a click on a cell SHALL mark that period of that day off on the page's level, or clear it there, as a click on a day does;
- a click on a weekday's head SHALL act on the whole day;
- pressing on one cell and releasing on another cell of the same day SHALL act on the periods between them.

In the school's and a class's calendar every cell SHALL be markable, whether or not a lesson is entered in it. In a course's calendar only the cells that hold a lesson of the course SHALL be markable. Each change SHALL be saved, offer Undo and offer the name's field as in the year view. Each cell SHALL be reachable and switchable by keyboard and SHALL carry an accessible name with its weekday, date and period.

Without periods configured the page SHALL have no week view.

#### Scenario: A class's week

- **WHEN** `amaier` has entered Monday, periods 2 and 3 in `WMC` of `4BHIF`, `mhuber` Monday, period 4 in `DBI`, and a teacher opens the week of 2027-01-11 in the calendar of `4BHIF`
- **THEN** Monday's column shows `WMC` with `amaier` in periods 2 and 3 and `DBI` with `mhuber` in period 4

#### Scenario: Cancelling one lesson

- **WHEN** `amaier` switches marking on in the calendar of the course `WMC` and clicks Monday, period 2 of that week
- **THEN** period 2 of 2027-01-11 is off for the course, the cell shows the lesson as cancelled, and the lesson in period 3 is unchanged

#### Scenario: From period 5 on

- **WHEN** an admin, in the school's calendar, presses on period 5 of Tuesday 2027-01-12 and releases on the last period of that day
- **THEN** the school is off on that day from period 5 to the last period, as one entry

#### Scenario: A whole day from the week view

- **WHEN** a teacher clicks the head of Friday in the week of 2027-04-12 in the calendar of `4BHIF`
- **THEN** Friday 2027-04-16 is off for the class as a whole day

#### Scenario: An empty cell of a course

- **WHEN** a teacher clicks Wednesday, period 1 in the calendar of `WMC`, in which the course has no lesson
- **THEN** nothing is marked

#### Scenario: A course's cancelled lesson in the class's week

- **WHEN** period 2 of 2027-01-11 is off for `WMC`, and a teacher opens that week in the calendar of `4BHIF`
- **THEN** the cell shows `WMC` as cancelled, and a click on it marks the class's time off, not the course's

#### Scenario: Without periods

- **WHEN** a teacher opens a calendar on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows the year view only, and whole days can be marked
