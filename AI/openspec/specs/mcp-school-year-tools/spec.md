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

Tools SHALL create a school year with its name and dates, change its name (its dates stay as created, as on the school-year page), make it the current one and delete it, with the browser's rules and rights. Deleting SHALL be marked destructive.

#### Scenario: A new year

- **WHEN** the LLM creates the year 2027/28 with its dates
- **THEN** the year appears on the school years page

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

The tool that returns one course SHALL return its lessons (`course-timetable`): for each, the weekday, the period, the period's start and end in Vienna clock time, the teacher's username, whether it is the caller's own, its display name when it has one, and the name it is shown by (the display name, or else the course's subject). The tool that changes a course SHALL take the caller's lessons in that course as a list of weekday, period and optional display name and SHALL replace exactly the caller's lessons with it, leaving the lessons of other teachers as they are; an empty list SHALL remove the caller's lessons, and a call without the list SHALL leave them unchanged. The rules and refusals SHALL be the browser's: a weekday outside Monday to Friday, a period the deployment does not configure or a display name longer than 40 characters is refused and nothing is changed, a closed year is refused, and without periods configured the tool returns no lessons and refuses a list that names one.

#### Scenario: Reading the lessons

- **WHEN** a teacher's LLM asks for the course `WMC` of `4BHIF`, in which the teacher has entered Monday, period 2 (08:55–09:45)
- **THEN** the answer lists that lesson with Monday, period 2, 08:55, 09:45, the teacher's username and the mark that it is the caller's own

#### Scenario: Setting the caller's lessons

- **WHEN** the LLM changes the course with the lessons Monday 2, Monday 3 and Thursday 5, while a colleague has Tuesday 5 entered
- **THEN** the caller's lessons are exactly those three, and the colleague's lesson is unchanged

#### Scenario: A display name

- **WHEN** the LLM changes the course `WMC` with the lesson Tuesday 1 and the display name `POSE`
- **THEN** reading the course returns that lesson with the display name `POSE` and shown as `POSE`, and the caller's other lessons shown as `WMC`

#### Scenario: A period that does not exist

- **WHEN** the LLM sends a lesson in period 40
- **THEN** the call is refused naming the period, and the caller's lessons stay as they were
