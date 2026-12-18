# calendar-events Specification

## Purpose

Lets the instance hold the dates of a school year that are not time off but matter for planning (the written and the oral Matura, the grade deadline of a semester, and other events), and shows them wherever a teacher chooses a date or plans a week, so that a test is not planned after the grade deadline by mistake.

## Requirements

### Requirement: Events are held for the school, a class or a course

A school year SHALL hold events on three levels, as it holds time off (`school-calendar`): of the school, of one of its classes, and of one of its courses. An event SHALL be a range of whole days, from a first to a last date within the school year; it SHALL carry no periods and no clock times, and an event with periods or a time SHALL be refused. An event SHALL have one of four kinds: Matura written, Matura oral, grade deadline, and other. An event of the kind grade deadline SHALL be a single date; a range of more than one date SHALL be refused for it. An event SHALL be able to carry a name of 1 to 60 characters; a name that is empty or only whitespace SHALL count as none, and a longer one SHALL be refused. An event without a name SHALL be shown by the name of its kind in the reader's language (`ui-language`).

An event SHALL NOT cancel a lesson, and time off SHALL NOT hide an event: an event SHALL be able to lie on a day off and on a school day alike.

A level SHALL see the events of the levels above it: a class those of the school, a course those of its class and of the school. Events of a level SHALL NOT be changeable on a level below.

Deleting a class or a course SHALL remove its events. Creating the class or the course of the next school year from an old one SHALL NOT copy events.

#### Scenario: The written Matura for the final classes

- **WHEN** a teacher of `5AHIF` enters 2027-05-03 to 2027-05-07 as Matura written for the class
- **THEN** the class holds that event, the courses of `5AHIF` see it, and the lessons of that week still take place

#### Scenario: A grade deadline for the school

- **WHEN** an admin enters 2027-06-25 as a grade deadline for the school
- **THEN** every class and every course of the year sees it

#### Scenario: A grade deadline over two days

- **WHEN** an admin sends a grade deadline from 2027-06-24 to 2027-06-25
- **THEN** it is refused, and nothing is stored

#### Scenario: An event on a day off

- **WHEN** 2027-05-27 is off for the school as a public holiday, and an admin enters it as an event of the kind other named `Open day`
- **THEN** the day is still off, and it also holds the event `Open day`

#### Scenario: Outside the school year

- **WHEN** an event from 2027-07-08 to 2027-07-12 is sent for a school year that ends on 2027-07-09
- **THEN** it is refused, and nothing is stored

### Requirement: Marking and clearing an event change only its kind on its level

Events SHALL be changed by marking a range of dates with a kind or clearing that kind in a range, on one level. Marking SHALL make the range one event of that kind on that level, with the name given, replacing the level's events of the same kind in the range. Events of other kinds SHALL stay unchanged. Clearing SHALL remove the level's events of that kind in the range and nothing else. An event that reaches beyond the range SHALL keep its parts outside it, with its name. Neither SHALL change an event of another level. Marking a range that is already marked with the same kind and name, and clearing a range that holds nothing, SHALL change nothing and SHALL NOT be an error.

The name of an event SHALL be changeable afterwards. Events of one level that follow each other without a Monday to Friday between them and agree in kind and name SHALL be one event, except grade deadlines, which stay single dates.

#### Scenario: Two kinds on one day

- **WHEN** 2027-05-03 holds Matura written for `5AHIF`, and a teacher marks the same day as Matura oral for the class
- **THEN** the class holds both events on that day

#### Scenario: Clearing one day out of the written Matura

- **WHEN** the class holds Matura written from 2027-05-03 to 2027-05-07, and the teacher clears Matura written on 2027-05-05
- **THEN** the class holds Matura written from 2027-05-03 to 2027-05-04 and from 2027-05-06 to 2027-05-07

#### Scenario: Naming an event of the kind other

- **WHEN** a teacher marks 2027-04-20 as other for `4BHIF` and gives the name `Company visit`
- **THEN** the event reads `Company visit`, and it reads `Other` until it is given a name

### Requirement: Who may change the events of which level

The events of the school SHALL be changed by an admin only, and every teacher SHALL be able to read them. The events of a class and of a course SHALL be read and changed by every teacher who may see that class (`class-teachers`), and by an admin. For anyone else, the class or the course SHALL be answered as not found. A student SHALL be refused the calendar and every change, and SHALL see events only as the lesson log shows them (`lesson-plan`). In a closed school year, events SHALL be shown and SHALL NOT be changeable (`school-year-change`).

These rules SHALL be the same for events and for time off, in the browser and over MCP.

#### Scenario: A teacher enters the school's grade deadline

- **WHEN** a teacher who is not an admin sends a grade deadline for the school, in the browser or over MCP
- **THEN** it is refused, and the school's events are unchanged

#### Scenario: A teacher enters a day off for the school over MCP

- **WHEN** the LLM of a teacher who is not an admin marks a day off for the school
- **THEN** it is refused, just as the same request in the browser is refused

#### Scenario: A closed year

- **WHEN** an admin opens the calendar of a closed school year that holds a grade deadline
- **THEN** the event is shown, and it cannot be changed

### Requirement: The calendar shows events beside time off

The year view of the calendar page (`school-calendar`) SHALL show every event the page's level sees, on each of its days. An event SHALL be shown as a mark of its kind on the day. The mark SHALL leave the day's time-off pattern readable, so that a day can show both. Each kind SHALL have its own fixed colour and its own shape, so that the colour never carries the meaning alone. The grade deadline SHALL be marked more strongly than the other kinds. A day with several events SHALL show a mark for each kind. An event of a level above SHALL be shown, and the page SHALL say which level it comes from. A day's tooltip and its accessible name SHALL name each of its events, with its kind, its name and its level. The legend SHALL name the four kinds.

The week view SHALL name a day's events in the head of that day.

Below the list of time off, the page SHALL list the events of its level in order of date. Each SHALL show its dates, its kind, its name as a field that saves as it changes (`exam-ui-conventions`), and an action that removes it and offers Undo.

#### Scenario: Matura on a school day

- **WHEN** a teacher opens the calendar of `5AHIF`, which holds Matura written from 2027-05-03 to 2027-05-07
- **THEN** those five days carry the mark of Matura written, and the tooltip of 2027-05-04 reads Matura written and the class

#### Scenario: A grade deadline seen from a class

- **WHEN** the school holds a grade deadline on 2027-06-25, and a teacher opens the calendar of `4BHIF`
- **THEN** the day carries the grade deadline's mark, its tooltip names the school, and the list below does not hold it

#### Scenario: An event on a day off

- **WHEN** 2027-05-27 is off for the school and holds the event `Open day`
- **THEN** the day is drawn as off and carries the mark of the kind other, and its tooltip names both

#### Scenario: Removing an event in the list

- **WHEN** the teacher removes the class's Matura written in the list and chooses Undo in the notice
- **THEN** the class holds the event again with its dates and its name

### Requirement: Date pickers mark the events a course sees

Every date picker that chooses a date for a course SHALL mark the events that the course sees, on their days, in its month grid. This covers the date of a sitting of a test (make-ups included), the date of a gradebook column, the due date and the handout date of a homework, the planned start of a project, and the date of a new project or of an offline test. Each event SHALL be marked with its kind's shape and colour. The day's tooltip and accessible name SHALL name the kind and the name of each event. The marks of lessons and time off (`course-timetable`) SHALL stay as they are and SHALL be shown together with the event marks. Every day SHALL stay choosable.

#### Scenario: Choosing the date of a column

- **WHEN** a teacher of `4BHIF` opens the date picker of a new gradebook column of `WMC` showing June 2027, and the school holds a grade deadline on 2027-06-25
- **THEN** 2027-06-25 carries the grade deadline's mark, and its tooltip reads Grade deadline

#### Scenario: A lesson day with an event

- **WHEN** the teacher has a lesson of `WMC` on Monday 2027-05-03, which holds Matura written for `4BHIF`, and opens a sitting's date picker
- **THEN** the day carries both the lesson's mark and the mark of Matura written, and its tooltip names both

### Requirement: A test after the grade deadline is pointed out

A course's grade deadline of a semester SHALL be the earliest grade deadline the course sees within that semester: the winter semester runs from the first day of the school year to the day before the summer semester starts, and the summer semester runs from that day to the last day of the school year. A sitting of a test, and a gradebook column, whose date lies after the grade deadline of its semester SHALL be pointed out. The hint SHALL appear beside the date field while the date is chosen, and on the test's page and at the column once saved. The hint SHALL name the grade deadline's date, and it SHALL NOT rely on colour alone. The hint SHALL NOT refuse the date or change anything. A semester without a grade deadline SHALL show no hint.

#### Scenario: A test after the grade deadline

- **WHEN** the school holds a grade deadline on 2027-06-25, and a teacher plans a sitting of a `WMC` test on 2027-06-29
- **THEN** the form says beside the date that it lies after the grade deadline of 2027-06-25, the sitting is saved when sent, and the test's page shows the same hint

#### Scenario: The class's earlier deadline wins

- **WHEN** the school holds a grade deadline on 2027-06-25, `5AHIF` holds one on 2027-04-30, and a teacher creates a column of a course of `5AHIF` dated 2027-05-10
- **THEN** the column is pointed out as lying after the grade deadline of 2027-04-30

#### Scenario: The winter semester's deadline does not reach into summer

- **WHEN** the school holds a grade deadline on 2027-02-05, the summer semester starts on 2027-02-22, and a test is planned on 2027-03-01
- **THEN** no hint is shown

### Requirement: Events are shown where a week is planned

The start page's "Your next lessons" (`exam-home`) and the Info of a week in a course's lesson log (`lesson-plan`) SHALL name the events that apply there, each with its kind's mark, its name and its dates. For a teacher, these are the events of the school, of the classes they are entered in, and of their courses. For a student, these are the events of the school, of the classes whose roster holds them, and of their courses. A student SHALL NOT be shown any other part of the calendar.

#### Scenario: A student's lesson log

- **WHEN** `5AHIF` holds Matura written from 2027-05-03 to 2027-05-07, and a student of `5AHIF` opens the lesson log of a course of the class
- **THEN** the Info of the week of 2027-05-03 names Matura written with its dates, and the student's request for the calendar of `5AHIF` is refused
