## ADDED Requirements

### Requirement: The attendance page shows each participant's grade

The teacher's page of an offline sitting SHALL show each participant's grade in a column "Grade" of the attendance table, and on their seat and their card beside the plan when it shows the seating plan, as the live view of an online sitting shows a submitted participant's grade (`online-test`). The grade SHALL be the student's result in the test's column as the sheet counts it, as a grade on the grading scale: the typed result of a test with handouts, or, for a test on paper, the computed result once every question of the student's group is graded, each with the factor A:B where it raises the result. Its tooltip SHALL give the result as the sheet shows it on hover: the points out of the maximum and the percentage, or the percentage, and the counted value where the factor raised it. A participant without a result SHALL show "–". The column holds one result per student, so the page of every sitting of the test SHALL show that result for each of its participants, a make-up's page included, whether the participant is marked present or absent.

A result typed, changed or deleted in the sheet, and a question graded in the correction table, SHALL appear on an open attendance page without reloading, within a few seconds. A change of a participant's group in the attendance table SHALL show the result the new group counts at once. A change of the whole column - its maximum, its factor A:B, the grading scale or a question's weight - SHALL show on the next load of the page.

The frame of each participant SHALL be coloured by their grade with the module's grade colours (`exam-ui-conventions`): red for a 5, green for a 1 or a 2, neutral for a 3, a 4 or no grade. On the plan that is the frame of their seat and of their card beside the plan, in the table the frame of their name's cell. The frame SHALL NOT change the size of a seat, a card or a cell. The fill of a row or seat SHALL keep showing the group, and an absent participant's seat SHALL stay dimmed with its frame still coloured. Hovering the seat or the cell SHALL say what the frame's colour means.

The grade SHALL be shown to teachers only, whether or not the test is released. Neither the grade, the result nor the frame's colour SHALL be sent to or shown on the view for the class. The grade SHALL NOT change the order of the rows, the fill of a row or seat, or anything a control of the page does.

#### Scenario: A graded long test

- **WHEN** a teacher opens the attendance page of a sitting of `POS Langtest 1` after typing 18 of 24 points for a student
- **THEN** that student's row shows the grade the sheet counts for 75 %, with "18/24 · 75 %" in its tooltip, and their seat on the plan shows the same grade

#### Scenario: Not graded yet

- **WHEN** a participant has no result in the test's column
- **THEN** their row shows "–" and their seat shows no grade with a neutral frame, and the seat has the same size as a graded one

#### Scenario: The frame by grade

- **WHEN** on the plan of a graded test one student has a 1, one a 3 and one a 5, all in group B
- **THEN** the first seat's frame is green, the second's neutral and the third's red, all three filled in group B's colour, and their name cells in the table are framed the same way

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

## MODIFIED Requirements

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
