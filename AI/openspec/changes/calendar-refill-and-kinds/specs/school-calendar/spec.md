## MODIFIED Requirements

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

The calendar page SHALL have a switch for marking time off, off when a user first opens the calendar and remembered per user afterwards. A user who may not change the page's level, and every user in a closed school year, SHALL not be offered it.

While the switch is on, in the year view:

- a click on a day SHALL mark it off on the page's level when it is not off, and SHALL clear it when it is off on that level; on a day that is off only by a level above it SHALL change nothing, and the page SHALL say which level the day is off for;
- pressing on one day and releasing on another SHALL do to the whole range what a click would do to the day it began on;
- a click on a week's number SHALL act on that week's Monday to Friday, and a click on a month's name on that month: it SHALL mark the range, unless every Monday to Friday in it is already off on the page's level or above, in which case it SHALL clear the page's level in it.

Each of these SHALL be saved as it is made, without a separate save button, and SHALL offer Undo (`exam-ui-conventions`); Undo SHALL restore the level's time off as it was before, names and kinds included. After marking, the page SHALL offer a field for the name at the marked range, which is saved as it changes and SHALL NOT have to be filled in.

On the school's calendar, while the switch is on, the page SHALL offer the kind to mark with beside the switch, set to free whenever the page is opened. Every mark made SHALL be of the kind chosen there. On a class's or a course's calendar the page SHALL offer no kind, and every mark SHALL be of the kind free.

While the switch is off, a click on a day or on a week's number SHALL change nothing and SHALL open that week in the week view, where there is one.

Everything SHALL be reachable by keyboard: the arrow keys SHALL move between days, Space and Enter SHALL act as a click, and Shift with an arrow key SHALL extend a range that Space or Enter then acts on. The switch SHALL tell assistive technology whether it is on.

#### Scenario: One day

- **WHEN** an admin switches marking on in the school's calendar and clicks Monday 2026-12-07
- **THEN** that day is off for the school, the notice offers Undo, and the day is still off after a reload

#### Scenario: Marking with a kind

- **WHEN** an admin switches marking on in the school's calendar, chooses school holidays as the kind to mark with, clicks Friday 2027-05-07 and types `Schulautonomer Tag` into the field that appears
- **THEN** the school holds that day as school holidays named `Schulautonomer Tag`, the day is drawn as school holidays, and Undo in the notice clears it again

#### Scenario: The kind starts as free

- **WHEN** the admin reloads the school's calendar and clicks Monday 2027-05-10
- **THEN** that day is off for the school with the kind free

#### Scenario: No kind below the school

- **WHEN** a teacher of `4BHIF` marks a day in the class's calendar
- **THEN** the page offers no kind to mark with, the day is off for the class with the kind free, and the field for the name appears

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
- **THEN** the page shows the time off and offers no switch

#### Scenario: By keyboard

- **WHEN** a teacher with marking switched on focuses Monday 2027-03-01, presses Shift with the right arrow four times and then Space
- **THEN** 2027-03-01 to 2027-03-05 are off for the page's level
