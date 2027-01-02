# line-takeover Specification

## Purpose
Gives the line a class follows in a subject a time: which line held from which day, what stays of a stretch that ended, which line a course and a column read, and the comparison of what a class had with what a line expects.

## Requirements

### Requirement: A class's line holds from a day

For each curriculum of its programme, a class over its school years (`study-programmes`) SHALL hold a history of the lines it follows (`curriculum-lines`): stretches, each with the line that holds in it and the day it holds from. The first stretch SHALL hold from the start, each later one from its day, and each SHALL end on the day before the next begins; the last SHALL be open. A class that has chosen nothing SHALL follow the curriculum's default line for all time, as one stretch.

A line SHALL be choosable for a class **from a day on**. That SHALL start a new stretch on that day, SHALL keep every earlier stretch, and SHALL remove nothing: no entry of a lesson log, no gradebook column, no tick on a column or a result, and no copy the class holds. It SHALL need no confirmation. The line chosen SHALL be a teachers' line of the curriculum; choosing the line that already holds SHALL be refused.

The day SHALL be refused when it lies after today, when it lies on or before the day the stretch that holds today began, and when it lies in a closed school year of the class. A day before lessons already held SHALL be accepted: what was held and assessed keeps its own day.

A change from a day on SHALL be open to those who may choose the line of the class in that subject (`curriculum-lines`, "Who may change a line"), SHALL be recorded with its author, and SHALL offer Undo where the page offers it.

#### Scenario: From grade 5 on

- **WHEN** `5CHIF`, which has followed `Standard` in `WMC` since the start, is given the line `Maier` from 13.09.2027 on, the first day of its school year
- **THEN** `5CHIF` holds two stretches in `WMC`, `Standard` until 12.09.2027 and `Maier` from 13.09.2027, and no lesson, column or tick has changed

#### Scenario: In the middle of a year

- **WHEN** a substitute takes `4AHIF` over and chooses their line from 15.03.2027 on, with lessons held until 12.03.2027
- **THEN** the new stretch begins on 15.03.2027

#### Scenario: A class planned for itself

- **WHEN** `5CHIF` is planned for itself in `WMC`, holds the competence `Kafka Streams einsetzen` that no line holds, ticked on one column, and is given `Maier` from today on
- **THEN** no confirmation is asked, the class's copy stays as its earlier stretch with that competence and its tick, and `5CHIF` follows `Maier` from today

#### Scenario: A day in the future

- **WHEN** a line is chosen for a class from a day after today
- **THEN** it is refused, and nothing changes

#### Scenario: A day in a closed year

- **WHEN** `5CHIF` is given a line from a day in `2025/26`, which is closed
- **THEN** it is refused

#### Scenario: Behind an earlier change

- **WHEN** `5CHIF` follows `Maier` since 13.09.2027 and is given `Gunter` from 01.09.2027 on
- **THEN** it is refused

### Requirement: A stretch that ended stays as it was

When a stretch ends, it SHALL keep the line as it stood at that moment, as a copy that belongs to the class: the places of the blocks, what is taken and left out (`subject-blocks`), the competences, which block covers which, and the ticks on pages and online tests. A stretch that was the class's own planning SHALL keep that copy. The competences of such a copy SHALL be the same competences as the line's: a tick on a gradebook column or a result that names one SHALL count in both.

From then on nothing SHALL change the ended stretch: a later change of the line it was copied from, a change of the curriculum's default line and the deletion of that line SHALL NOT reach it, and every write into it SHALL be refused, saying that the stretch ended and on which day. A line SHALL be deletable although an ended stretch of a class was copied from it; the stretch SHALL then say that the line is gone, by the name it had.

The pages and tools that tell a class's lines SHALL tell an ended stretch with its days, the name of the line it was copied from, and the day the copy was made.

#### Scenario: The line changes afterwards

- **WHEN** `5CHIF` followed `Standard` until 12.09.2027, and an owner of `Standard` then moves `Docker` from `4 WS` to `4 SS`
- **THEN** the earlier stretch of `5CHIF` still has `Docker` in `4 WS`

#### Scenario: The default line changes

- **WHEN** `5CHIF` had chosen nothing and followed the default line `Standard` until 12.09.2027, and an admin then makes `Gunter` the default line
- **THEN** the earlier stretch of `5CHIF` is still what `Standard` was

#### Scenario: A write into the past

- **WHEN** a teacher moves a block of the earlier stretch of `5CHIF`, or changes a competence of it
- **THEN** it is refused, and the answer names 12.09.2027 as the day the stretch ended

#### Scenario: The line is deleted

- **WHEN** `Maier`, which no class follows today and which `5CHIF` followed until last year, is deleted
- **THEN** it is deleted, and the earlier stretch of `5CHIF` is unchanged and says that `Maier` is gone

### Requirement: A course and a column read the line of their time

The line a course's class follows SHALL mean, wherever a course is read, the line that held for the class on the last day of the course's school year when that year has ended, and the line that holds today otherwise. By that line SHALL be read: the blocks the course is shown and what it owes (`curriculum-grades`, "A course works on the grade of its class"), what its gradebook columns, tests and results assess and which competences a tick may name (`competences`), and everything told of the course to its students.

A change of line within a school year SHALL hold for the whole course of that year: the course SHALL owe what the new line teaches in its grade. A tick of one of its columns for a competence the new line does not hold SHALL stay stored and SHALL NOT count in the course (`curriculum-lines`, "A class follows a line"); the comparison (see "What a class had is compared with what a line expects") SHALL still read it by the stretch its column's day lies in.

#### Scenario: Last year's course

- **WHEN** `5CHIF` follows `Maier` since 13.09.2027, and a teacher opens the lesson log of `WMC` of `4CHIF` of `2026/27`
- **THEN** its panel shows the blocks `Standard` taught in grade 4 as it stood on 12.09.2027

#### Scenario: This year's course

- **WHEN** the same teacher opens the gradebook of `WMC` of `5CHIF`
- **THEN** the course owes what `Maier` teaches in grade 5

#### Scenario: A change in March

- **WHEN** `4AHIF` changes from `Standard` to `Maier` on 15.03.2027, and a column of January is ticked for a competence that `Standard` holds and `Maier` does not
- **THEN** the gradebook of `4AHIF` does not count that tick, it stays stored, and the comparison tells the competence as assessed under `Standard`

### Requirement: The last change of line can be corrected

The last change of a class's line in a subject SHALL be correctable by those who may make it: its day SHALL be movable to another day within the limits a change has, reckoned against the stretch before it, and the change SHALL be able to be **taken back**.

Moving the day SHALL change nothing else. Taking the change back SHALL remove the last stretch and let the stretch before it hold until today again: the class SHALL follow the line that stretch was copied from when that line still exists and the stretch was not the class's own planning, and SHALL else be planned for itself on the copy as it stood. When the class has been planned for itself since the change, taking it back SHALL ask for confirmation, naming what goes as the way back to a line does (`curriculum-lines`, "A class that is planned for itself holds a copy"). An earlier change than the last SHALL NOT be correctable while a later one stands.

#### Scenario: The wrong day

- **WHEN** `5CHIF` was given `Maier` from 20.09.2027 on and the teacher moves the day to 13.09.2027
- **THEN** `Maier` holds from 13.09.2027, and nothing else has changed

#### Scenario: Taken back

- **WHEN** the teacher takes the change back, `Standard` still exists, and `5CHIF` has changed nothing of its own since
- **THEN** `5CHIF` follows `Standard` again, as one stretch from the start

#### Scenario: Taken back after an own change

- **WHEN** `5CHIF` has placed `Kubernetes` for itself since the change, and the teacher takes the change back
- **THEN** the page names that place as what goes, and changes nothing until it is confirmed

### Requirement: What a class had is compared with what a line expects

For a class, a curriculum of its programme, a line of that curriculum and a day, a comparison SHALL be told: for the last change of the class's line with its line and day, and for any teachers' line and any day a change would accept, before the change is made. It SHALL be computed when it is shown, SHALL be stored nowhere, and SHALL change nothing.

Per legal competence of the regulation the compared line belongs to (`regulations`) it SHALL tell, a legal competence of an earlier line's regulation counting for its counterpart there ("Two regulations meet in the legal competences they share"):

- what the class **had**: the competences the class's lines before the day held under that legal competence, each with whether it was assessed for the class by a gradebook column dated before the day, read by the line of the stretch the column's day lies in;
- what the line **expects**: the line's competences under that legal competence, each as **assessed** when the class was assessed in that same competence before the day, as **ahead** when the line teaches it in a semester that is not over for the class on the day, and as **open** otherwise;
- whether the legal competence is **covered** so far: whether any competence under it was assessed for the class before the day.

Competences without a legal competence, and those whose legal competence has no counterpart, SHALL be told in a group of their own. Per block it SHALL tell, counting the pages and online tests the compared line uses (`block-page-offers`, "A line takes an offer and leaves a page out") without those the class did not do on purpose (`course-not-done`):

- **open**: the blocks the line teaches in a semester that is over for the class on the day, of which the class has not held every page and online test the line uses, with the numbers;
- **held already**: the blocks the line teaches in a semester that is not over on the day, of which the class has held every page and online test the line uses;
- **not taught by the line**: the blocks of which the class has held something and which the line does not use (`subject-blocks`).
- **not done on purpose**: per block the line uses, the pages and online tests the line uses that a course of the class marked as not done, on purpose (`course-not-done`), and that the class has not held, with the school year of that course. They SHALL make no block open and SHALL NOT be told as held.

Held and assessed SHALL be read as the board of a class reads them (`class-curriculum`, "A key date tells what a class has held and assessed"), over all the class's school years. The comparison SHALL be told to the teachers who see the class, and to no student.

#### Scenario: Podman instead of Docker

- **WHEN** `4CHIF` held all of `Docker` under `Standard`, and `Maier` leaves `Docker` out and teaches `Podman` in `4 WS`, and `Maier` is compared for `5CHIF` with 13.09.2027
- **THEN** `Podman` is told as open with `0/6`, and `Docker` as not taught by the line

#### Scenario: Held already

- **WHEN** `4CHIF` held all of `Kubernetes` in `4 SS`, and `Maier` teaches `Kubernetes` in `5 WS`
- **THEN** `Kubernetes` is told as held already

#### Scenario: A page the line takes

- **WHEN** `4CHIF` held the seven pages of the standard of `Quarkus` under `Standard`, and `Maier`, which teaches `Quarkus` in `4 WS`, takes an eighth page that is an offer there
- **THEN** `Quarkus` is told as open with `7/8`

#### Scenario: A deepening the class did not do

- **WHEN** `4BHIF` held five of the six pages of `Kubernetes` in 2026/27 and marked `(06) Complex Deployment (PRES)` as not done, and `Gunter`, which teaches `Kubernetes` in `4 SS` and uses all six, is compared for `5BHIF` with 13.09.2027
- **THEN** `Kubernetes` is not among the open blocks, and `Complex Deployment` of `Kubernetes` is told as not done on purpose in 2026/27

#### Scenario: Other competences under one legal competence

- **WHEN** `Standard` holds `4.1.4` under `4.1`, assessed by a column of May 2027, and `Gunter`, no copy of `Standard`, holds two competences of its own under `4.1` that it teaches in grade 4
- **THEN** `4.1` tells `4.1.4` as had and assessed, the two as open, and the legal competence as covered

#### Scenario: The same competence

- **WHEN** `Maier`, copied from `Standard`, holds `4.1.4` too
- **THEN** `4.1.4` is told as assessed under what `Maier` expects

#### Scenario: Before the change

- **WHEN** a teacher compares `Maier` for `5CHIF` with today as the day, without choosing it
- **THEN** the comparison is told, and `5CHIF` follows what it followed

#### Scenario: A student asks

- **WHEN** a student asks for the comparison of their class
- **THEN** the request is refused

#### Scenario: From one regulation to the other

- **WHEN** `1BHIF` was assessed in `2.1.1` under a line of the first regulation, and a line from 2028 on is compared for it, where the copy of `2.1` is `2.3`
- **THEN** `2.3` tells `2.1.1` as had and assessed, and the legal competence as covered
