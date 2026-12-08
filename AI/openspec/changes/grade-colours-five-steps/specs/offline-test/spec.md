## MODIFIED Requirements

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
