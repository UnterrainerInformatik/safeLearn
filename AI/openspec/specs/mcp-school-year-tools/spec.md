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
