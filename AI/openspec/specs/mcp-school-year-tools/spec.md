# mcp-school-year-tools Specification

## Purpose

Lets a teacher's or admin's LLM prepare and maintain school years, classes, rosters and courses over MCP with exactly the rights the browser pages give.

## Requirements

### Requirement: Years, classes and courses can be read

Tools SHALL list the school years with the current one, the classes of a year the caller sees, one class with its roster, teachers and courses, one course with its weights, winter share and scale, and SHALL search the directory for classes and people as the class checklist does. A class the caller is not entered in SHALL be answered as not found, as in the browser.

#### Scenario: A class of another teacher

- **WHEN** a teacher's LLM asks for a class the teacher is not entered in
- **THEN** the call is refused as not found

### Requirement: School years can be created and changed by a teacher

Tools SHALL create a school year with its name and dates, change its name and its dates (`exam-record-maintenance`), make it the current one and delete it, with the browser's rules and rights. A change of dates that moves gradebook columns, sittings or projects into the other semester SHALL NOT be saved unless the call confirms it: without the confirmation the answer SHALL name how many of each would move and change nothing. A refused change of the first or last day SHALL name what would fall outside the year, as in the browser. Deleting SHALL be marked destructive.

#### Scenario: A new year

- **WHEN** the LLM creates the year 2027/28 with its dates
- **THEN** the year appears on the school years page

#### Scenario: Correcting the semester boundary

- **WHEN** the LLM changes the summer semester's first day of 2026/27 from 2027-02-06 to 2027-02-22 without confirming, and one homework column lies between the two
- **THEN** nothing is saved and the answer names one gradebook column that would change its semester; the same call with the confirmation saves the new date

#### Scenario: Nothing moves

- **WHEN** the LLM changes the summer semester's first day and nothing lies between the old and the new date
- **THEN** the date is saved without a confirmation

### Requirement: Closing a school year is an admin's and cannot be undone

A tool SHALL close a school year for an admin only, with the browser's rules, and SHALL be marked destructive. After closing, no tool SHALL change anything in that year.

#### Scenario: A teacher tries

- **WHEN** a teacher who is not an admin asks to close a year
- **THEN** the call is refused with `403` and the year stays open

#### Scenario: After closing

- **WHEN** an admin's LLM closes a year and then creates a course in one of its classes
- **THEN** the course is refused with the message that the year is closed

### Requirement: Classes and their teachers are an admin's

Tools SHALL create, rename and delete a class, add and remove its teachers, propose the next year's classes and create a next-year class from an old one with chosen students, teachers and copied courses, for admins only. Deleting a class SHALL be marked destructive.

#### Scenario: The year change

- **WHEN** an admin's LLM creates 5AHIF for the next year from 4AHIF with two of its courses
- **THEN** the new class holds the chosen students and teachers and copies of the two courses with their scales

### Requirement: A roster is changed all or nothing

A tool SHALL add and remove students of a class's roster in one call; if any username is not a directory student or cannot be removed, nothing SHALL change. A removed student SHALL be marked as having left, as in the browser. A tool SHALL refresh the roster's names from the directory.

#### Scenario: One invalid username

- **WHEN** the LLM adds `anna` and an unknown username to a roster
- **THEN** the call is refused naming the unknown one and `anna` is not added

### Requirement: Courses can be created, changed and deleted

Tools SHALL create a course in a class with subject, language, weights and winter share, change those, and delete a course with the browser's refusal while tests or columns still belong to it. Deleting SHALL be marked destructive. A new course SHALL start with the default scale.

#### Scenario: A course with tests

- **WHEN** the LLM deletes a course that still has a test
- **THEN** the call is refused as the browser refuses it, and the course stays

### Requirement: A course's submission platform binding over MCP

With a submission platform configured (`submission-platform`), reading a course SHALL return its binding (for Classroom 50: org and classroom) or none. `update_course` SHALL set, change and remove the binding with the same check and refusal as the course's settings. Without a platform, the binding SHALL be absent from results and refused as an argument.

#### Scenario: Binding over MCP

- **WHEN** the LLM calls `update_course` with org `2627-WMC` and classroom `4ahif` for a course the teacher sees, and the classroom exists
- **THEN** the binding is saved, and `get_course` returns it

#### Scenario: Unknown classroom

- **WHEN** the LLM names a classroom that does not exist in the org
- **THEN** the call is refused naming the binding field, and the course keeps its previous binding

### Requirement: A course's lessons over MCP

The tool that returns one course SHALL return its lessons (`course-timetable`), each once: the weekday, the period, the period's start and end in Vienna clock time, its teachers (each with username and name), whether the caller is among them, its display name when it has one, and the name it is shown by (the display name, or else the course's subject). It SHALL also return the teachers the caller may choose for a lesson of the course: those entered in its class.

The tool that changes a course SHALL take the course's lessons as a list of weekday, period, optional display name and optional teachers, and SHALL replace all lessons of the course with it, whoever teaches them; the tool's description SHALL say that the list is the course's, not the caller's, and that a lesson left out is removed. A lesson that names its teachers SHALL get exactly those. A lesson that names none SHALL keep the teachers it has when the course already holds that weekday and period, and SHALL otherwise get the caller, which is refused when the caller is not entered in the class. An empty list SHALL remove every lesson of the course, and a call without the list SHALL leave them unchanged. The rules and refusals SHALL be the browser's: a weekday outside Monday to Friday, a period the deployment does not configure, a display name longer than 40 characters, an empty list of teachers, or a teacher who may not be chosen is refused naming the lesson, and nothing is changed; a closed year is refused; without periods configured the tool returns no lessons and refuses a list that names one.

#### Scenario: Reading the lessons

- **WHEN** a teacher's LLM asks for the course `WMC` of `4BHIF`, in which Monday, period 2 (08:55–09:45) is taught by the teacher and `mhuber`
- **THEN** the answer lists that lesson once with Monday, period 2, 08:55, 09:45, both teachers and the mark that the caller is among them, and lists the teachers of `4BHIF` as the choice

#### Scenario: Setting the caller's lessons

- **WHEN** the LLM changes the course with the lessons Monday 2, Monday 3 and Thursday 5 without teachers, while Monday 2 is taught by `mhuber` and Tuesday 5 by `mhuber`
- **THEN** the course holds exactly those three lessons, Monday 2 still taught by `mhuber`, Monday 3 and Thursday 5 by the caller, and Tuesday 5 is gone

#### Scenario: Lessons for colleagues

- **WHEN** an admin not entered in `4AHIF` changes its course `WMC` with Monday 1 for `fschraml` and Monday 10 for `fschraml` and `sschraml`
- **THEN** the course holds both lessons with those teachers, and none of them is the admin's

#### Scenario: A new lesson without teachers from an admin outside the class

- **WHEN** that admin sends Monday 5 without teachers and the course has no lesson there
- **THEN** the call is refused naming the lesson, and the course's lessons stay as they were

#### Scenario: A display name

- **WHEN** the LLM changes the course `WMC` with the lesson Tuesday 1 and the display name `POSE`
- **THEN** reading the course returns that lesson with the display name `POSE` and shown as `POSE`, and the other lessons shown as `WMC`

#### Scenario: A period that does not exist

- **WHEN** the LLM sends a lesson in period 40
- **THEN** the call is refused naming the period, and the course's lessons stay as they were

### Requirement: The calendar over MCP

A tool SHALL return the calendar (`school-calendar`) of a school year, of a class or of a course: the time off that level sees, each entry with the level it belongs to, its first and last date, its periods when it does not cover whole days, its kind, and its name — the name given to it, or else the name of the holiday in the caller's language. For a class or a course, with periods configured, the tool SHALL also return the dated lessons (`course-timetable`) within a range of dates the caller may give — by default from today through the 27 days after, and never more than 366 days: for each, the date, the period with its start and end in Vienna clock time, the course, the teacher's username, the name the lesson is shown by, and whether it is cancelled, with the entry that cancels it.

A tool SHALL mark a range off or clear it on one level, with the browser's rules and rights: the school's level is an admin's, a class's and a course's level is every teacher's who sees the class, a closed year is refused, a range outside the school year is refused, and periods are accepted on a single date only and only with periods configured. Calling it again with the same arguments SHALL change nothing.

A tool SHALL set a school year's federal state and fill in its holidays, as an admin does in the browser, and SHALL be refused for anyone else.

The two tools that change data SHALL be named as such in the server's instructions, and the tools SHALL report what they changed: the level's entries after the call.

#### Scenario: The next lesson after the holidays

- **WHEN** a teacher's LLM asks for the calendar of the course `WMC` of `4BHIF` from 2026-12-21 to 2027-01-15, in which the teacher has entered Monday, period 2, and the Christmas break runs from 2026-12-24 to 2027-01-06
- **THEN** the answer lists the lessons of 2026-12-21, 2026-12-28, 2027-01-04 and 2027-01-11, the two in between marked as cancelled by the Christmas break, and the break among the entries as the school's

#### Scenario: Marking a class's week

- **WHEN** the LLM of a teacher of `4BHIF` marks 2027-03-01 to 2027-03-05 off for the class with the name `Ski course`
- **THEN** the class's calendar holds that entry, and the answer lists the class's entries with it

#### Scenario: Marking twice

- **WHEN** the LLM sends the same call again
- **THEN** the class still holds that entry once

#### Scenario: A teacher marks the school's level

- **WHEN** the LLM of a teacher who is not an admin marks a day off for the school
- **THEN** the call is refused, and the calendar is unchanged

#### Scenario: Periods across two days

- **WHEN** the LLM marks periods 5 to 8 from 2027-01-12 to 2027-01-13
- **THEN** the call is refused, saying that periods need a single date

#### Scenario: Filling in the holidays

- **WHEN** an admin's LLM fills in the holidays of `2027/28` with the federal state Upper Austria
- **THEN** the year has that federal state, and reading its calendar returns its public holidays and school holidays

### Requirement: Events over MCP

The tool that returns the calendar of a school year, a class or a course SHALL also return the events that level sees (`calendar-events`). Each event SHALL come with the level it belongs to, its first and last date, its kind (`matura-written`, `matura-oral`, `grade-deadline`, `other`) and its name: the name it was given, or else its kind's name in the caller's language.

A tool SHALL mark a range of dates with a kind of event, or clear that kind in a range, on one level. It SHALL follow the browser's rules and rights: the school's level is an admin's; a class's and a course's level belong to every teacher who sees the class; a closed year is refused; a range outside the school year is refused; and a grade deadline over more than one date is refused. Calling it again with the same arguments SHALL change nothing. It SHALL return the level's events after the call. The server's instructions SHALL name it as a tool that changes data.

#### Scenario: Reading a course's events

- **WHEN** a teacher's LLM asks for the calendar of `WMC` of `5AHIF`, and the school holds a grade deadline on 2027-06-25 and the class Matura written from 2027-05-03 to 2027-05-07
- **THEN** the answer lists both events, the one as the school's, the other as the class's, each with its kind and its name

#### Scenario: Entering the written Matura

- **WHEN** the LLM of a teacher of `5AHIF` marks 2027-05-03 to 2027-05-07 as `matura-written` for the class
- **THEN** the class holds that event, and the answer lists the class's events with it

#### Scenario: A teacher sets the school's grade deadline

- **WHEN** the LLM of a teacher who is not an admin marks a grade deadline for the school
- **THEN** the call is refused, and the school's events are unchanged
