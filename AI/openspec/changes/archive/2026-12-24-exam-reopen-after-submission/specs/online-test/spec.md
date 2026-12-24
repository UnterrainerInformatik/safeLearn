## MODIFIED Requirements

### Requirement: A teacher opens a closed question again for one participant

In the live view of an online sitting, the menu of a participant who is writing, and of one who has submitted while the sitting is open, SHALL offer to open a question again. It SHALL list the questions that participant has closed, last closed first, and the teacher SHALL choose one. Once the attempt is submitted it SHALL list all of its questions, those the participant did not finish before the deadline last and named as not finished. Each SHALL be shown by its title and the beginning of its text, with how many of the participant's choices are right, how many are wrong and how many right answers are missing, on a light green ground when the question counts as right, a light red one when it counts as wrong and a light yellow one when nothing was chosen; the same SHALL be said in words. That question SHALL then be open again for that participant only: it SHALL come after the questions not yet shown, like one put off, with the answer saved for it, which the participant can change; it SHALL NOT be put off. The participant's page SHALL say, without a reload, that a question was opened again, and its counts and its progress display SHALL follow, the question's mark turning from closed to waiting. The deadline of an attempt never submitted SHALL NOT change. A question SHALL be opened again as often as a teacher chooses. The participant's details SHALL list every question opened again, with the time and the teacher.

Only a teacher who may see the sitting's live view SHALL open a question again; a student's request SHALL be refused. A question SHALL NOT be opened again once the participant's sitting is over ("A sitting is open until its last attempt is over"), since from then on the reviews show the correct answers (`exam-attempt-review`); the menu SHALL then show the entry as not available and say why.

#### Scenario: A slip of the finger

- **WHEN** a student at their fifth question tells the teacher they pressed "Next" on the question about HTTP caching by mistake, and the teacher opens that question again in the student's menu
- **THEN** the student's page says a question was opened again, the figure in the teacher's line goes from "4/12" to "3/12", and the question about HTTP caching comes again after the student's remaining questions with the answer it had

#### Scenario: At the last question

- **WHEN** a teacher opens a question again while the student's page shows "Submit" on their last open question
- **THEN** pressing the button shows the opened question instead of submitting, and the attempt is submitted only after that one is closed

#### Scenario: Only this participant

- **WHEN** a teacher opens a question again for one of two students who both closed it
- **THEN** the other student's attempt is unchanged

#### Scenario: You, and you too

- **WHEN** two students tell the teacher of a slip of the finger, one still writing and one who has submitted, while the sitting is open
- **THEN** the teacher's menu offers to open a question again for both

#### Scenario: Already submitted

- **WHEN** a teacher opens the menu of a participant whose attempt the deadline submitted with two questions never finished, while the sitting is open
- **THEN** it offers to open a question again, and the list holds every question of the attempt, those two last and named as not finished

#### Scenario: How the questions stand

- **WHEN** a teacher opens the dialog for a participant who chose the right answer of one question, one right and one wrong answer of a second and nothing in a third
- **THEN** the first stands on light green with "1 right", the second on light red with "1 right, 1 wrong", and the third on light yellow saying that nothing was chosen, each with its title

#### Scenario: The sitting is over

- **WHEN** a teacher opens the menu of a participant of a sitting that is over
- **THEN** the entry is shown as not available with the reason that the answers can be reviewed, and a request made by hand is refused

#### Scenario: In the details

- **WHEN** a teacher opens the details of a participant for whom a question was opened again at 10:12
- **THEN** they name the question, 10:12 and the teacher who did it

## ADDED Requirements

### Requirement: An attempt opened again after its submission is written on

When a teacher opens a question again for a participant who has submitted, or whose deadline has passed, while the sitting is open, the attempt SHALL be running again: it SHALL no longer count as submitted, it SHALL keep every saved answer, and only the questions opened again SHALL be open. Its deadline SHALL be the later of its earlier deadline and 1.5 minutes from the opening for each question that is open; a teacher SHALL be able to add writing time as for any running attempt (`exam-record-maintenance`). Until it is submitted again the participant SHALL have no result in the test's column and SHALL see none, as a retake does who has started; the earlier points SHALL be kept in the record of the opening. The attempt SHALL be submitted again by the "Submit" of its last open question or by its deadline, and SHALL then be graded anew. A participant who does not come back SHALL so end with the answers, and therefore the points, they had.

The participant's Exams page SHALL show the test again without a reload, saying that a question was opened again, and SHALL lead into it by "Continue in full screen" in the browser the attempt is bound to. The writing page SHALL then show only the questions opened again, one at a time, with its progress display showing every other question as closed. In the live view the participant's line SHALL be that of a writing participant again, with its figure and time left, and the sitting SHALL stay open while the attempt runs. The participant's details SHALL say that the attempt had been submitted, when, and with which points, beside what was opened again.

#### Scenario: Opened after submitting

- **WHEN** a student submitted at 10:20 with 7 of 10 points and at 10:22 a teacher opens the question about HTTP caching again
- **THEN** the student's Exams page shows the test with "Continue in full screen", the writing page shows that one question with its earlier answer and "Submit", the deadline is not before 10:23:30, and the test's column shows no result for the student

#### Scenario: Corrected and submitted again

- **WHEN** that student chooses the right answer and presses "Submit"
- **THEN** the attempt is graded anew, the column shows the new points, and the details say it was first submitted at 10:20 with 7 of 10

#### Scenario: The student does not come back

- **WHEN** the new deadline passes without the student opening the test
- **THEN** the attempt is submitted with the answers it had and shows 7 of 10 again

#### Scenario: Two questions

- **WHEN** a teacher opens two questions again for a participant who has submitted
- **THEN** the writing page shows the first with "Next" and the second with "Submit", and the deadline is not earlier than three minutes after the second opening

#### Scenario: The sitting stays open

- **WHEN** the start window has closed, every other participant has submitted, and one attempt opened again runs until 10:23:30
- **THEN** the sitting is open until 10:23:30, and no student can open a review before then

#### Scenario: The deadline had passed

- **WHEN** a student's attempt was submitted by its deadline at 10:30 and a teacher opens one of its questions again at 10:31, while another attempt of the sitting still runs
- **THEN** the attempt runs again until 10:32:30 at the earliest with that question alone open, also when others were never finished
