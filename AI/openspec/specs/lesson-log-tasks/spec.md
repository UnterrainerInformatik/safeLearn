# lesson-log-tasks Specification

## Purpose

Puts a course's homework and projects into its lesson log by themselves, as a hand-out brick in the lesson they are handed out in and a due brick in the last lesson before they are due, movable by the teacher, which sets the task's dates, and lets a teacher move a test's sitting by dragging its brick onto another lesson.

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

On the teacher's page a task brick's name SHALL link to the homework's column in the gradebook or to the project's page. While the task can be configured in the lesson log (`planned-assessments`), a plain click on the name SHALL open its dialog instead of following the link. On the students' page a homework's hand-out brick SHALL link to its handout while it is served to the student (`homework-handout`), a project's hand-out brick to the student's group's handout while the project runs (`project-handout`), and otherwise neither SHALL be a link; a due brick SHALL NOT be a link.

#### Scenario: What a student reads

- **WHEN** a student opens the lesson log on Monday 2026-10-05, the handout of `CDI 1` is visible from that day and `CDI 1` is due on 2026-11-09
- **THEN** the first lesson of that day shows a brick that reads homework, `CDI 1` and due 09.11.2026, with `CDI 1` as a link to the handout

#### Scenario: The due brick

- **WHEN** the student opens the week of 2026-11-09
- **THEN** the last lesson of Monday reads that `CDI 1` is due on 09.11.2026, without a link

#### Scenario: A project the student is not running yet

- **WHEN** the project `Web Shop` has a planned start and has not started
- **THEN** its hand-out brick on the students' page names `Web Shop` without a link

#### Scenario: A teacher clicks the due brick's name

- **WHEN** today is 2026-10-12, `CDI 1` was handed out on 2026-10-05 and is due on 2026-11-09, and a teacher clicks `CDI 1` on its due brick
- **THEN** the dialog of `CDI 1` opens and the lesson log stays open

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

### Requirement: A task brick says when it was handed out and from which handout

A due brick SHALL say in words, beside its due date, the day its task was handed out, in the reader's locale (`locale-formats`), when the task has a hand-out day (`lesson-log-tasks`); it SHALL be the task's current hand-out day wherever the hand-out brick stands. A task without a hand-out day SHALL show no such words.

When the title of a task's handout (`gradebook-sheet`) differs from the task's name, its hand-out brick and its due brick SHALL show that title below the name, in smaller text. On the students' page the title SHALL be shown only while the hand-out brick links to the handout (`homework-handout`, `project-handout`). The same words SHALL stand in the lines of a task in the course's next lesson on the course page and on the start page (`lesson-plan`).

#### Scenario: The due brick of a homework

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05 and is due on 2026-11-09
- **THEN** its due brick reads due 09.11.2026 and handed out 05.10.2026

#### Scenario: A name that differs from the handout

- **WHEN** the homework is named `HÜ 3` and its handout is `(01) CDI 1 (EXE).md`
- **THEN** both its bricks read `HÜ 3` with `CDI 1` below it in smaller text

#### Scenario: A name that follows the handout

- **WHEN** the homework is named `CDI 1` by its handout
- **THEN** its bricks show the name only

#### Scenario: Before the student may read the handout

- **WHEN** a student looks at the hand-out brick of `HÜ 3` before its handout is visible
- **THEN** the brick reads `HÜ 3` without the handout's title

### Requirement: A task's two bricks are highlighted together

Pointing at a task's hand-out brick or due brick, or moving the keyboard focus onto it, SHALL highlight both bricks of that task, each in the same way, wherever the page shows them, in a lesson or in a week's Info, on the teacher's and on the students' page, and SHALL take the highlight away when the pointer or focus leaves. The highlight SHALL be visible in light and dark mode and SHALL NOT rely on colour alone. A drag SHALL NOT be changed by it. When only one of them is shown on the page, nothing SHALL be highlighted.

#### Scenario: Finding the hand-out of a due brick

- **WHEN** the teacher points at the due brick of `CDI 1` in the week of 2026-11-09 and its hand-out brick stands in the week of 2026-10-05, which the page shows too
- **THEN** both bricks of `CDI 1` are highlighted until the pointer leaves the due brick

#### Scenario: Two homework at once

- **WHEN** the weeks shown hold the bricks of `CDI 1` and of `CDI 2`, and the teacher focuses the hand-out brick of `CDI 2` with the keyboard
- **THEN** the two bricks of `CDI 2` are highlighted, and those of `CDI 1` are not

### Requirement: A project is shown in every lesson of its run

A project with a hand-out brick (`lesson-log-tasks`) SHALL be shown as running in every lesson of the course that takes place after the lesson holding its hand-out brick and before the lesson holding its due brick, wherever the teacher placed the two bricks. Where a brick stands in the Info of a week instead of a lesson, its hand-out day or due date SHALL bound the run instead. A project that was ended and not started again SHALL run up to and including the day it was ended; a project that is not started yet SHALL run from its planned start's brick. A project without a hand-out brick SHALL run nowhere. Cancelled lessons SHALL NOT show it.

The running marker SHALL name the project, say in words that it runs, and give its due date in the reader's locale (`locale-formats`). It SHALL NOT be an entry of the lesson: it SHALL NOT be stored, dragged, held or checked off, and SHALL NOT count as an entry still to check off (`exam-home`). The lesson's entries and the forecast it shows (`lesson-forecast`) SHALL stay as they are, before the marker, so that content can still be planned in a lesson in which a project runs. Several running projects SHALL each be shown.

On the teacher's page its name SHALL link to the project's page. On the students' page it SHALL be shown alike, with its name as a link to the student's group's handout while the project runs (`project-handout`), and otherwise without a link. Homework SHALL NOT be shown between its bricks.

#### Scenario: The lessons between the bricks

- **WHEN** `WMC` of `4BHIF` has lessons on Monday, periods 1, 4 and 5, and the project `Web Shop` was started on Monday 2026-12-14, with its hand-out brick in period 1 of that day and its due brick in period 5 of Monday 2027-01-18
- **THEN** periods 4 and 5 of 2026-12-14 and every lesson that takes place from Monday 2026-12-21 up to period 4 of 2027-01-18 show `Web Shop` as running, due 18.01.2027, and the lessons holding the bricks show the bricks

#### Scenario: Content alongside the project

- **WHEN** the lesson of Monday 2027-01-11, period 1 holds the page `(03) Testing (PRES)`
- **THEN** that lesson shows the page as its entry and `Web Shop` as running after it

#### Scenario: A moved due brick

- **WHEN** the teacher drags the due brick of `Web Shop` onto period 1 of Monday 2027-01-11
- **THEN** the run ends before that lesson: the later lessons no longer show `Web Shop` as running, and `Web Shop` is still due on 2027-01-18

#### Scenario: Ended early

- **WHEN** a teacher ends `Web Shop` on Monday 2026-12-21
- **THEN** the lessons of 2026-12-21 still show it as running and the lessons of 2027-01-11 do not; starting it again shows them again

#### Scenario: The holidays

- **WHEN** the lessons of Monday 2026-12-28 are off with `Christmas break`
- **THEN** they do not show `Web Shop` as running

#### Scenario: What a student sees

- **WHEN** a student of `Web Shop`'s group `A` opens the week of 2026-12-21 while the project runs
- **THEN** each lesson of Monday shows `Web Shop` as running, with `Web Shop` as a link to group `A`'s handout

#### Scenario: A homework between its bricks

- **WHEN** the homework `CDI 1` is handed out on 2026-10-05 and due on 2026-11-09
- **THEN** no lesson between its bricks shows `CDI 1`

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
