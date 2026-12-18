## ADDED Requirements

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
