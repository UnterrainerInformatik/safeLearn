## MODIFIED Requirements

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
