## MODIFIED Requirements

### Requirement: Homework and projects place a hand-out and a due brick in the lesson log

Every homework and every project of a course (`gradebook-sheet`) SHALL have, in the course's lesson log (`lesson-plan`), without anybody entering them:

- a hand-out brick, when it has a hand-out day: for a homework the visible-from day of its handout (`homework-handout`), for a project the day of its first start, and before its first start its planned start (`project-handout`). It SHALL be placed as the last entry of the first lesson of the course that takes place on or after the hand-out day;
- a due brick, for its due date, the date of its column in the gradebook. It SHALL be placed as the last entry of the last lesson of the course that takes place on or before the due date.

A lesson that is cancelled SHALL NOT take a task brick when it is placed; a lesson with held entries (`lesson-plan`) SHALL, after them. Only lessons of the course's school year SHALL be considered. When no such lesson exists, the task SHALL be named in the Info of the week of its hand-out day or due date instead, as handed out or due, with its date.

A homework without a handout and a project with neither a start nor a planned start SHALL have no hand-out brick. Both bricks SHALL be placed on the teacher's page and on the students' page alike.

#### Scenario: A homework handed out on Monday

- **WHEN** `WMC` of `4BHIF` has lessons on Monday, periods 1, 4 and 5, and the homework `CDI 1` has a handout visible from Monday 2026-10-05 and is due on Monday 2026-11-09
- **THEN** the lesson of Monday 2026-10-05, period 1 holds the hand-out brick of `CDI 1` as its last entry, and the lesson of Monday 2026-11-09, period 5 holds its due brick

#### Scenario: Handed out on a day without a lesson

- **WHEN** the handout of `CDI 1` is visible from Wednesday 2026-10-07
- **THEN** its hand-out brick stands in the lesson of Monday 2026-10-12, period 1

#### Scenario: Due on a day without a lesson

- **WHEN** `CDI 1` is due on Friday 2026-11-13
- **THEN** its due brick stands in the lesson of Monday 2026-11-09, period 5

#### Scenario: A cancelled lesson is passed over

- **WHEN** period 1 of Monday 2026-10-05 is off for the school with `Conference`
- **THEN** the hand-out brick of `CDI 1` stands in the lesson of period 4 of that day

#### Scenario: A project before and after its start

- **WHEN** the project `Web Shop` has the planned start 2026-12-14 and is dated 2027-01-20 in the gradebook, and a teacher starts it on Tuesday 2026-12-15
- **THEN** before the start its hand-out brick stands in the lesson of Monday 2026-12-14, period 1, after the start in the first lesson on or after 2026-12-15, and its due brick in the last lesson on or before 2027-01-20

#### Scenario: A homework without a handout

- **WHEN** the homework `HÜ 3` has no handout and is due on 2026-12-07
- **THEN** the lesson log holds its due brick and no hand-out brick

### Requirement: A task brick is moved like an entry, and the deadline stays

A user who may change the lesson log SHALL be able to drag a task brick to any place an entry can be dropped on (`lesson-plan`), and dragging, pushing and pulling lessons and weeks SHALL carry task bricks along as they carry entries, with the same Undo. Moving a task brick SHALL NOT change the task's hand-out day, due date, gradebook column, handout, project start or the due date of its assignment on the submission platform (`submission-platform`).

A task brick SHALL NOT be removed by hand, SHALL NOT be offered "Reached up to …", SHALL carry no note, no "up to" and no "from", and SHALL NOT be marked as held, neither on its own nor when all entries of its lesson are marked as held (`lesson-plan`). Because it is never held, it SHALL always move along with its lesson's entries that are not held.

#### Scenario: Checking the homework later

- **WHEN** the due brick of `CDI 1` stands in the lesson of Monday 2026-11-09, period 5, and the teacher drags it into the lesson of Monday 2026-11-16, period 4
- **THEN** it stands there, still reads due 09.11.2026, the gradebook column of `CDI 1` is still dated 2026-11-09, and Undo puts it back

#### Scenario: A push carries it along

- **WHEN** a teacher pushes from Monday 2026-10-05, period 1 in its column
- **THEN** the hand-out brick of `CDI 1` stands in the next lesson of that column with the entries it stood among

#### Scenario: No removal

- **WHEN** a teacher looks at the brick's actions
- **THEN** there is no action that removes it, marks it as held or offers "Reached up to …"


#### Scenario: Its lesson's entries are held

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds a held page and the hand-out brick of `CDI 1`, and a teacher pushes from it in its column
- **THEN** the page stays, and the hand-out brick stands in the next lesson of that column
