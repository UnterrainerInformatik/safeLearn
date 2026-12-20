## MODIFIED Requirements

### Requirement: A task brick is moved like an entry, and the deadline stays

A user who may change the lesson log SHALL be able to drag a task brick to any place an entry can be dropped on (`lesson-plan`), and dragging, pushing and pulling lessons and weeks SHALL carry task bricks along as they carry entries, with the same Undo.

Moving a homework's hand-out brick, by dragging it or by a push or pull, onto a lesson dated today or later, while the homework's handout is not yet visible to its students (`homework-handout`), SHALL make that lesson's date the handout's visible-from day; a due date that follows the hand-out day SHALL follow it (`homework-handout`), and its due brick SHALL be placed anew. Moving it onto an earlier lesson, or while the handout is visible already, SHALL move the brick only. Dragging a homework's due brick, on the page or by naming it in another lesson over MCP, SHALL stop its due date from following the hand-out day and SHALL NOT change the due date; a push or pull SHALL NOT stop it. Otherwise, moving a task brick SHALL NOT change the task's hand-out day, due date, gradebook column, handout, project start or the due date of its assignment on the submission platform (`submission-platform`). Undo of a move SHALL also put back the dates it changed.

A task brick SHALL NOT be removed by hand, SHALL NOT be offered "Reached up to …", SHALL carry no note, no "up to" and no "from", and SHALL NOT be marked as held, neither on its own nor when all entries of its lesson are marked as held (`lesson-plan`). Because it is never held, it SHALL always move along with its lesson's entries that are not held.

#### Scenario: Checking the homework later

- **WHEN** the due brick of `CDI 1` stands in the lesson of Monday 2026-11-09, period 5, and the teacher drags it into the lesson of Monday 2026-11-16, period 4
- **THEN** it stands there, still reads due 09.11.2026, the gradebook column of `CDI 1` is still dated 2026-11-09, and Undo puts it back

#### Scenario: Handing out a week later

- **WHEN** the homework `First Backend 3 - Queries` has its handout visible from Monday 2027-01-11, not yet reached, and is due on 2027-01-18 following its hand-out day, and the teacher drags its hand-out brick into the lesson of Monday 2027-01-18, period 1
- **THEN** its handout is visible from 2027-01-18, it is due on 2027-01-25, its due brick stands in the last lesson of 2027-01-25, its assignment's deadline follows, and Undo puts both dates and both bricks back

#### Scenario: A due date set by hand stays

- **WHEN** the teacher has dragged the due brick of `First Backend 3 - Queries` into another lesson, and then drags its hand-out brick a week later
- **THEN** the handout's visible-from day moves, and the due date and the due brick stay

#### Scenario: A handout the students already have

- **WHEN** the handout of `CDI 1` has been visible since Monday 2026-10-05 and the teacher drags its hand-out brick into the lesson of 2026-10-12
- **THEN** the brick stands there, and the handout is still visible from 2026-10-05

#### Scenario: A push carries it along

- **WHEN** a teacher pushes from Monday 2027-01-11, period 1 in its column, and that lesson holds the hand-out brick of `First Backend 3 - Queries`, not yet visible, following due date
- **THEN** the hand-out brick stands in the next lesson of that column with the entries it stood among, the handout is visible from that lesson's date, and the due date is 7 days later

#### Scenario: No removal

- **WHEN** a teacher looks at the brick's actions
- **THEN** there is no action that removes it, marks it as held or offers "Reached up to …"

#### Scenario: Its lesson's entries are held

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds a held page and the hand-out brick of `CDI 1`, and a teacher pushes from it in its column
- **THEN** the page stays, and the hand-out brick stands in the next lesson of that column

#### Scenario: A project's brick

- **WHEN** the teacher drags the hand-out brick of the project `Web Shop`, not yet started, into another lesson
- **THEN** the brick stands there, and the project's planned start is unchanged
