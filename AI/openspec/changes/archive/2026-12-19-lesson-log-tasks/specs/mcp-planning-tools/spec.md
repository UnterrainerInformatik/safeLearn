## MODIFIED Requirements

### Requirement: A course's plan can be read over MCP

A read-only tool SHALL return the lesson plan of a course (`lesson-plan`), for the whole school year or for a range of dates: the course's weekly lessons with weekday, period, name and teachers; per week its Monday, its notes, the tasks without a lesson in it and the sittings of the course's tests in it; per dated lesson its date, period and name, whether it takes place and otherwise the name of the time off, whether it was held, and its entries in order — a page with its path, its kind, its note and whether it is dead, a text, or a task brick (`lesson-log-tasks`) with whether it is the hand-out or the due brick, whether it belongs to a homework or a project, the task's name and its due date, and whether it is a continuation. It SHALL also return the entries without a lesson and the course's curriculum and info page. The tool that returns a course SHALL carry the course's curriculum, its info page and the calling teacher's next lesson with its entries.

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

### Requirement: A course's plan can be written and shifted over MCP

A tool that changes data SHALL write the entries of dated lessons of a course: for each lesson it names by date and period, the lesson's entries SHALL be replaced by the list sent, in its order, and a lesson it does not name SHALL be left as it is. A task brick (`lesson-log-tasks`) SHALL be sent by naming it as read; the list of a lesson MAY name a task brick that stood in another lesson, which SHALL move it there. A call that would leave a task brick in no lesson, or that names a task brick that does not exist, SHALL be refused. It SHALL also be able to replace the notes of the weeks it names and to mark the lessons it names as held or not held. It SHALL be all or nothing: with a date and period that is no lesson of the course, a page path that names no page of the corpus, a text or note that is too long, a lesson in the future marked as held, a task brick refused as above, or a closed school year, nothing SHALL be stored and the answer SHALL name every refused part. A lesson that is cancelled SHALL be accepted, and the answer SHALL name it.

A tool that changes data SHALL shift a plan from a lesson on, pushing or pulling back, in that lesson's column or across all columns, with the rules and the refusals of the plan's page, and SHALL answer the lessons whose content changed.

The tool that changes a course SHALL accept the course's curriculum and its info page, each removable.

Each of these SHALL have the rights of the plan's page: a teacher within the classes they see, and an admin.

#### Scenario: Transferring a class's table

- **WHEN** an LLM has read a class's Markdown table and writes thirty-six lessons of `WMC` of `4BHIF` in one call, with their entries, notes and the lessons before today marked as held
- **THEN** the plan holds those entries, and the lessons the call did not name are unchanged

#### Scenario: One wrong date

- **WHEN** one of the thirty-six lessons is dated on a Tuesday, on which the course has no lesson
- **THEN** nothing is stored, and the answer names that date and period

#### Scenario: Pushing over MCP

- **WHEN** a teacher says that Monday's first lesson fell out, and the LLM pushes from Monday 2026-12-14, period 1 in its column
- **THEN** the plan is as after the same push on the page, and the answer lists the lessons whose content changed

#### Scenario: Choosing the curriculum

- **WHEN** the LLM changes the course `WMC` of `4BHIF` to use the curriculum `WMC 4`
- **THEN** the course uses it, and its plan is unchanged

#### Scenario: A task brick left out

- **WHEN** the LLM writes the lesson of Monday 2026-11-09, period 5 without the due brick of `CDI 1` that stands there, and names it in no other lesson
- **THEN** nothing is stored, and the answer names the due brick of `CDI 1`

#### Scenario: Moving the due brick over MCP

- **WHEN** the LLM writes that lesson without the due brick and the lesson of Monday 2026-11-16, period 4 with it
- **THEN** the due brick stands in the lesson of 2026-11-16, and `CDI 1` is still due on 2026-11-09
