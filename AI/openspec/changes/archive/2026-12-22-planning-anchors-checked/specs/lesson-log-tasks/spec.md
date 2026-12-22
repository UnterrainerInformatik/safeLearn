## MODIFIED Requirements

### Requirement: A task brick is moved like an entry and sets its task's date
A user who may change the lesson log SHALL be able to drag a task brick to any place an entry can be dropped on (`lesson-plan`), and dragging, pushing and pulling lessons and weeks SHALL carry task bricks along as they carry entries, with the same Undo.

Moving a task brick onto a lesson of another date, today or later, by dragging it, by a push or pull, with its lesson or week, or by naming it in another lesson over MCP, SHALL set the task's date to that lesson's date:

- a hand-out brick, while the task is not handed out yet: for a homework the visible-from day of its handout (`homework-handout`), for a project its planned start (`project-handout`);
- a due brick, unless its project has ended: the due date, the date of its column in the gradebook.

The hand-out day of a task not handed out yet SHALL be the date of the lesson its hand-out brick stands in after every move of one of its two bricks: a move of the hand-out brick onto another lesson of the same date, and a move of the due brick, SHALL set it to that date when it was another day, unless that lesson lies before today. This alone SHALL NOT move a due date set by hand or by the moved due brick.

The hand-out day SHALL stay before the due date. When a moved hand-out brick puts the hand-out day on or after the due date, the due date SHALL become the hand-out day + 7 days, also when it was set by hand. When a moved due brick puts the due date on or before the hand-out day, the hand-out SHALL move to a lesson of the course that takes place, today or later: the last one on or before the due date - 7 days, or, when there is none, the first one after that day and before the due date. The hand-out day SHALL become that lesson's date and the hand-out brick SHALL stand in the first lesson of that date that takes place. When both bricks were moved, the hand-out day SHALL win. Dates set this way SHALL stay within the school year; when they cannot, or when there is no lesson to hand the task out in before its due date, the move SHALL be refused, naming the task and the reason, and nothing stored.

A brick moved onto a lesson before today, the hand-out brick of a task already handed out, a brick of an ended project, and a due brick moved onto the very day its task was handed out SHALL move alone, without changing a date. A due date that follows (`homework-handout`) SHALL be treated as that capability says.

A changed date SHALL have every effect of a change made in the gradebook or on the project's page: the other brick placed anew when its date changed, and the assignment's deadline and window (`submission-platform`). The page SHALL name each task whose dates a move changed, with its new dates. Undo of a move SHALL also put back the dates it changed.

A task brick SHALL NOT be removed by hand, SHALL NOT be offered "Reached up to …", SHALL carry no note, no "up to" and no "from", and SHALL NOT be marked as held, neither on its own nor when all entries of its lesson are marked as held (`lesson-plan`). Because it is never held, it SHALL always move along with its lesson's entries that are not held.

#### Scenario: Checking the homework later

- **WHEN** today is 2026-12-22, the homework `First Backend 2 - REST` was handed out on 2026-12-14 and is due on 2027-01-11, and the teacher drags its due brick into the lesson of Monday 2027-01-18, period 4
- **THEN** the brick stands there and reads due 18.01.2027, the gradebook column is dated 2027-01-18, the assignment's deadline on Classroom 50 is 2027-01-17 23:59, the page names the change, and Undo puts brick, date and deadline back

#### Scenario: A project's deadline

- **WHEN** the teacher drags the due brick of the running project `AlpinNetz`, due on 2027-01-11, into a lesson of 2027-01-25
- **THEN** the project is due on 2027-01-25, and its assignment's deadline follows

#### Scenario: Handing out a week later

- **WHEN** the homework `First Backend 3 - Queries` has its handout visible from Monday 2027-01-11, not yet reached, and is due on 2027-01-18 following its hand-out day, and the teacher drags its hand-out brick into the lesson of Monday 2027-01-18, period 1
- **THEN** its handout is visible from 2027-01-18, it is due on 2027-01-25, its due brick stands in the last lesson of 2027-01-25, its assignment's deadline follows, and Undo puts both dates and both bricks back

#### Scenario: Handed out behind a due date set by hand

- **WHEN** the homework `REST with DB` is to be handed out on 2027-01-11 and is due on 2027-01-18, set by hand, and the teacher drags its hand-out brick into a lesson of 2027-01-25
- **THEN** it is handed out on 2027-01-25 and due on 2027-02-01

#### Scenario: Due before it is handed out

- **WHEN** today is 2026-12-22, `REST with DB` is to be handed out on 2027-01-18 and is due on 2027-01-25, and the teacher drags its due brick into a lesson of 2027-01-18
- **THEN** it is due on 2027-01-18 and handed out on 2027-01-11, and its hand-out brick stands in the first lesson on or after 2027-01-11

#### Scenario: A due date set by hand stays

- **WHEN** a homework is handed out on 2027-01-11 and due on 2027-02-01, set by hand, and the teacher drags its hand-out brick into a lesson of 2027-01-18
- **THEN** it is handed out on 2027-01-18 and still due on 2027-02-01

#### Scenario: A handout the students already have

- **WHEN** the handout of `CDI 1` has been visible since Monday 2026-10-05 and the teacher drags its hand-out brick into the lesson of 2026-10-12
- **THEN** the brick stands there, and the handout is still visible from 2026-10-05

#### Scenario: Onto a past lesson

- **WHEN** today is 2026-12-22 and the teacher drags a due brick into a lesson of 2026-12-14
- **THEN** the brick stands there, and the due date is unchanged

#### Scenario: A push carries it along

- **WHEN** a teacher pushes from Monday 2027-01-11, period 1 in its column, and that lesson holds the hand-out brick of `First Backend 3 - Queries`, not yet visible, following due date
- **THEN** the hand-out brick stands in the next lesson of that column with the entries it stood among, the handout is visible from that lesson's date, and the due date is 7 days later

#### Scenario: A push moves a deadline

- **WHEN** a teacher pushes from a lesson of 2027-01-11 that holds the due brick of a homework handed out on 2026-12-14, and the next lesson of that column is on 2027-01-18
- **THEN** the homework is due on 2027-01-18, and the page names the change

#### Scenario: No removal

- **WHEN** a teacher looks at the brick's actions
- **THEN** there is no action that removes it, marks it as held or offers "Reached up to …"

#### Scenario: Its lesson's entries are held

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds a held page and the hand-out brick of `CDI 1`, and a teacher pushes from it in its column
- **THEN** the page stays, and the hand-out brick stands in the next lesson of that column

#### Scenario: A project's brick

- **WHEN** the teacher drags the hand-out brick of the project `Web Shop`, not yet started, into a lesson of a later day before its due date
- **THEN** that day is the project's planned start, and its due date is unchanged

#### Scenario: No lesson left to hand it out

- **WHEN** today is 2026-12-22, `REST with DB` is to be handed out on Monday 2027-01-11 and is due on 2027-01-18, no lesson takes place from 2026-12-22 to 2027-01-10, and the teacher drags its due brick into a lesson of 2027-01-11
- **THEN** the move is refused with the reason that no lesson before 11.01.2027 is left to hand it out, both bricks stand where they stood, and it is still visible from 2027-01-11 and due on 2027-01-18

#### Scenario: The lesson a week before is cancelled

- **WHEN** today is 2026-12-22, a homework is to be handed out on Monday 2027-02-01 and is due on 2027-02-08, the lessons of 2027-01-25 are cancelled, those of 2027-01-18 take place, and the teacher drags its due brick into a lesson of 2027-02-01
- **THEN** it is due on 2027-02-01 and handed out on 2027-01-18, and its hand-out brick stands in the first lesson of 2027-01-18

#### Scenario: A hand-out day off its brick is repaired

- **WHEN** today is 2026-12-22, a homework is visible from 2027-01-04, a day without a lesson, its hand-out brick stands in the lesson of 2027-01-11, period 1, it is due on 2027-01-18, set by hand, and the teacher drags its due brick into a lesson of 2027-01-25
- **THEN** it is due on 2027-01-25 and visible from 2027-01-11, and the page names both dates
