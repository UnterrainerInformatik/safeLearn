## ADDED Requirements

### Requirement: An attempt is written one question at a time and only forward

The writing page SHALL show exactly one question of the attempt at a time, in the attempt's order, with its answers, and SHALL say which question of how many of this test it is. Below the question one button SHALL lead on: "Next" to the following question, and on the last question "Submit", which submits the attempt. The page SHALL offer no way to a question that was left and no way to a question further on: no list of questions, no button back, and the browser's own way back SHALL NOT show an earlier question. Until the student goes on they SHALL be able to change the answer of the question shown. This SHALL hold for every online test and every sitting, with no setting to turn it off.

A question SHALL be left without an answer only after the student has confirmed it: the first press of "Next" on a question with no answer chosen SHALL ask, in the button itself, whether to go on without an answer, and the second SHALL go on. "Submit" on the last question SHALL always ask for a second confirmation, as submitting did before, and SHALL say so as well when that question has no answer.

When the page shows the next question it SHALL put the focus on it and tell assistive technology which question of how many it is.

#### Scenario: The fourth of twelve

- **WHEN** a student who has left three questions of a test of twelve looks at the writing page
- **THEN** it shows one question, reads "Question 4 of 12", and offers "Next" and nothing that leads to another question

#### Scenario: No way back

- **WHEN** a student presses "Next" on question 4 and then the browser's back button
- **THEN** question 5 is shown and question 4 is not shown again

#### Scenario: Changing the mind before going on

- **WHEN** a student chooses an answer of question 4, then another, and presses "Next"
- **THEN** the second choice is the answer of question 4

#### Scenario: Going on without an answer

- **WHEN** a student presses "Next" on a question with no answer chosen
- **THEN** the button asks whether to go on without an answer, and only a second press shows the next question

#### Scenario: The last question

- **WHEN** a student presses "Submit" on question 12 of 12 and confirms
- **THEN** the attempt is submitted and the page shows the result

### Requirement: The server serves the current question only and takes no answer for another

An attempt SHALL have a current question, the first when it starts. While an attempt is open, every response to its student SHALL contain the text and the answers of the current question only, and the number of questions of the test; it SHALL contain no text, answer or token of a question further on or of a question that was left. The server SHALL accept an answer only for the current question and SHALL refuse one for any other, leaving the saved answers as they were. Going on SHALL be a step the server takes: it saves the answer sent with it, makes the following question the current one, and at the last question submits the attempt. A step that names a question other than the current one SHALL NOT move the attempt, so a request sent twice moves it once. The student SHALL NOT be able to submit an attempt before its last question other than by going on through its questions; the deadline SHALL submit it as before, with the answers saved until then.

#### Scenario: Reading every response

- **WHEN** a student at question 4 of 12 inspects every response the writing page received since the attempt started
- **THEN** they find the texts of questions 1 to 4 and of no other, and no response after going on from question 3 holds question 3

#### Scenario: An answer for a question that was left

- **WHEN** a student at question 5 sends a request to save an answer for question 2
- **THEN** it is refused, and the answer of question 2 is what it was

#### Scenario: A question further on

- **WHEN** a student at question 5 sends a request to go on from question 9
- **THEN** it is refused, and the attempt stays at question 5

#### Scenario: A doubled press

- **WHEN** the request to go on from question 5 arrives twice
- **THEN** the attempt is at question 6, not at question 7

#### Scenario: The deadline in the middle

- **WHEN** the deadline passes while a student is at question 7 of 12
- **THEN** the attempt is submitted with the answers of questions 1 to 7 as saved, and questions 8 to 12 count as not answered

### Requirement: An attempt is resumed at its current question

Reloading or reopening the page, and opening the attempt in the browser it is bound to after a crash or after a teacher unbound it, SHALL show the current question with the answer saved for it and the remaining time. It SHALL NOT show the first question again or any question that was left.

#### Scenario: Reload at question 6

- **WHEN** a student who chose an answer of question 6 reloads the page
- **THEN** after "Continue in full screen" the page shows question 6 of 12 with that answer chosen

#### Scenario: Another device after unbinding

- **WHEN** a teacher unbinds the browser of a student at question 6 and the student opens the test on another device
- **THEN** that device shows question 6, and nothing of questions 1 to 5

### Requirement: A teacher's try walks forward like an attempt

A teacher's try of a test SHALL show one question at a time with the same count, the same "Next", the same question before going on without an answer and the same confirmed "Submit" on the last question, and SHALL offer no way back. As before it SHALL save, submit and grade nothing.

#### Scenario: Trying a test of three questions

- **WHEN** a teacher starts the preview of a test of three questions and presses "Next" twice with an answer chosen each time
- **THEN** the page shows "Question 3 of 3" with "Submit", and confirming it ends the preview with nothing submitted

### Requirement: The live view shows the question a writing participant is at

In the live view of an online sitting, the status of a participant who is writing SHALL name the question they are at and the number of questions of the test, in the table and on the cards up to 700 px, and SHALL follow as the participant goes on. It SHALL NOT be shown for a participant who has not started or has submitted, and SHALL NOT appear on the view for the class.

#### Scenario: Three writers

- **WHEN** three participants of a test of twelve questions are at questions 2, 7 and 12
- **THEN** their lines read "2/12", "7/12" and "12/12" with their status, and a submitted participant's line shows no question

#### Scenario: Staying on one question

- **WHEN** a participant stays at question 4 for five minutes while the others go on
- **THEN** their line keeps reading "4/12" while the others' lines count up

## MODIFIED Requirements

### Requirement: Questions and answers are shuffled per student, and nothing on the client reveals correctness

The order of questions and the order of answers within each question SHALL be shuffled per attempt on the server. The client SHALL receive the question text and the answer texts in that order, one question at a time as the attempt reaches it, each answer identified by a random token valid for this attempt only. No response to a student SHALL contain correct flags, the original answer order, or anything from which either can be derived while the sitting of their attempt is open, before or after their submission. The one exception is the student's own review of their submitted attempt once its sitting is over (`exam-attempt-review`). The text stating how many answers are correct SHALL be preserved.

#### Scenario: Two neighbours

- **WHEN** two students write the same test
- **THEN** they see the questions in different orders with high probability, and the same answer carries different tokens for each

#### Scenario: Reading the page

- **WHEN** a student inspects every response the writing page received
- **THEN** none contains which answer is correct

#### Scenario: Submitted early

- **WHEN** a student has submitted while the sitting's window is still open and inspects every response they receive
- **THEN** none contains which answer is correct
