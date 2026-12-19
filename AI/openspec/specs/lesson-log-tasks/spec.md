# lesson-log-tasks Specification

## Purpose

Puts a course's homework and projects into its lesson log by themselves, as a hand-out brick in the lesson they are handed out in and a due brick in the last lesson before they are due, movable by the teacher without touching the real deadline, and lets a teacher move a test's sitting by dragging its brick onto another lesson.

## Requirements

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

### Requirement: A task brick shows the task and its real deadline

A hand-out brick SHALL show the kind of task in words (homework or project), the task's name and its due date; a due brick SHALL say in words that the task is due, with its name and its due date. The dates SHALL be written in the reader's locale (`locale-formats`). The due date shown SHALL always be the task's current due date, wherever the brick stands.

On the teacher's page a task brick's name SHALL link to the homework's column in the gradebook or to the project's page. On the students' page a homework's hand-out brick SHALL link to its handout while it is served to the student (`homework-handout`), a project's hand-out brick to the student's group's handout while the project runs (`project-handout`), and otherwise neither SHALL be a link; a due brick SHALL NOT be a link.

#### Scenario: What a student reads

- **WHEN** a student opens the lesson log on Monday 2026-10-05, the handout of `CDI 1` is visible from that day and `CDI 1` is due on 2026-11-09
- **THEN** the first lesson of that day shows a brick that reads homework, `CDI 1` and due 09.11.2026, with `CDI 1` as a link to the handout

#### Scenario: The due brick

- **WHEN** the student opens the week of 2026-11-09
- **THEN** the last lesson of Monday reads that `CDI 1` is due on 09.11.2026, without a link

#### Scenario: A project the student is not running yet

- **WHEN** the project `Web Shop` has a planned start and has not started
- **THEN** its hand-out brick on the students' page names `Web Shop` without a link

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

### Requirement: A task brick follows a change of its dates

When a task's hand-out day or due date changes, by whatever way, its brick for that day SHALL be placed anew on its computed lesson, also when it had been moved by hand. A change of the other date SHALL NOT move it. When a task goes, both its bricks SHALL go; when its hand-out day goes (its handout removed, a project without start and planned start), its hand-out brick SHALL go. When a task without a placed brick finds a lesson later (a lesson entered, a time off removed), its brick SHALL be placed then. Changes of lessons or time off SHALL NOT otherwise move a placed task brick.

The bricks SHALL be kept so in every school year that is not closed; in a closed year they SHALL stay as they stand.

#### Scenario: The due date moves

- **WHEN** the due brick of `CDI 1` was dragged to Monday 2026-11-16, period 4, and the teacher changes the date of `CDI 1` in the gradebook to 2026-11-23
- **THEN** the due brick stands in the lesson of Monday 2026-11-23, period 5, and reads due 23.11.2026, and the hand-out brick has not moved

#### Scenario: The homework is deleted

- **WHEN** the teacher deletes the column of `CDI 1`
- **THEN** neither of its bricks is in the lesson log

#### Scenario: The handout is removed

- **WHEN** the teacher removes the handout of `CDI 1`
- **THEN** its hand-out brick is gone and its due brick stays where it stands

### Requirement: A test's sitting is moved by dragging its brick

A user who may change the lesson log and may change the course's tests SHALL be able to drag the brick of a test's sitting, the first sitting or a make-up, onto another lesson of the course that takes place. After a confirmation in the page that names the test and its new date and time, the sitting SHALL be moved so that its start window opens at the same distance from the start of the target lesson as it opened from the start of the first lesson it overlapped, and closes at the same distance after it opens as before; its attempt duration and its participants SHALL stay. The move SHALL follow the rules for changing a sitting's times (`online-test`, `offline-test`), and its effects SHALL be those of such a change, the test's gradebook column following the test's earliest sitting. Undo SHALL put the sitting back on its former times while those rules still allow it.

The drag SHALL be offered only for a sitting whose start window has not opened, that has not been started (an offline sitting) and has no attempt. A target lesson on which the moved start window would not close in the future, a cancelled lesson, and a lesson of another school year SHALL show no slot. A sitting that overlaps no lesson (shown in Info) SHALL NOT be dragged. A refusal by the server SHALL leave the sitting as it was and say why.

#### Scenario: Moving a test to the next week

- **WHEN** an offline sitting of `Quarkus REST Basics` runs on Monday 2026-12-14 from 10:05, five minutes after the start of period 4, for 90 minutes, and a teacher drags its brick onto the lesson of Monday 2026-12-21, period 1, which starts at 08:00, and confirms
- **THEN** the sitting runs on Monday 2026-12-21 from 08:05 for 90 minutes, its bricks stand in the lessons it overlaps there, and students see the new date

#### Scenario: Undo

- **WHEN** the teacher presses Undo right after the move
- **THEN** the sitting runs on Monday 2026-12-14 from 10:05 again

#### Scenario: A sitting that is over

- **WHEN** a sitting's start window has closed
- **THEN** its brick cannot be picked up, and the test's page stays the way to reschedule it

#### Scenario: Cancelling the confirmation

- **WHEN** the teacher drops the brick and cancels the confirmation
- **THEN** the sitting and the lesson log are as before
