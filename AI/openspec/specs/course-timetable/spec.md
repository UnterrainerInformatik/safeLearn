# course-timetable Specification

## Purpose
Lets each teacher record the lessons they teach in a course as weekdays and periods, so that the forms that schedule a sitting can mark those lessons, offer them with one click and propose the next one, without the teacher looking the timetable up elsewhere.

## Requirements

### Requirement: A teacher enters the lessons they teach in a course

With periods configured (`school-periods`), a course SHALL hold lessons. A lesson SHALL be a teacher, a weekday from Monday to Friday and one of the school's periods, and SHALL repeat every week of the course's school year. A teacher SHALL enter and remove only their own lessons, in every course they may see (`class-teachers`); a teacher SHALL be able to enter any number of lessons in a course, and several teachers SHALL be able to enter the same weekday and period in the same course. A course SHALL start without lessons.

A lesson SHALL be able to carry a display name: a free text of 1 to 40 characters, set and changed by the teacher who entered the lesson. A lesson without one SHALL be called by its course's subject. Wherever a lesson is named — on the course's page, in the sitting forms and over MCP — it SHALL be named by its display name. The display name SHALL change nothing but the lesson's name: the lesson stays a lesson of its course. A display name that is empty or only whitespace SHALL count as none, and one longer than 40 characters SHALL be refused.

A lesson whose period the deployment no longer configures SHALL be left out wherever lessons are shown, offered or returned. Without periods configured, no lessons SHALL be shown, offered or accepted.

Students SHALL NOT be shown lessons.

#### Scenario: Two lessons on Monday

- **WHEN** the teacher `amaier` enters Monday, period 2 and Monday, period 3 in the course `WMC` of `4BHIF`
- **THEN** the course holds both lessons for `amaier`, every Monday

#### Scenario: A split group

- **WHEN** `amaier` has entered Monday, period 2 in `WMC` of `4BHIF`, and `mhuber` enters Tuesday, period 5 in the same course
- **THEN** the course holds one lesson of each teacher, and neither changed the other's

#### Scenario: The same lesson by two teachers

- **WHEN** `amaier` and `mhuber` both enter Monday, period 2 in the same course
- **THEN** the course holds that lesson once for each of them

#### Scenario: A lesson the timetable calls differently

- **WHEN** `amaier` enters Tuesday, period 1 in `WMC` of `4BHIF` with the display name `POSE`
- **THEN** the lesson belongs to `WMC`, and the course's page, the sitting forms of `WMC` tests and MCP name it `POSE`

#### Scenario: Removing the display name

- **WHEN** `amaier` empties the display name of that lesson
- **THEN** the lesson is named `WMC` again

#### Scenario: Two teachers, two names

- **WHEN** `amaier` has entered Tuesday, period 1 as `POSE` and `mhuber` enters the same weekday and period without a display name
- **THEN** `amaier`'s lesson is named `POSE` and `mhuber`'s `WMC`

#### Scenario: A weekday outside the week

- **WHEN** a lesson on a Saturday, or in a period the deployment does not configure, is sent for a course
- **THEN** it is refused and the teacher's lessons stay as they were

#### Scenario: A course of a class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin sends lessons for its course `WMC`
- **THEN** the course is answered as not found

#### Scenario: A period that was removed

- **WHEN** a lesson was entered in period 16 and the deployment later configures periods 0 to 11 only
- **THEN** that lesson is not shown on the course's page, not offered by a sitting form and not returned over MCP

### Requirement: The course's page shows its timetable as a grid

With periods configured, the page of a course SHALL show a timetable: a grid with the weekdays Monday to Friday as columns and the configured periods as rows, each row naming its period with the period's clock times. Each cell SHALL let the signed-in teacher tick or untick their own lesson, and a change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome. A cell with a lesson of the signed-in teacher SHALL offer a field for its display name, which shows the course's subject as long as it is empty and is saved like the tick. A cell in which a colleague has entered a lesson SHALL show that colleague, with the lesson's display name when it has one, by name where the directory knows it and by username otherwise; a colleague's lesson SHALL NOT be changeable there. Each tick SHALL be reachable and switchable by keyboard and SHALL carry an accessible name with its weekday and period.

Without periods configured, the page SHALL show no timetable.

#### Scenario: Ticking a lesson

- **WHEN** `amaier` ticks Monday, period 2 on the page of `WMC` of `4BHIF`
- **THEN** the lesson is stored, the save status confirms it, and the tick is still set after a reload

#### Scenario: Unticking a lesson

- **WHEN** `amaier` unticks that cell
- **THEN** the lesson is gone, and the lessons of other teachers in the course are unchanged

#### Scenario: Naming a lesson

- **WHEN** `amaier` has ticked Tuesday, period 1 and types `POSE` into that cell's field
- **THEN** the display name is stored, the save status confirms it, and the cell still reads `POSE` after a reload

#### Scenario: A colleague's lesson

- **WHEN** `mhuber` has entered Tuesday, period 5, and `amaier` opens the page
- **THEN** the cell of Tuesday, period 5 names `mhuber`, and `amaier` can tick their own lesson in that cell but cannot remove `mhuber`'s

#### Scenario: Without periods

- **WHEN** a teacher opens a course's page on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows no timetable

### Requirement: Lessons follow the course, its year and its class's teachers

Lessons SHALL belong to the year's record of their course: in a closed school year they SHALL be shown and SHALL NOT be changeable (`school-year-change`). Deleting a course SHALL remove its lessons. Copying a course into the class of the next school year SHALL NOT copy lessons. Removing a teacher from a class's teachers (`class-teachers`) SHALL remove that teacher's lessons in the courses of that class, except in a closed school year, whose lessons SHALL stay; undoing the removal SHALL bring the lessons back. An admin's lessons in a class the admin is not entered in SHALL stay.

#### Scenario: A closed year

- **WHEN** a teacher opens the page of a course of a closed school year
- **THEN** the timetable shows the lessons, and no cell can be changed

#### Scenario: The next year's course

- **WHEN** an admin creates `5BHIF 2027/28` with the course `WMC` of `4BHIF 2026/27` ticked for copying
- **THEN** the new course has no lessons, and the old course keeps its own

#### Scenario: A teacher leaves the class

- **WHEN** an admin removes `mhuber` from the teachers of `4BHIF`
- **THEN** `mhuber`'s lessons in the courses of `4BHIF` are gone, and those of the other teachers stay

### Requirement: The date picker of a sitting form marks the days with lessons

With periods configured, every form that plans, changes or reschedules a sitting of a test — online and offline, make-ups included, with the lesson fields and with the clock-time fields alike — SHALL mark, in the month grid of its date picker, each day of the course's school year whose weekday holds a lesson of the test's course. A day with a lesson of the signed-in teacher SHALL be marked strongly; a day on which only colleagues have entered lessons of the course SHALL be marked quietly. The mark SHALL NOT rely on colour alone, and a marked day SHALL say in its accessible name and its tooltip that the course has a lesson then, with the periods and, for a lesson with a display name, that name. Every day SHALL stay choosable, and typing a date SHALL work as before. The marks SHALL NOT know holidays or days off. A course without lessons SHALL mark no day.

#### Scenario: Mondays and Thursdays

- **WHEN** `amaier` has entered Monday, periods 2 and 3 and Thursday, period 5 in `WMC` of `4BHIF`, and opens the date picker in the form of a `WMC` test showing December 2026
- **THEN** every Monday and Thursday of the month carries the strong mark, the tooltip of Monday 21 names `WMC` with lessons 2 and 3, and no other day is marked

#### Scenario: A colleague's day

- **WHEN** `mhuber` has entered Tuesday, period 5 in the same course, and `amaier` opens the date picker
- **THEN** every Tuesday carries the quiet mark, and Mondays and Thursdays the strong one

#### Scenario: An unmarked day

- **WHEN** the teacher picks Wednesday 2026-12-23, which is not marked
- **THEN** the form takes the date as before

#### Scenario: Outside the school year

- **WHEN** the school year `2026/27` ends on 2027-07-09 and the teacher pages to August 2027
- **THEN** no day of that month is marked

#### Scenario: A course without lessons

- **WHEN** no teacher has entered a lesson in the test's course
- **THEN** the date picker marks no day

### Requirement: The period is picked from the day's timetable

With periods configured, each period field of those forms — the period of an online sitting, the start lesson and the end lesson of an offline sitting — SHALL show the chosen period with its number and its clock times and SHALL open a list of the day: one row per configured period, in order, each with its number and its start and end. For the weekday of the form's date a row SHALL also show what the class has in that period, as far as teachers have entered it:

- a lesson of the test's course by its display name, or by the course's subject when it has none, marked strongly when the signed-in teacher entered it, and quietly with the colleagues' names when only colleagues did;
- a lesson of another course of the same class by its display name, or by that course's subject when it has none, and its teachers' names, as plain text without a mark.

A row SHALL show everything entered for it; a period with nothing entered SHALL show its number and times only. Changing the date SHALL update the rows. Every row SHALL be choosable, whatever it shows; the end lesson's list SHALL offer the periods from the start lesson on, as before. The list SHALL open and be operated by keyboard — arrow keys move, Enter chooses, Escape closes and returns the focus — and SHALL tell assistive technology which row is chosen. The marks SHALL NOT rely on colour alone. With no lesson entered in any course of the class, the list SHALL show the periods with their times only.

Beside the period field of an online sitting and the start lesson of an offline sitting, the form SHALL show the lesson's name when the chosen date and period are a lesson of the course, marked as in the list, and SHALL say that the period is not a lesson of the course when the course has lessons and this is none. A period that is no lesson SHALL NOT be refused.

#### Scenario: Monday's list

- **WHEN** `amaier` has entered Monday, periods 2 and 3 in `WMC` of `4BHIF`, the form's date is Monday 2026-12-21, and the teacher opens the period field
- **THEN** the list shows every configured period with its times, row 2 reads `2 · 08:55–09:45 · WMC` and row 3 `3 · 10:00–10:50 · WMC`, both with the strong mark, and the other rows show number and times only

#### Scenario: A lesson with a display name

- **WHEN** `amaier` has entered Tuesday, period 1 (08:00–08:50) in `WMC` as `POSE`, and opens the list in the form of a `WMC` test on Tuesday 2026-12-22
- **THEN** row 1 reads `1 · 08:00–08:50 · POSE` with the strong mark, and after choosing it the form shows `POSE` beside the field

#### Scenario: Another course of the class

- **WHEN** `mhuber` has entered Monday, period 4 in the course `DBI` of `4BHIF`
- **THEN** row 4 of that list names `DBI` and `mhuber`, without a mark, and can be chosen like any other

#### Scenario: A colleague's lesson of the same course

- **WHEN** `mhuber` has entered Tuesday, period 5 in `WMC` of `4BHIF`, and `amaier` opens the list on Tuesday 2026-12-22
- **THEN** row 5 names `WMC` and `mhuber` with the quiet mark

#### Scenario: Choosing a row

- **WHEN** the form shows 2026-12-21, period 4, 5 minutes and a 10-minute start window, and the teacher chooses row 2
- **THEN** the field shows period 2 with 08:55–09:45, the start window runs from 09:00 to 09:10, and beside the field the form shows `WMC`

#### Scenario: A day without a lesson of the course

- **WHEN** the teacher changes the date to Wednesday 2026-12-23, on which the course has no lesson
- **THEN** no row is marked, and beside the chosen period the form says it is not a lesson of the course

#### Scenario: Scheduling outside the lessons

- **WHEN** the teacher schedules the sitting on that Wednesday in period 4
- **THEN** the sitting is scheduled as before

#### Scenario: By keyboard

- **WHEN** the teacher focuses the period field, opens it with Enter, presses the down arrow twice and Enter
- **THEN** the period two rows below the chosen one is chosen, the list is closed and the focus is on the field

#### Scenario: Nothing entered for the class

- **WHEN** no course of the class has lessons
- **THEN** the list shows the periods with their numbers and times only, and the form says nothing about lessons

### Requirement: The clock-time fields offer the day's periods

With periods configured, the clock-time fields of those forms SHALL offer the same list of the day beside the start time: every configured period with its number, its times and what the class has in it on the weekday of the form's date. Choosing a row SHALL write that period's start into the start time, exactly as if the teacher had typed it; every other field SHALL follow as it does on typing. The start time SHALL stay freely typable. Without periods configured the fields SHALL offer no list.

#### Scenario: Picking a lesson's start

- **WHEN** the clock-time fields of an online sitting show 2026-12-21, 11:07 and 10 minutes, the teacher opens the list beside the start time and chooses row 2 (08:55–09:45), a `WMC` lesson
- **THEN** the start time reads 08:55 and the start window runs from 08:55 to 09:05

#### Scenario: An offline sitting

- **WHEN** the clock-time fields of an offline sitting show a start of 11:00 and an end of 13:35, and the teacher chooses row 3 (10:00–10:50)
- **THEN** the start reads 10:00, the end stays 13:35 and the duration shows 215, as after typing 10:00

#### Scenario: Typing stays possible

- **WHEN** the teacher types 07:58 into the start time
- **THEN** the form takes it as before

#### Scenario: Without periods

- **WHEN** a teacher opens a sitting form on an instance without `SCHOOL_PERIODS`
- **THEN** the start time has no list beside it
