# exam-record-maintenance Specification

## Purpose
Lets teachers correct and remove the module's school years, classes and courses, and react to a running sitting by ending it early or extending its window, without touching anything that results depend on.

## Requirements

### Requirement: School years, classes and courses can be renamed

A teacher SHALL be able to rename a school year, and a course of a class they see, at the record's own page head. Only a session acting as an admin SHALL be able to rename a class. The same rules as on creation SHALL apply: a school year's name SHALL be unique, a class's name SHALL be unique within its school year, and a course's subject SHALL be unique within its class. A refused name SHALL be shown at the field and leave the stored name unchanged. Renaming SHALL NOT change any result, roster entry, teacher entry, test or grade.

#### Scenario: Correcting a subject

- **WHEN** a teacher renames the course `WMx` of `4BHIF` to `WMC`
- **THEN** the bar, the class page and the gradebook show `WMC`, and every result of the course is unchanged

#### Scenario: A duplicate class name

- **WHEN** an admin renames `4AHIF` to `4BHIF` in a year that already has `4BHIF`
- **THEN** it is refused at the field and the class keeps its name

#### Scenario: A teacher tries to rename a class

- **WHEN** a teacher entered in `4AHIF` but not acting as an admin tries to rename it
- **THEN** the class page offers no rename field, the route answers `403`, and the class keeps its name

### Requirement: Records are deleted only while nothing depends on them

A teacher SHALL be able to delete a school year that has no classes and is not the current year, and a course of a class they see that has no gradebook columns, no recorded results or grades, and no tests. Only a session acting as an admin SHALL be able to delete a class, and only one that has no courses. Deleting a class SHALL remove its roster and its teacher entries. Deleting SHALL be confirmed in the dialog for actions that destroy student data (`exam-ui-conventions`), which says what goes with the record. A deletion that is not allowed SHALL be refused with the reason, shown in that dialog, and SHALL change nothing.

#### Scenario: An empty course

- **WHEN** a teacher deletes a course created by mistake that has nothing recorded
- **THEN** it is gone from the class page and from the bar

#### Scenario: A course with results

- **WHEN** a teacher tries to delete a course with one recorded result
- **THEN** it is refused, the reason names what still depends on the course, and nothing changes

#### Scenario: The current year

- **WHEN** a teacher tries to delete the current school year
- **THEN** it is refused

#### Scenario: A teacher tries to delete a class

- **WHEN** a teacher who is not an admin tries to delete an empty class they are entered in
- **THEN** the route answers `403` and the class is unchanged

### Requirement: A running sitting can be ended or extended

In a sitting's live view, while the sitting is open, a teacher SHALL be able to end it now. Ending SHALL be confirmed in the dialog for actions that destroy student data (`exam-ui-conventions`), which SHALL name the number of running attempts that will be submitted. For a sitting of an online test it SHALL close the start window at the current server time if it is still open, and SHALL leave an earlier end of the start window as it is. For a sitting of an offline test it SHALL close the shared window at the current server time. Every running attempt SHALL then be submitted with its last saved answers, exactly as at a deadline, and the sitting SHALL be over.

For a sitting of an online test, the live view SHALL offer two separate ways to extend it:

- **Extend the start window** by 5 to 120 whole minutes. This SHALL be offered and accepted only while the start window is open. It SHALL move the end of the start window later and SHALL NOT change any running attempt's deadline or the duration.
- **Extend the writing time** by 1 to 120 whole minutes. This SHALL be offered and accepted only while at least one attempt in the sitting is running. It SHALL move the deadline of every attempt running at that moment later by that many minutes. It SHALL NOT change the duration, the start window, or the deadline of an attempt that is submitted, and SHALL NOT apply to attempts started afterwards. There SHALL be no extension for a single participant.

A sitting of an offline test SHALL keep its single extension: its window, which all its participants share, SHALL close that many minutes later (`offline-test`).

The live view SHALL offer each extension as a button that names its amount with its unit: "+5 min start window" and "+5 min writing time" for an online sitting, "+5 min" for an offline one. Another amount SHALL be entered in a field labelled in minutes beside them. End now SHALL stand apart from the extensions, at the end of the view's action line, and, up to 700 px, below the participants.

Every one of these actions SHALL be announced to the live view, to the view for the class and to the students' pages like any other change of the sitting. A refused request SHALL change nothing.

#### Scenario: Ending early

- **WHEN** a teacher ends a sitting while three students are writing
- **THEN** their attempts are submitted with their saved answers, the live view shows them as submitted, and the sitting is over

#### Scenario: Ending after the start window

- **WHEN** the start window closed at 10:15 and a teacher ends the sitting at 10:25 while one student is still writing
- **THEN** that student's attempt is submitted at 10:25, and the start window still reads 10:05–10:15

#### Scenario: Extending the window

- **WHEN** the start window runs until 10:15 and a teacher extends it by 5 minutes at 10:12
- **THEN** students can start until 10:20, and a student who started at 10:08 keeps their deadline

#### Scenario: Extending the start window after it closed

- **WHEN** a request extends the start window of a sitting whose start window has closed
- **THEN** it is refused, also while attempts are still running

#### Scenario: Five more minutes

- **WHEN** a teacher clicks "+5 min writing time" while two students are writing
- **THEN** both deadlines move 5 minutes later, without a number to enter first

#### Scenario: Another amount

- **WHEN** a teacher enters 12 in the minutes field beside the extensions and extends the writing time
- **THEN** the deadlines of the running attempts move 12 minutes later

#### Scenario: Extending the writing time

- **WHEN** two students are writing with deadlines 10:27 and 10:31, one student has submitted, and a teacher extends the writing time by 5 minutes
- **THEN** the deadlines become 10:32 and 10:36, and the submitted attempt is unchanged

#### Scenario: Writing time does not reach later starters

- **WHEN** a teacher extends the writing time by 5 minutes at 10:10 while the start window is still open, and a student starts a 20-minute attempt at 10:12
- **THEN** that student's deadline is 10:32

#### Scenario: Extending the writing time with nobody writing

- **WHEN** a request extends the writing time of a sitting in which no attempt is running
- **THEN** it is refused

#### Scenario: Extending a sitting that is over

- **WHEN** a request extends a sitting that is over, in either way
- **THEN** it is refused

### Requirement: A sitting that is over can be rescheduled

A teacher SHALL be able to reschedule a sitting that is over. Rescheduling SHALL keep the sitting's duration and participants and change only its start window. The form SHALL be pre-filled with the sitting's start window: its period, the minutes after the period's start and its length, or its start time and length in clock times, and SHALL propose the next weekday after today as the date. Participants who have left the course's roster SHALL be dropped; if none is left, rescheduling SHALL be refused. The same rules for the start window as for a new sitting SHALL apply.

Rescheduling SHALL delete every attempt of that sitting, together with its answers, in the same transaction as moving the start window. Attempts of other sittings of the test SHALL stay. If the sitting has attempts, only an admin SHALL be able to reschedule it, the save SHALL be confirmed in the dialog for actions that destroy student data (`exam-ui-conventions`), which names the number of attempts to be deleted, and the server SHALL refuse the request if the number of attempts differs from the confirmed number. Without attempts any teacher SHALL be able to reschedule it with a single save.

Make-up sittings of the test SHALL NOT change. The test's gradebook column and the date its questions count as used SHALL follow the test's earliest sitting after the move, also when that moves them into another semester. Rescheduling SHALL be announced to the students' pages and to the sitting's live view like any other change of the sitting.

#### Scenario: A test nobody wrote

- **WHEN** a teacher reschedules a sitting that is over and has no attempts, choosing next Tuesday
- **THEN** the sitting is scheduled for next Tuesday with the same period, offset, start window length, duration and participants, and its state is "scheduled"

#### Scenario: Attempts are deleted only after confirmation by an admin

- **WHEN** an admin reschedules a sitting with three attempts, and clicks save
- **THEN** nothing changes, and a dialog says that 3 attempts with their answers will be deleted
- **WHEN** the admin confirms in the dialog
- **THEN** the three attempts are gone, their results disappear from the gradebook, and the sitting is scheduled for the new start window

#### Scenario: A teacher and a sitting with attempts

- **WHEN** a teacher who is not an admin tries to reschedule a sitting with one attempt
- **THEN** it is refused and nothing changes

#### Scenario: The number of attempts changed

- **WHEN** a reschedule request confirms two attempts and the sitting has three
- **THEN** it is refused and nothing changes

#### Scenario: A make-up stays

- **WHEN** a teacher reschedules the first sitting of a test that has a make-up sitting
- **THEN** the make-up keeps its start window, its participants and its attempts

#### Scenario: Into the next semester

- **WHEN** the only sitting of a test in January is rescheduled to February in the next semester
- **THEN** the test's gradebook column moves to the next semester

#### Scenario: A sitting that has not closed

- **WHEN** a request reschedules a sitting that is scheduled, or open because its start window is open or an attempt in it is still running
- **THEN** it is refused

### Requirement: A test can be discarded

A teacher SHALL be able to discard a test, online or offline, so that it can be written again from the start, for example after the whole class failed it. The teacher need not be an admin. An online test SHALL be discardable on the test's page while its first sitting is open and once it is over. The sitting's live view SHALL NOT offer discarding; an open live view SHALL learn of a discard made on the test's page. An offline test SHALL be discardable on the test's page once a sitting of it has been started. Discarding SHALL be confirmed in the dialog for actions that destroy student data (`exam-ui-conventions`). The dialog SHALL name the number of results to be deleted: for an online test its attempts, for an offline test the results entered in its column. The server SHALL refuse the request if that number differs from the confirmed number.

Discarding SHALL do the following in one transaction:
- end an open sitting;
- delete every attempt of the test, running or submitted, with its answers;
- delete every sitting of the test, make-ups included, with their attendance and groups;
- for an offline test, delete the results entered in its column;
- delete the notes in the test's gradebook column and the teachers' notes on its participants.

The test SHALL keep its name, its questions, its handouts, its duration and, for an offline test, its column's maximum and its factor A:B. An online test SHALL follow the pool again (`online-test`). Because an online test has no sitting left, its gradebook column and its results SHALL disappear from the gradebook, and the date its questions count as used SHALL be today until a new sitting is scheduled. An offline test's column SHALL stay in the sheet without results, keeping its date until a new sitting is planned.

Discarding SHALL be announced to the students' pages and to the sitting's live view. A student who is writing the test SHALL leave the attempt and full screen and SHALL be told that the teacher discarded the test. The student SHALL NOT be able to save or submit anything for it afterwards. The live view SHALL say that the test was discarded and SHALL offer the way back to the test.

Discarding SHALL be refused while a make-up sitting is open, while an offline sitting is running, for a test none of whose sittings has opened or been started, and in a closed school year. A refused request SHALL change nothing.

#### Scenario: Discarding while students write

- **WHEN** a teacher who is not an admin chooses "Discard test…" in the menu of the test's page while its first sitting is open and three students have started
- **THEN** nothing changes yet, and a dialog says that the test will be discarded with 3 results
- **WHEN** the teacher confirms in the dialog
- **THEN** the three attempts and the sitting are gone, the gradebook has no column for the test, and the test page shows the test with its questions and no sitting

#### Scenario: The live view while discarding

- **WHEN** a teacher follows the open first sitting in its live view, and the test is discarded on the test's page
- **THEN** the live view offers no Discard test of its own, says that the test was discarded and leads back to the test

#### Scenario: A student is writing

- **WHEN** the test is discarded while a student has it open in full screen
- **THEN** the student's page leaves full screen and tells them that the teacher discarded the test, and a later save from that page is refused

#### Scenario: The number of attempts changed

- **WHEN** a discard request confirms two attempts and a third student started in the meantime
- **THEN** it is refused and nothing changes

#### Scenario: A make-up scheduled for later

- **WHEN** a test is discarded whose make-up sitting is scheduled for next week
- **THEN** the make-up sitting is gone as well

#### Scenario: The notes go with the test's results

- **WHEN** a teacher discards a test for which a teacher noted one participant in the live view
- **THEN** the note is gone, and the student's page shows no note for the test

#### Scenario: A sitting that is over

- **WHEN** the only sitting of an online test is over, 20 of 24 students submitted with a failing grade, and a teacher who is not an admin discards it on the test's page and confirms the dialog naming 20 results
- **THEN** the 20 attempts and the sitting are gone, the gradebook has no column for the test, and the teacher can schedule a new first sitting for the whole class

#### Scenario: An offline test

- **WHEN** the only sitting of an offline test was started and is over, its column holds 18 results, and a teacher discards it and confirms the dialog naming 18 results
- **THEN** the sitting with its attendance is gone, the column stays in the sheet without results, and the test keeps its handouts and can be planned again

#### Scenario: Only a make-up is open

- **WHEN** a request discards a test whose first sitting is over and whose make-up sitting is open
- **THEN** it is refused and nothing changes

#### Scenario: An offline sitting is running

- **WHEN** a request discards an offline test while one of its sittings is running
- **THEN** it is refused and nothing changes

#### Scenario: Nothing has been written yet

- **WHEN** a request discards a test whose only sitting is scheduled and has not opened
- **THEN** it is refused, and the sitting can be deleted instead

#### Scenario: A closed school year

- **WHEN** a request discards a test of a closed school year
- **THEN** it is refused and nothing changes

### Requirement: A school year's dates can be corrected

A teacher SHALL be able to change the dates of a school year that is not closed — its first day, the first day of its summer semester and its last day — in the school year's administration, with the rights and the rules of creating a year: the three in that order, each a valid date. A closed year's dates SHALL NOT change.

Everything that is counted by semester or bounded by the year SHALL follow the new dates on its next reading, without anything stored being rewritten: the semester a gradebook column, a sitting or a project falls in, the semester grades proposed from them, the weeks and semester headings of every lesson log, the semesters of a lesson plan's dates, the calendar, and which lessons a course has in each semester. Semester grades already given by hand SHALL stay with the semester they were given for.

Before the change is saved, the page SHALL say what it moves: how many gradebook columns, sittings and projects change their semester. A change that moves something SHALL need a second click to apply.

A change of the first or the last day SHALL be refused when it would leave outside the year a gradebook column, a sitting, a project's date or planned start, an entry or held mark of a lesson log, or an event of a class or course of the year; the refusal SHALL name how many of each and the earliest or latest date, and SHALL change nothing. The school's time off that lies outside the new dates SHALL go with the change, and the public holidays and school holidays of days the year gains SHALL be filled in by rule as on creation (`school-calendar`).

#### Scenario: Moving the semester boundary

- **WHEN** the year 2026/27 runs from 2026-09-01 with its summer semester from 2027-02-06 to 2027-07-03, the homework `HÜ 5` of `5AHIF` is dated 2027-02-10, and a teacher changes the summer semester's first day to 2027-02-22
- **THEN** the page says that one gradebook column changes its semester, and after the second click `HÜ 5` counts in the winter semester, the lesson logs show the weeks up to 2027-02-15 under the first semester, and the lesson plans' dates count the lessons up to 2027-02-19 in the first semester

#### Scenario: Nothing moves

- **WHEN** no column, sitting or project lies between the old and the new first day of the summer semester
- **THEN** the change is saved at once

#### Scenario: The end too early

- **WHEN** a teacher changes the last day to 2027-06-20 while a sitting is planned on 2027-06-25
- **THEN** the change is refused, naming one sitting and 2027-06-25, and the year keeps its dates

#### Scenario: Out of order

- **WHEN** a teacher sets the summer semester's first day after the year's last day
- **THEN** it is refused at the field and nothing changes

#### Scenario: A closed year

- **WHEN** the year 2025/26 is closed
- **THEN** its dates are shown without a way to change them, and a request to change them is refused
