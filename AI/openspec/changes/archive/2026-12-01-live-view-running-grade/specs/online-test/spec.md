## MODIFIED Requirements

### Requirement: The live view shows a submitted participant's grade

Once a participant of an online sitting has submitted, by their own choice, at their deadline or by "End now", the live view SHALL show their grade in a column "Grade". It is the grade the attempt's points out of its total give on the grading scale, the same the student is shown on submitting. Its tooltip SHALL give the points out of the total. While a participant has not started, the cell SHALL show "–". While a participant is writing, the cell SHALL show their grade so far ("The live view shows a writing participant's grade so far"). The grade SHALL appear without reloading the page, as the view updates. It SHALL be shown to teachers only. Neither the grade nor the points SHALL be sent to the view for the class. The grade SHALL NOT change the order of the rows or the row's colour or stripe.

#### Scenario: A student submits

- **WHEN** a student submits an attempt worth 14.5 of 18 points, and the grading scale gives that a 2
- **THEN** their row in the live view shows the grade 2 within a few seconds, with "14.5 / 18" in its tooltip, no longer set apart as a grade so far

#### Scenario: Submitted at the deadline

- **WHEN** a writing student's time runs out and the attempt is submitted with its saved answers
- **THEN** their row shows the grade of that attempt

#### Scenario: Still writing

- **WHEN** a student is writing
- **THEN** the grade cell of their row shows their grade so far, set apart from a final grade

#### Scenario: Not started

- **WHEN** a participant has not started the test
- **THEN** the grade cell of their row shows "–"

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown while students have submitted
- **THEN** neither the page nor the data it loads contains any grade or points

### Requirement: The view for the class keeps its counts current

The view for the class SHALL show how many participants are writing, have submitted and have not started, and SHALL bring those counts up to date within a few seconds of a change, without a reload, for as long as the page stays open. It SHALL show no participant's name and offer nothing to click. It SHALL NOT say how often or by what means it updates: while its updates succeed, it shows no connection line at all. When an update fails, it SHALL say it is waiting for the connection, and SHALL drop that line again with the next update that succeeds. When the session no longer acts as a teacher, it SHALL stop updating and say so.

#### Scenario: A student starts while the board shows the sitting

- **WHEN** the view for the class shows "0 writing · 0 submitted · 2 not started" and a participant starts their attempt
- **THEN** within a few seconds it shows "1 writing · 0 submitted · 1 not started", without the page being reloaded

#### Scenario: A student submits

- **WHEN** a participant who is writing submits while the view for the class is open
- **THEN** within a few seconds that participant is counted as submitted and no longer as writing

#### Scenario: Open for a whole lesson

- **WHEN** the view for the class has been open for longer than the teacher's access token lives and then a participant submits
- **THEN** the view counts that participant as submitted within a few seconds

#### Scenario: Updating normally

- **WHEN** the view for the class is open and its updates succeed
- **THEN** it shows no line about its updates, such as "updating every 5 seconds"

#### Scenario: The connection drops and comes back

- **WHEN** an update of the view for the class fails
- **THEN** it says it is waiting for the connection
- **AND WHEN** a later update succeeds
- **THEN** that line disappears again

## ADDED Requirements

### Requirement: The live view shows a writing participant's grade so far

While a participant of an online sitting is writing, the live view SHALL show in the Grade column their grade so far: the grade the points of their saved answers out of the attempt's total give on the grading scale, scored by the same rule as on submission. A question without a saved answer SHALL count as wrong, so a participant who has just started shows the lowest grade of the scale. The grade so far SHALL follow every saved answer without reloading the page, within a few seconds. It SHALL be set apart from a final grade (muted and italic) and its tooltip SHALL give the points so far out of the total and say that it is the grade so far, with unanswered questions counted as wrong. Once the attempt is submitted, the cell SHALL show the final grade without that distinction. The grade so far SHALL be shown to teachers only: neither it nor its points SHALL be sent to the view for the class, and the student SHALL NOT be shown it. It SHALL NOT change the order of the rows or the row's colour or stripe. An offline sitting SHALL show no grade so far.

#### Scenario: Just started

- **WHEN** a student starts an attempt of 18 points and has answered nothing yet
- **THEN** their row shows the lowest grade of the scale, set apart as a grade so far, with "0 / 18" in its tooltip

#### Scenario: An answer is saved

- **WHEN** a writing student saves a correct answer to a question of weight 2 and had 6 of 18 points so far
- **THEN** within a few seconds their row shows the grade 8 of 18 points give on the scale, still set apart as a grade so far, with "8 / 18" in its tooltip

#### Scenario: A wrong answer replaces a correct one

- **WHEN** a writing student changes the answer of a correctly answered question to a wrong one
- **THEN** their grade so far drops by that question's points with the next update

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown while students are writing
- **THEN** neither the page nor the data it loads contains any grade or points

#### Scenario: The student does not see it

- **WHEN** a student is writing an online test
- **THEN** the writing page and the Exams page show no grade or points for that attempt
