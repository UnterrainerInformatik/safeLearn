## MODIFIED Requirements

### Requirement: A course's plan can be read over MCP

A read-only tool SHALL return the lesson plan of a course (`lesson-plan`), for the whole school year or for a range of dates: the course's weekly lessons with weekday, period, name and teachers; per week its Monday, its notes, the tasks without a lesson in it and the sittings of the course's tests in it; per dated lesson its date, period and name, whether it takes place and otherwise the name of the time off, and its entries in order — a page with its path, its kind, its note and whether it is dead, a text, or a task brick (`lesson-log-tasks`) with whether it is the hand-out or the due brick, whether it belongs to a homework or a project, the task's name and its due date; for a page or a text also whether it is held, whether it is a continuation, and its "up to" and "from" when it has them. Per dated lesson it SHALL also name the projects running in it (`lesson-log-tasks`), each with its name and due date, apart from the entries; the tool that writes the plan SHALL neither expect nor accept them as entries. A lesson SHALL NOT be answered as held. It SHALL also return the entries without a lesson and the course's curriculum and info page. The tool that returns a course SHALL carry the course's curriculum, its info page and the calling teacher's next lesson with its entries.

It SHALL be answered for the courses of the classes the calling teacher sees, and as not found otherwise. Without periods configured it SHALL say that the instance has no lesson plans.

#### Scenario: What is planned next week

- **WHEN** an LLM asks for the plan of `WMC` of `4BHIF` from 2026-12-21 to 2026-12-27
- **THEN** the answer holds the three lessons of Monday 2026-12-21 with their entries, and nothing of other weeks

#### Scenario: The holidays in the answer

- **WHEN** the range covers 2026-12-28
- **THEN** the lessons of that Monday are answered as not taking place, with `Christmas break`

#### Scenario: A course the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin asks for that plan
- **THEN** the call is answered as for a course that does not exist

#### Scenario: A homework in the answer

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds the hand-out brick of `CDI 1`, due 2026-11-09
- **THEN** that lesson's entries name a hand-out brick of the homework `CDI 1` with the due date 2026-11-09

#### Scenario: How far the class got, in the answer

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-11-30, period 1 is held and reads `up to: Chapter 4`, and its continuation in period 5 reads `from: Chapter 4`
- **THEN** the answer names the first as held with "up to" `Chapter 4`, and the second as a continuation, not held, with "from" `Chapter 4`

#### Scenario: A running project in the answer

- **WHEN** the project `Web Shop`, due 2027-01-18, runs in the lesson of Monday 2026-12-21, period 1, which holds no entry
- **THEN** that lesson is answered with no entries and with `Web Shop` as running, due 2027-01-18
