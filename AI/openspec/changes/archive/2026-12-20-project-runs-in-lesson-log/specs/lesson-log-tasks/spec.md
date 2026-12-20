## ADDED Requirements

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
