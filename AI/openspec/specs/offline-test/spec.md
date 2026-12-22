# offline-test Specification

## Purpose

Defines tests of a course that are written in the classroom without the module taking answers — long tests handed in elsewhere, short tests on paper — and what the module still does for them: the window started by the teacher, the attendance and groups, the student's view of the sitting, the projector screen, and the gradebook column.

## Requirements

### Requirement: A course has offline tests beside its online tests

A teacher SHALL be able to create an offline test for a course, with a name or a handout it takes its name from ("An offline test's name follows its handouts unless typed"), a duration, and whether it counts as a test or as a short test in the gradebook. The form for a new offline test SHALL offer to choose a handout from the corpus tree (`exam-handout`) beside the name field; the test SHALL be created with the chosen handout as its handout A. Creating a test with neither a name nor a handout SHALL be refused. The test's duration SHALL be the duration proposed for its first sitting; each sitting SHALL carry a duration of its own (see "An offline sitting opens only when the teacher starts it"). Changing the test's duration SHALL NOT change the duration of a sitting already planned. The choice SHALL offer only those of the two categories that are in use, weighted above 0 % (`gradebook-sheet`), and SHALL be refused for a category that is not. While neither is in use, the course SHALL offer no new offline test. An offline test SHALL have either handouts or questions from the pool, never both (`offline-test-questions`). An offline test without questions SHALL be schedulable. Its handouts are optional (`exam-handout`). The course's list of tests SHALL show offline and online tests together, each marked by its kind. Nothing of an offline test SHALL be written or answered through the module. Only the questions of an offline test with questions SHALL be graded through it, by a teacher (`offline-test-questions`).

#### Scenario: Creating a long test

- **WHEN** a teacher creates the offline test `POS Langtest 1` for the course 4AHIF POS with 100 minutes, counted as a test
- **THEN** the course's tests list it as an offline test, and it can be scheduled without any question

#### Scenario: A short test on paper

- **WHEN** a teacher creates an offline test counted as a short test and sets no handout
- **THEN** it is created, and a sitting of it can be started

#### Scenario: Short tests not in use

- **WHEN** a course weighs short tests at 0 % and manual tests above 0 %
- **THEN** the form for a new offline test offers only "counts as a test", and a request to create one counted as a short test is refused

#### Scenario: Created from the pool

- **WHEN** a teacher creates an offline test from three pool questions in the question browser
- **THEN** the course's tests list it as an offline test, and it has no handout

#### Scenario: Changing the test's duration after planning

- **WHEN** a teacher changes the duration of an offline test from 100 to 90 minutes while its first sitting is planned with 160 minutes
- **THEN** the sitting keeps its 160 minutes, and a new first sitting would be proposed with 90

#### Scenario: Created from its handout

- **WHEN** a teacher opens the form for a new offline test, chooses the handout `TOPICS/4/(02) CDI/(03) Langtest 1 (TEST).md`, leaves the name empty and creates the test
- **THEN** the test is created with that file as handout A and is named `Langtest 1`, and its page opens

#### Scenario: Neither a name nor a handout

- **WHEN** a teacher submits the form with an empty name and no handout
- **THEN** no test is created, and the form says that a name or a handout is needed

### Requirement: An offline test is an editable column of its gradebook category

An offline test SHALL be a column of the course's sheet in the category it was created for (test or short test), named by the test and dated by the start of its first sitting, or by its planned date while no sitting has started. For a test without questions, its fields SHALL be editable like those of any manual column of the category. For a test with questions, its fields SHALL be computed from the test's grades and read-only (`gradebook-sheet`, `offline-test-questions`). The column's header SHALL link to the test. Deleting the test SHALL be refused while its column holds results, or, for a test with questions, while a grade of it is stored.

#### Scenario: Entering points after the test

- **WHEN** the long test was written on 2026-11-03 and the teacher types 42 into a student's field of its column
- **THEN** the field is saved like any other result of the test category, and the column's header names the test and links to it

#### Scenario: Deleting a test with results

- **WHEN** a teacher deletes an offline test whose column holds a result
- **THEN** it is refused, and the test and the column are unchanged

#### Scenario: A test with questions

- **WHEN** a teacher tries to type a result into the column of an offline test with questions
- **THEN** the field takes no input, and it shows the result computed from the correction table

### Requirement: An offline sitting opens only when the teacher starts it

A sitting of an offline test SHALL carry a planned date and time, a duration of its own in whole minutes from 1 to 600, and its participants, the roster's students who have not left. Its planned end SHALL be its planned start plus its duration. A new first sitting SHALL propose the test's duration; a make-up SHALL propose the duration of the test's first sitting. Before the start a teacher SHALL be able to change the duration together with the planned time. It SHALL NOT open at its planned time on its own. It SHALL open when a teacher presses its start button, and its window SHALL then run from that moment for the sitting's duration. A sitting stored before sittings had durations of their own SHALL keep the duration it was stored with. The window SHALL be shared by all its participants; an offline sitting SHALL have no start window and no deadline of its own per participant (`online-test`). Starting SHALL be refused while one of the test's handouts does not resolve, or while a variable of one of its handouts has no value (`exam-handout`). Before the start the sitting SHALL be shown as planned, and a teacher SHALL be able to change its planned time, its duration and its participants. A started sitting SHALL be extended and ended for all its participants together (`exam-record-maintenance`): extending SHALL close its shared window that many minutes later, and ending SHALL close it now. There SHALL be no extension for a single participant, and the two separate extensions of an online sitting SHALL NOT be offered. An end that is not later than the moment the window opened SHALL be refused with a message, and SHALL leave the sitting as it was.

#### Scenario: The planned time passes

- **WHEN** an offline sitting is planned for 08:00 and nobody presses start
- **THEN** at 08:05 it is still not open, and no participant sees it

#### Scenario: Starting

- **WHEN** a teacher presses start at 08:07 on a sitting planned with 100 minutes
- **THEN** the window runs from 08:07 to 09:47

#### Scenario: Extending

- **WHEN** a teacher extends a started sitting by 10 minutes
- **THEN** its window closes 10 minutes later for every participant

#### Scenario: One extension only

- **WHEN** a teacher opens the page of a started offline sitting
- **THEN** it offers one way to extend the sitting, not a separate extension of a start window and of the writing time

#### Scenario: A broken handout

- **WHEN** a teacher presses start while a handout of the test shows as unresolved
- **THEN** the sitting does not start, and the teacher is told which handout to choose again or remove

#### Scenario: A handout variable without a value

- **WHEN** a teacher presses start while a handout contains `%%var SUBMISSION_LINK%%` and the test holds no value for it
- **THEN** the sitting does not start, and the teacher is told which variable to fill in

#### Scenario: An end at the moment of the start

- **WHEN** an end of a started sitting arrives at the same moment its window opened
- **THEN** the end is refused with a message saying that a sitting can only be ended after it opened
- **AND** the sitting stays open with its window unchanged, and no error is raised inside the application

#### Scenario: A sitting longer than the test's duration

- **WHEN** an offline test has a duration of 100 minutes and its first sitting is planned with 160 minutes, and a teacher presses start at 10:57
- **THEN** the window runs from 10:57 to 13:37

#### Scenario: An invalid duration

- **WHEN** a request plans an offline sitting with 0 or 601 minutes
- **THEN** it is refused, and nothing is planned

### Requirement: The attendance table records who is present, and their group

The teacher's page of an offline sitting SHALL list its participants with a control for present and absent, and, when the test has two groups - two handouts, or questions for group B - two buttons to put the participant in group A or group B, with the row coloured by the group. Every participant SHALL start present and in group A. Presence and group SHALL be changeable before the start, during the window and after it, and each change SHALL be saved as it is made. A change during the window SHALL take effect for that participant at once: a participant marked present SHALL be shown the sitting and their handout without the teacher doing anything else, and a participant whose group changes SHALL be shown the other handout from their next request on, and SHALL be graded on the other group's questions. The table SHALL show no other student data than the names and each participant's grade ("The attendance page shows each participant's grade").

#### Scenario: Walking the rows

- **WHEN** a test has two handouts and the teacher puts every second student in group B before the start
- **THEN** those rows show the colour of group B, the others that of group A, and the assignment is kept on reload

#### Scenario: An absent student

- **WHEN** the teacher marks a student absent and starts the sitting
- **THEN** that student is not shown the sitting or its handout

#### Scenario: Arriving late

- **WHEN** a student marked absent arrives ten minutes into the window and the teacher marks them present
- **THEN** that student's Exams page shows the sitting and their handout, without the teacher starting anything again

#### Scenario: A wrong group

- **WHEN** during the window the teacher moves a student from group A to group B
- **THEN** that student's next request for the handout is answered with handout B, and handout A is no longer served to them

### Requirement: A present participant sees the open sitting on their Exams page

While an offline sitting is open, each participant marked present SHALL see it on their Exams page with its name and the time left, and the top bar's Exams button SHALL show as it does while an online test is open. If the test has handouts, the entry SHALL lead to the participant's handout (`exam-handout`). Without a handout, the entry SHALL show only the sitting and its time. When the window closes, the entry SHALL disappear without a reload. A participant marked absent SHALL see nothing of the sitting.

#### Scenario: Without a handout

- **WHEN** a short test on paper is running and a present student opens the Exams page
- **THEN** it shows the short test with its time left and no link to a handout

#### Scenario: The window closes

- **WHEN** the window of a sitting closes while a present student's Exams page is open
- **THEN** the entry disappears and the Exams button returns to its usual look, without the page being reloaded

### Requirement: The view for the class shows an offline sitting's time

The view for the class SHALL be available for offline sittings. For an offline sitting it SHALL show the test's name, the clock, the window and the time left, or that the sitting has not started yet, and SHALL bring them up to date when the sitting is started, extended or ended, without a reload. It SHALL show no counts, no names and nothing that depends on a group.

#### Scenario: On the projector before the start

- **WHEN** the view for the class of a planned offline sitting is open and the teacher presses start
- **THEN** within a few seconds the view shows the window and the time left, without being reloaded

#### Scenario: Two groups

- **WHEN** a sitting with two handouts is running
- **THEN** the view for the class shows nothing that differs between the groups

### Requirement: A make-up sitting is offered, never required

A teacher SHALL be able to create a make-up sitting of an offline test. Its participants SHALL NOT be chosen. They SHALL be every student on the course's roster who has not left and who was not marked present in an earlier sitting of the test that was started, together with the students the teacher has marked to write the test again (retakes). Until the make-up is started, its participants SHALL follow the roster and the attendance of the earlier sittings as they stand. When it is started, they SHALL be fixed. A make-up SHALL use the test's handouts, SHALL carry its own duration, proposed as the first sitting's, and SHALL be started by its own button. A participant SHALL NOT be required to come, and the module SHALL NOT create a make-up by itself.

The form for a make-up SHALL show the duration of every earlier sitting of the test beside its own duration field, so the teacher can keep to it. It SHALL say that it is for everybody who has not written the test yet, and SHALL list, by name, the students who were present in an earlier started sitting, each with a box that marks them as a retake. Retakes SHALL be changeable until the make-up is started. The attendance table of the make-up SHALL mark retakes as such. A participant's attendance and group SHALL be kept while they stay a participant before the start. The module SHALL NOT delete a retake's result: the teacher enters the result of the make-up over the earlier one in the test's column, or, for a test with questions, grades the retake's questions over the earlier grades in the correction table.

A make-up that was started before this rule applied SHALL keep its participants. A make-up still ahead SHALL get its participants by this rule.

#### Scenario: Two of three absent students

- **WHEN** three students were absent from the first sitting, the teacher creates a make-up without marking a retake, and only two of them come
- **THEN** all three were participants of the make-up, the third is marked absent in it, and nobody requires the third to get another make-up

#### Scenario: Not coming to the make-up

- **WHEN** a participant of a make-up is marked absent in it
- **THEN** they have no sitting left unless the teacher creates another make-up, and in that one they are a participant

#### Scenario: Marked present after the make-up was planned

- **WHEN** a make-up is planned and the teacher then corrects a student of the first sitting from absent to present
- **THEN** that student is no longer a participant of the make-up, and its form lists them as having written

#### Scenario: A retake on paper

- **WHEN** a student who was present in the first sitting is marked as a retake, is present at the make-up in group B, and the teacher types the make-up's points into their field
- **THEN** the field holds the new points, and their result counts with group B's factor

#### Scenario: Fixed at the start

- **WHEN** a make-up has been started and a student is then added to the roster
- **THEN** that student is not a participant of the make-up

#### Scenario: A retake of a test with questions

- **WHEN** a retake of a test with questions is present at the make-up and the teacher types new grades over two of the three earlier ones
- **THEN** the row holds the two new grades and the third earlier one, and the result is computed from them

#### Scenario: Planning a make-up of a long test

- **WHEN** the first sitting of a long test ran with 160 minutes and a teacher opens the form for a make-up
- **THEN** the form proposes 160 minutes and shows that the first sitting had 160 minutes

#### Scenario: A shorter make-up

- **WHEN** a teacher plans a make-up of that test with 100 minutes and starts it at 13:00
- **THEN** its window runs from 13:00 to 14:40, and the first sitting keeps its 160 minutes

### Requirement: The attendance table holds the teacher's note

The attendance table of an offline sitting SHALL hold the same teacher note per participant as the live view of an online sitting (`online-test`, "Teachers note participants in the live view"), with the same limits, the same visibility to teachers only and no effect on any calculation. The note SHALL be independent of presence and group: marking a participant present, absent or moving them to another group SHALL leave their note as it was.

#### Scenario: A note at the attendance table

- **WHEN** a teacher marks a student present in group A and enters "Phone on the desk, taken away at 10:12"
- **THEN** the note is saved and shown in that student's row

#### Scenario: Presence does not touch the note

- **WHEN** a student with a note is marked absent and then present again
- **THEN** their note is unchanged

### Requirement: The groups of an offline test can be evened out by a factor A:B

An offline test with two groups - two handouts, or questions for group B - SHALL carry a factor A:B, 1:1 by default. Of the two groups, at most one SHALL be raised, by a factor from 1.00 to 2.00 in steps of 0.05, and the other SHALL stay at 1. A teacher SHALL set it in the dialog of the test's column in the sheet with a slider between A on the left and B on the right. With the knob in the middle, both groups SHALL be at 1. Each step to the left SHALL raise group A by 0.05, and each step to the right SHALL raise group B by 0.05. The dialog SHALL show the ratio as numbers beside the slider, for example `A 1,00 : B 1,20`, and SHALL offer a way back to 1:1. The slider SHALL be usable by keyboard. The dialog SHALL offer the slider only for the column of an offline test with two groups. The factor SHALL be saved as it changes, like the dialog's other fields. A factor outside the allowed range, or one raising both groups, SHALL be refused, and the factor SHALL remain unchanged.

A result of a participant in the raised group SHALL count as the fraction entered (points out of the column's maximum, or the percentage of a column without a maximum) or, for a test with questions, the fraction computed from the grades, multiplied by the group's factor and capped at 100 %. It SHALL count that way everywhere a result counts: in the category, in the proposal, in the year grade and on the student's results page. The points or percentage as entered SHALL stay stored and shown unchanged in the field. The range allowed for the field SHALL stay the column's maximum or 100 %. A result of a participant in the other group SHALL count as entered.

The group that counts for a student SHALL be their group in the latest sitting of the test in which they were marked present. A student who was present in no sitting of the test SHALL count as group A. A change of the factor, or of a student's group in the attendance table, SHALL change the counted result at once, without the result being entered again. While the test has fewer than two groups, no factor SHALL count, and the stored factor SHALL be kept.

The column's header SHALL show that a factor other than 1:1 applies, and hovering over it SHALL show the ratio. A field of the raised group SHALL show, beside the value entered, the value that counts. A student of the raised group whose result was changed by the factor SHALL see on their results page their result as entered, that it was multiplied by their group's factor, and the result that counts.

#### Scenario: Evening out a harder handout B

- **WHEN** a test out of 24 points has two handouts, a group-B student has 18 points, and the teacher moves the slider four steps to the right
- **THEN** the dialog shows `A 1,00 : B 1,20`, that student's result counts as 90 % (18 / 24 × 1.20), the field still shows 18, and a group-A student with 18 points still counts as 75 %

#### Scenario: Handout A was the harder one

- **WHEN** the teacher moves the slider two steps to the left of the middle
- **THEN** the dialog shows `A 1,10 : B 1,00`, group-A results count times 1.10 and group-B results count as entered

#### Scenario: Back to the middle

- **WHEN** the slider stands at `A 1,00 : B 1,20` and the teacher moves it back to the middle
- **THEN** both groups count as entered, and the header no longer marks the column

#### Scenario: Capped at the full result

- **WHEN** group B is raised by 1.20 and a group-B student has 22 of 24 points
- **THEN** their result counts as 100 %, not 110 %

#### Scenario: A factor out of range

- **WHEN** a request sets group B to 2.5, or both groups above 1
- **THEN** it is refused, and the factor stays as it was

#### Scenario: Moving a student after the results

- **WHEN** group B is raised, a student with a result was in group A, and the teacher moves them to group B in the attendance table of the sitting they were present at
- **THEN** their result counts with group B's factor from then on, without the teacher entering it again

#### Scenario: A make-up in the other group

- **WHEN** a student was absent from the first sitting and present in group B at the make-up
- **THEN** their result counts as group B

#### Scenario: One handout

- **WHEN** an offline test has a single handout, or questions for group A only
- **THEN** its column's dialog shows no slider, and every result counts as entered

#### Scenario: The header in the sheet

- **WHEN** group B of a column is raised by 1.20
- **THEN** the header marks the column, hovering shows `A 1,00 : B 1,20`, and each group-B field shows the counted value beside the points

#### Scenario: The student's view

- **WHEN** a student in group B with 18 of 24 points opens their results while group B is raised by 1.20
- **THEN** they see 18 / 24, that the factor 1.20 of group B was applied, and 90 % as the result that counts

#### Scenario: Two question groups

- **WHEN** group B of a test with questions is raised by 1.20 and a group-B student's grades give 70.5 %
- **THEN** their result counts as 84.6 %, and the correction table shows 70.5 % beside it

### Requirement: The attendance page can show the sitting on the seating plan

The teacher's page of an offline sitting whose class has a seating plan SHALL offer a switch between the attendance table and the seating plan, as the live view of an online sitting does. The browser SHALL remember the choice. The plan SHALL be the sitting's arrangement (`seating-plan`, "A sitting can be seated differently from the class, for that sitting only"), and it SHALL be rearranged there. On the plan, each seat of a participant SHALL show:
- their name, with their photo for a session holding `student-images`;
- the control for present and absent;
- when the test has two groups, the two buttons for group A and group B, with the seat coloured by the group as the row is.
- their grade, as the table's column shows it ("The attendance page shows each participant's grade").

These controls SHALL save and take effect exactly as those of the table, and the table and the plan SHALL always show the same presence and group. An absent participant's seat SHALL be dimmed. A participant without a seat, or not on the class's roster, SHALL be listed beside the plan with the same controls. A student on the plan who is no participant of the sitting SHALL be shown dimmed without controls. A press on a control SHALL NOT start a drag. Every seat SHALL be sized from the start for the name, the controls and the grade, so no seat grows or shrinks when a control changes or a grade appears. Hovering a seat SHALL explain what its colour and its dimming mean. A short line above the plan SHALL say that dragging a student changes the seats for this sitting only. For a class without a seating plan the page SHALL show the table only, and its "Seating plan" button SHALL offer to create one.

#### Scenario: Marking an absent student on the plan

- **WHEN** a teacher switches the attendance page to the plan and marks the student on a front seat absent
- **THEN** that seat is dimmed, the table shows the student as absent, and the student is not shown the sitting

#### Scenario: Changing a group on the plan

- **WHEN** a test has two handouts and the teacher presses B on a seat
- **THEN** the seat takes the colour of group B, the table shows the student in group B, and it is kept on reload

#### Scenario: A participant without a seat

- **WHEN** a participant of the sitting has no seat in the sitting's arrangement
- **THEN** they are listed beside the plan with the controls for presence and group

### Requirement: Groups can be suggested from the seating plan

An offline sitting of a test with two groups, whose class has a seating plan, SHALL offer "Suggest groups from the seating plan" on its teacher's page, in both views. The suggestion SHALL use the sitting's arrangement. Each present participant with a seat SHALL be put in group A if they sit on the seat on the teacher's left, and in group B if they sit on the other seat of their bench. The teacher's left is seen from the teacher's wall, facing the class. On the plan, which shows that wall below the grid, it is the left-hand seat of a bench. A participant SHALL be put in their group by their seat, whether or not the other seat of the bench is taken. Absent participants, and participants without a seat, SHALL keep their group.

The button SHALL need a second click to apply, because it overwrites groups. It SHALL be offered whenever groups can be changed: before the start, during the window and after it. Each changed group SHALL be saved and take effect as a change of that participant's group in the table does, including the handout served during the window and the factor A:B that counts. After applying, the page SHALL say how many participants were put in group A, how many in group B, and how many kept their group because they are absent or have no seat. Every group SHALL stay changeable afterwards, in the table and on the plan.

Hovering the button SHALL explain the rule: the teacher's left seen from the teacher's wall, that this is the left-hand seat on the plan, that absent participants and those without a seat are left as they are, and that every group can be changed afterwards. For a test with fewer than two groups, or a class without a seating plan, the button SHALL NOT be offered.

#### Scenario: Two students on every bench

- **WHEN** a test has two handouts, every present participant has a seat, and the teacher clicks "Suggest groups from the seating plan" twice
- **THEN** every participant on the left-hand seat of a bench on the plan is in group A, every participant on the right-hand seat is in group B, and the page says how many are in each group

#### Scenario: An absent student and one without a seat

- **WHEN** one participant is absent in group A, another present participant has no seat in group A, and the teacher applies the suggestion
- **THEN** both stay in group A, and the page counts them among those who kept their group

#### Scenario: Alone on a bench

- **WHEN** a present participant sits on the right-hand seat on the plan and the other seat of the bench is free
- **THEN** the suggestion puts them in group B

#### Scenario: Correcting afterwards

- **WHEN** after the suggestion the teacher presses A on a participant the suggestion put in group B
- **THEN** that participant is in group A, and the others keep the suggested groups

#### Scenario: After the sitting has been rearranged

- **WHEN** a teacher drags a student onto another bench's left-hand seat for this sitting and then applies the suggestion
- **THEN** that student is put in group A by their seat in the sitting, not by their seat in the class's plan

#### Scenario: During the window

- **WHEN** the teacher applies the suggestion during the window and it moves a student from group A to group B
- **THEN** that student's next request for the handout is answered with handout B

#### Scenario: A single group

- **WHEN** an offline test has a single handout
- **THEN** the attendance page offers no group suggestion

### Requirement: An offline test's results reach its students only once the teacher releases them

An offline test SHALL be either released or not released; its release SHALL be the release of its column (`gradebook-sheet`), so releasing the test in its dialog, on its page or in its correction table and releasing its column are one and the same. A new offline test SHALL start not released, whether it is created with handouts, created from the pool or copied from another test. An offline test that existed before releases were introduced SHALL count as released.

While an offline test is not released, no student SHALL receive anything of its column by any page or request: neither a result nor a note in a cell of the column, and the column SHALL NOT be listed among the student's results. The test's results SHALL NOT count in the category fractions, the proposal or the year grade shown to a student (`gradebook`). Teachers SHALL see and count every result of the column, released or not, in the sheet, the overview, a student's record, the evaluation and every other teacher's view.

The release SHALL always apply to every result of the test at once: every student, both groups, and every result entered later. There SHALL be no release of a single student's result or of one group, so that a teacher who finds a mistake while correcting the last paper can correct every paper again before anyone sees a result. The button SHALL be labelled "Release all". A teacher SHALL be able to release the test with one click in the dialog of its column in the sheet, on the test's page, and, for a test with questions, in its correction table. Releasing SHALL change no result. From the release on, every result of the column and every note in it SHALL reach its student, and so SHALL every result entered, changed or deleted later, as for any other column. The time of the release SHALL be kept.

A teacher SHALL be able to take a release back at the same places. Taking it back SHALL need a second click to apply, because results students have already seen disappear from their view. Afterwards the test SHALL be not released again, and the time of the earlier release SHALL be dropped.

The column's header in the sheet SHALL mark a test that is not released so that it stands out from the other headers by more than a small icon, and hovering over the mark SHALL say that its students do not see the results yet. Above the sheet, for every offline test of the semester shown that is not released, the sheet SHALL show a notice, whether its column holds results or not, as for every column that is not released (`gradebook-sheet`). The notice SHALL be shown as long as the test is not released, and SHALL not be dismissable. It SHALL name the test and how many results its students do not see yet, or that no result is entered yet, SHALL say that the results become visible to the students on release, and SHALL carry the release button itself, so the teacher releases from the notice without opening anything else. On release the notice SHALL disappear and the header mark with it, without a reload. The column's dialog, the test's page and the correction table SHALL each say whether the test is released and, if so, since when. Release and its withdrawal SHALL be refused to any session that does not act as a teacher of the course, and SHALL be refused for an online test.

#### Scenario: Correcting at one's own pace

- **WHEN** a teacher types the points of twelve of twenty-four students into the column of the unreleased long test `POS Langtest 1`
- **THEN** none of the twelve students sees `POS Langtest 1` among their results, and their proposal shown to them is the same as before the points were typed
- **AND** the teacher's sheet shows the twelve results and counts them in the proposals

#### Scenario: Releasing with one click

- **WHEN** all twenty-four results are entered and the teacher clicks "Release all" in the column's dialog
- **THEN** every student with a result sees it the next time they open their results, with its grade and their note in the column, and their proposal counts it

#### Scenario: A make-up after the release

- **WHEN** the test is released and the teacher later types the result of a student who wrote the make-up
- **THEN** that student sees the result the next time they open their results, without another release

#### Scenario: A test on paper

- **WHEN** a teacher grades every question of every row in the correction table of the unreleased test `Quickie REST`
- **THEN** no student sees a result of `Quickie REST` until the teacher releases it in the correction table, the test's page or the column's dialog

#### Scenario: The header in the sheet

- **WHEN** a teacher opens the sheet of a course with an unreleased offline test
- **THEN** that column's header carries the mark, and hovering over it says that the students do not see the results yet

#### Scenario: The notice above the sheet

- **WHEN** a teacher opens the sheet of the semester in which the unreleased test `POS Langtest 1` holds twelve results
- **THEN** above the sheet a notice says that `POS Langtest 1` is not released yet and its students do not see 12 results, and it carries a "Release all" button

#### Scenario: Releasing from the notice

- **WHEN** the teacher clicks "Release all" in that notice
- **THEN** the test is released, the notice and the header mark disappear without a reload, and the students see their results the next time they open them

#### Scenario: Nothing entered yet

- **WHEN** an unreleased offline test's column holds no result
- **THEN** the sheet shows a notice for it saying that no result is entered yet, with "Release all", and its header carries the mark

#### Scenario: No release of a single student

- **WHEN** a teacher has corrected eleven of twelve papers and looks for a way to release one student's result
- **THEN** the sheet, the student's row, the column's dialog and the correction table offer none: the only release is "Release all" for the whole test

#### Scenario: A mistake found on the last paper

- **WHEN** a teacher finds a mistake in their marking while correcting the last paper of an unreleased test and changes the results of every student
- **THEN** no student has seen any of the earlier results, and after "Release all" every student sees only the corrected result

#### Scenario: Taking a release back

- **WHEN** a teacher clicks "Take back release" on a released test and confirms with the second click
- **THEN** the test is not released, its students no longer see its results or notes, and their proposals shown to them are computed without it

#### Scenario: Only one click to take back

- **WHEN** a teacher clicks "Take back release" once and does not confirm
- **THEN** the test stays released

#### Scenario: An existing test after the update

- **WHEN** an offline test had results that students saw before releases were introduced
- **THEN** after the update the test counts as released, and its students still see those results

#### Scenario: A copied test

- **WHEN** a teacher copies a released offline test into another course
- **THEN** the copy is not released

#### Scenario: A student asks to release

- **WHEN** a student sends the request that releases an offline test
- **THEN** it is refused, and the test stays not released

### Requirement: The attendance page shows each participant's grade

The teacher's page of an offline sitting SHALL show each participant's grade in a column "Grade" of the attendance table, and on their seat and their card beside the plan when it shows the seating plan, as the live view of an online sitting shows a submitted participant's grade (`online-test`). The grade SHALL be the student's result in the test's column as the sheet counts it, as a grade on the grading scale: the typed result of a test with handouts, or, for a test on paper, the computed result once every question of the student's group is graded, each with the factor A:B where it raises the result. Its tooltip SHALL give the result as the sheet shows it on hover: the points out of the maximum and the percentage, or the percentage, and the counted value where the factor raised it. A participant without a result SHALL show "–". The column holds one result per student, so the page of every sitting of the test SHALL show that result for each of its participants, a make-up's page included, whether the participant is marked present or absent.

A result typed, changed or deleted in the sheet, and a question graded in the correction table, SHALL appear on an open attendance page without reloading, within a few seconds. A change of a participant's group in the attendance table SHALL show the result the new group counts at once. A change of the whole column - its maximum, its factor A:B, the grading scale or a question's weight - SHALL show on the next load of the page.

The frame of each participant SHALL be coloured by their grade with the module's grade colours (`exam-ui-conventions`): light green for a 1, dark green for a 2, yellow for a 3, orange for a 4, red for a 5, and neutral without a grade. On the plan that is the frame of their seat and of their card beside the plan, in the table the frame of their name's cell. The frame SHALL NOT change the size of a seat, a card or a cell. The fill of a row or seat SHALL keep showing the group, and an absent participant's seat SHALL stay dimmed with its frame still coloured. Hovering the seat or the cell SHALL say what the frame's colour means.

The grade SHALL be shown to teachers only, whether or not the test is released. Neither the grade, the result nor the frame's colour SHALL be sent to or shown on the view for the class. The grade SHALL NOT change the order of the rows, the fill of a row or seat, or anything a control of the page does.

#### Scenario: A graded long test

- **WHEN** a teacher opens the attendance page of a sitting of `POS Langtest 1` after typing 18 of 24 points for a student
- **THEN** that student's row shows the grade the sheet counts for 75 %, with "18/24 · 75 %" in its tooltip, and their seat on the plan shows the same grade

#### Scenario: Not graded yet

- **WHEN** a participant has no result in the test's column
- **THEN** their row shows "–" and their seat shows no grade with a neutral frame, and the seat has the same size as a graded one

#### Scenario: The frame by grade

- **WHEN** on the plan of a graded test one student has a 1, one a 3 and one a 5, all in group B
- **THEN** the first seat's frame is light green, the second's yellow and the third's red, all three filled in group B's colour, and their name cells in the table are framed the same way

#### Scenario: Typed while the page is open

- **WHEN** the attendance page is open and the teacher types a student's result in the sheet in another tab
- **THEN** within a few seconds that student's row and seat show the grade and the frame its colour, without a reload

#### Scenario: A test on paper

- **WHEN** a student's row of `Quickie REST` in the correction table has grades for two of its three questions
- **THEN** their row on the attendance page shows "–", and once the third question is graded it shows the computed grade

#### Scenario: The factor A:B

- **WHEN** the factor of a test with two handouts is A 1,00 : B 1,20 and a student of group B has 18 of 24 points
- **THEN** their row shows the grade for 90 %, with the points and "→ 90 %" in its tooltip

#### Scenario: A make-up

- **WHEN** a student wrote the make-up and the teacher typed their result
- **THEN** the make-up's attendance page shows their grade

#### Scenario: The view for the class

- **WHEN** the view for the class of a graded offline sitting is open on the projector
- **THEN** it shows no grade and its data carries none

### Requirement: An offline test's page has the head and sittings table of every test

An offline test's page SHALL open with the same head as an online test's page (`online-test`, "A test's page opens with its state and its actions"):
- the state mark at the title: draft without a sitting, planned while no sitting has been started, running while one is started and not over, written once one is over and none runs;
- one line with the course, the kind, the duration and the gradebook category;
- one line of actions, with Evaluation while the test has a column;
- a menu with Rename, Copy to a course, Discard test… and Delete test… as each is allowed.

The release of its results SHALL stay in view below the head. The name SHALL be changed through Rename, and the duration SHALL stay a field of the page while no sitting has started.

Its sittings SHALL be listed as a table with the columns of an online test's sittings. Who SHALL also name the absent participants of a started sitting. The actions SHALL be Start while the sitting is planned, the attendance view, Change before its start, and Delete while it is planned or over. The make-up row of an online test SHALL NOT apply: an offline make-up stays offered, never required.

#### Scenario: A started offline test

- **WHEN** a teacher opens an offline test whose only sitting was started and is over, with two students absent
- **THEN** the title shows the mark "written", and the table shows the sitting with its time, duration, the whole class with the two absent named, its state, and the attendance view and Delete

#### Scenario: Planned and not started

- **WHEN** a teacher opens an offline test whose only sitting is planned for tomorrow
- **THEN** the title shows the mark "planned", and the sitting's row offers Start, the attendance view, Change and Delete

### Requirement: An offline test's name follows its handouts unless typed

An offline test created or renamed with an empty name while it has a handout SHALL follow its handouts: its name SHALL be the handouts' title, and SHALL change with it whenever a handout is chosen, changed or removed, on the test's page or by a tool. The handouts' title SHALL be the name of the handout page as material names read it (`material-names`), without position and kind; with handouts A and B it SHALL be the leading words both names have in common, without a trailing dash, colon or similar separator, and handout A's name when they have none in common. A title longer than a test's name may be SHALL be cut to that length.

The test's column SHALL carry the same name (`gradebook-sheet`), and every place that shows the test's name SHALL show the following one. A following name SHALL keep its last title when the test's last handout is removed, and SHALL follow again when one is chosen. A name typed by the teacher - in the form for a new test, in Rename on the test's page, or in the column's dialog - SHALL stand and stop following. Rename SHALL accept an empty name for a test with a handout and SHALL make the name follow again; it SHALL then show the following name as the field's placeholder, with the field empty. An empty name SHALL be refused for a test without a handout and for a test with questions (`offline-test-questions`). In the form for a new test, the name field SHALL show the chosen handout's title as its placeholder while it is empty. A copy of a test whose name follows SHALL follow too when it keeps the name, and SHALL count as typed when it is given another. Offline tests that existed before this rule SHALL keep their names and count as typed.

#### Scenario: The handout changes

- **WHEN** the test `Langtest 1` follows its handout and the teacher chooses `(04) Langtest 2 (TEST).md` as handout A instead
- **THEN** the test and its gradebook column are named `Langtest 2`

#### Scenario: Two group handouts

- **WHEN** a following test has the handouts `(03) Langtest 1 A (TEST).md` and `(03) Langtest 1 B (TEST).md`
- **THEN** the test is named `Langtest 1`

#### Scenario: A typed name stays

- **WHEN** the teacher chooses a handout in the form for a new test and also types `LT 1 Nachtermin` as the name
- **THEN** the test is named `LT 1 Nachtermin`, and choosing another handout later leaves the name

#### Scenario: Back to following

- **WHEN** the teacher opens Rename on the page of the test `LT 1 Nachtermin` with the handout `(03) Langtest 1 (TEST).md`, empties the name and saves
- **THEN** the test is named `Langtest 1` and follows its handout from then on

#### Scenario: An empty name without a handout

- **WHEN** the teacher empties the name in Rename on a test without a handout
- **THEN** the rename is refused with a message, and the test keeps its name

#### Scenario: The last handout removed

- **WHEN** the teacher removes the only handout of the following test `Langtest 1`
- **THEN** the test stays `Langtest 1`, and is renamed when a handout is chosen again

#### Scenario: A test from before

- **WHEN** an offline test that existed before this rule gets another handout
- **THEN** its name does not change
