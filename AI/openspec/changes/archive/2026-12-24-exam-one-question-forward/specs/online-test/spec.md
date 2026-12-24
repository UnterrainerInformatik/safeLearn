## ADDED Requirements

### Requirement: An attempt is written one question at a time and only forward

The writing page SHALL show exactly one question of the attempt at a time, in the attempt's order, with its answers. Below the question "Next" SHALL lead on to the following question and close the one shown: its answer SHALL be final from then on. The page SHALL offer no way to a closed question and no way to choose which question comes: no list of questions, no button back, and the browser's own way back SHALL NOT show an earlier question. Until the student goes on they SHALL be able to change the answer of the question shown. This SHALL hold for every online test and every sitting, with no setting to turn it off.

On the last question that is still open the button SHALL read "Submit" and SHALL submit the attempt at once, without a second confirmation. "Next" and "Submit" on a question with no answer chosen SHALL ask once, in the button itself, whether to go on without an answer, and SHALL go on at the second press.

The page SHALL say how far the student is in relation to the questions of this test: how many of its questions are closed, of how many, and how many are put off for later. Beside the figures a progress display SHALL show one mark for each question of the test, in the attempt's order, and SHALL tell apart by more than colour the closed questions, the question shown, the questions put off or opened again that still wait, and the questions not yet shown. A mark SHALL be no control: it SHALL NOT lead to its question. Each state SHALL have a name for assistive technology. Before the test starts the student SHALL read that the questions come one at a time and that there is no way back. When the page shows another question it SHALL put the focus on it and tell assistive technology where the student stands.

#### Scenario: The fourth of twelve

- **WHEN** a student who has closed three questions of a test of twelve looks at the writing page
- **THEN** it shows one question, reads "Question 4 of 12", and offers nothing that leads to a closed question

#### Scenario: The progress display

- **WHEN** a student of a test of six questions has closed the first two, put off the third and is at the fourth
- **THEN** the display shows six marks: two as closed, the third as put off, the fourth as the one shown and two as not yet shown, and a click on a mark does nothing

#### Scenario: No way back

- **WHEN** a student presses "Next" on a question and then the browser's back button
- **THEN** the following question is shown and the closed one is not shown again

#### Scenario: Changing the mind before going on

- **WHEN** a student chooses an answer, then another, and presses "Next"
- **THEN** the second choice is the answer of that question

#### Scenario: Going on without an answer

- **WHEN** a student presses "Next" on a question with no answer chosen
- **THEN** the button asks whether to go on without an answer, and only a second press shows the next question

#### Scenario: The last question

- **WHEN** a student who has chosen an answer presses "Submit" on the last open question
- **THEN** the attempt is submitted at once and the page shows the result

### Requirement: A question can be put off once and comes again at the end

Beside "Next" the page SHALL offer "Later" while another question of the attempt is still open. "Later" SHALL keep the answer chosen so far, leave the question open and show the following one. A question put off SHALL come again after every question not yet shown, in the order in which the questions were put off, with the answer kept for it. A question SHALL be put off only once: when it comes again the page SHALL offer no "Later" for it, and it is closed by "Next" or "Submit" like any other. The attempt SHALL be submitted only by the "Submit" of its last open question or by the deadline, so a question put off cannot be skipped by submitting.

#### Scenario: A hard question

- **WHEN** a student puts off the third of five questions and closes the fourth and the fifth
- **THEN** the third comes again, the page says it was put off, the progress display shows its mark as the one shown with the others closed, and its button reads "Submit" with no "Later" beside it

#### Scenario: Two put off

- **WHEN** a student puts off the second and then the fourth of five questions
- **THEN** after the fifth the second comes again, then the fourth

#### Scenario: An answer kept

- **WHEN** a student chooses an answer and presses "Later"
- **THEN** the question comes again with that answer chosen, and the student can change it

#### Scenario: The only one left

- **WHEN** one question of the attempt is still open
- **THEN** the page offers "Submit" and no "Later"

### Requirement: The server serves the current question only and takes no answer for another

An open attempt SHALL have a current question. While an attempt is open, every response to its student SHALL contain the text and the answers of the current question only, with the counts the page shows; it SHALL contain no text, answer or token of any other question, closed, put off or not yet shown. The server SHALL accept an answer only for the current question and SHALL refuse one for any other, leaving the saved answers as they were. Going on and putting off SHALL be steps the server takes: it saves the answer sent with the step, closes or puts off the current question, makes the following one current, and submits the attempt when the step closes the last open question. It SHALL refuse to put a question off a second time or when no other question is open. A step that names a question other than the current one SHALL NOT move the attempt, so a request sent twice moves it once. The student SHALL NOT be able to submit an attempt while one of its questions is open; the deadline SHALL submit it as before, with the answers saved until then.

#### Scenario: Reading every response

- **WHEN** a student who has closed three questions and put one off inspects the response the page receives for the question shown
- **THEN** it holds that question alone, and nothing of the closed ones, of the one put off or of those to come

#### Scenario: An answer for a closed question

- **WHEN** a student sends a request to save an answer for a question they have closed
- **THEN** it is refused, and that question's answer is what it was

#### Scenario: A question that is not current

- **WHEN** a student sends a request to go on from a question that is not the current one
- **THEN** it is refused, and the attempt stays where it is

#### Scenario: A doubled press

- **WHEN** the request to go on from a question arrives twice
- **THEN** the attempt has moved by one question, not by two

#### Scenario: Putting off twice by hand

- **WHEN** a student sends a request to put off a question that has come again
- **THEN** it is refused

#### Scenario: The deadline in the middle

- **WHEN** the deadline passes while questions are open or put off
- **THEN** the attempt is submitted with the answers saved until then, and a question without one counts as not answered

### Requirement: An attempt is resumed at its current question

Reloading or reopening the page, and opening the attempt in the browser it is bound to after a crash or after a teacher unbound it, SHALL show the current question with the answer saved for it, the counts and the remaining time. It SHALL NOT show the first question again or any closed question.

#### Scenario: Reload at the sixth question

- **WHEN** a student who has closed five questions and chosen an answer of the sixth reloads the page
- **THEN** after "Continue in full screen" the page shows "Question 6 of 12" with that answer chosen

#### Scenario: Another device after unbinding

- **WHEN** a teacher unbinds the browser of a student at their sixth question and the student opens the test on another device
- **THEN** that device shows the sixth question, and nothing of the five closed ones

### Requirement: A teacher's try walks forward like an attempt

A teacher's try of a test SHALL show one question at a time with the same counts, the same "Next" and "Later", the same question before going on without an answer and the same "Submit" on the last open question, and SHALL offer no way back. As before it SHALL save, submit and grade nothing.

#### Scenario: Trying a test of three questions

- **WHEN** a teacher starts the preview of a test of three questions, puts off the first and closes the other two
- **THEN** the first comes again with "Submit", and pressing it ends the preview with nothing submitted

### Requirement: The live view shows how far a writing participant is

In the live view of an online sitting, the status of a participant who is writing SHALL name how many questions of the test they have closed, of how many, in the table and on the cards up to 700 px, and SHALL follow as the participant goes on. The participant's details SHALL also name how many questions they have put off. Neither SHALL be shown for a participant who has not started or has submitted, and neither SHALL appear on the view for the class.

#### Scenario: Three writers

- **WHEN** three participants of a test of twelve questions have closed 1, 6 and 11 questions
- **THEN** their lines read "1/12", "6/12" and "11/12" with their status, and a submitted participant's line shows no such figure

#### Scenario: Staying on one question

- **WHEN** a participant closes no question for five minutes while the others go on
- **THEN** their line keeps its figure while the others' lines count up

### Requirement: A teacher opens a closed question again for one participant

In the live view of an online sitting, the menu of a participant who is writing SHALL offer to open a question again. It SHALL list the questions that participant has closed, last closed first, each by the beginning of its text and whether an answer was saved, and the teacher SHALL choose one. That question SHALL then be open again for that participant only: it SHALL come after the questions not yet shown, like one put off, with the answer saved for it, which the participant can change; it SHALL NOT be put off. The participant's page SHALL say, without a reload, that a question was opened again, and its counts and its progress display SHALL follow, the question's mark turning from closed to waiting. The attempt's deadline SHALL NOT change. A question SHALL be opened again as often as a teacher chooses. The participant's details SHALL list every question opened again, with the time and the teacher.

Only a teacher who may see the sitting's live view SHALL open a question again; a student's request SHALL be refused. A question SHALL NOT be opened again for a participant who has submitted or whose deadline has passed, and the menu SHALL NOT offer it then.

#### Scenario: A slip of the finger

- **WHEN** a student at their fifth question tells the teacher they pressed "Next" on the question about HTTP caching by mistake, and the teacher opens that question again in the student's menu
- **THEN** the student's page says a question was opened again, the figure in the teacher's line goes from "4/12" to "3/12", and the question about HTTP caching comes again after the student's remaining questions with the answer it had

#### Scenario: At the last question

- **WHEN** a teacher opens a question again while the student's page shows "Submit" on their last open question
- **THEN** pressing the button shows the opened question instead of submitting, and the attempt is submitted only after that one is closed

#### Scenario: Only this participant

- **WHEN** a teacher opens a question again for one of two students who both closed it
- **THEN** the other student's attempt is unchanged

#### Scenario: Already submitted

- **WHEN** a teacher opens the menu of a participant who has submitted
- **THEN** it offers no way to open a question again, and a request made by hand is refused

#### Scenario: In the details

- **WHEN** a teacher opens the details of a participant for whom a question was opened again at 10:12
- **THEN** they name the question, 10:12 and the teacher who did it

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

### Requirement: An attempt is written in full screen

An online test SHALL only be started with one button, labelled "Start the test in full screen". The button SHALL put the page into full screen and then start the attempt. There SHALL be no other way to start an attempt, and this SHALL hold for every sitting, with no setting to turn it off. Before the button the student SHALL read that they are to stay in full screen and not switch tabs until they have finished and submitted, as anything else may look suspicious. The teacher SHALL NOT need to announce full screen, and the live view SHALL NOT ask them to.

A resumed attempt SHALL show its questions only after the student has pressed "Continue in full screen". The remaining time SHALL keep running in the meantime, as the server owns the deadline. When the page leaves full screen during an attempt, it SHALL show a bar with a "Back to full screen" button. The bar SHALL NOT cover the questions or prevent answering or submitting.

If the browser refuses full screen, the attempt SHALL start or resume anyway, and the attempt SHALL be flagged as **full screen not available**. A teacher trying their own test SHALL go through the same button, and nothing SHALL be recorded.

Once the attempt has been submitted, by the student or by the server at the deadline, the page SHALL leave full screen by itself and show the result. A page that is not in full screen at that moment SHALL stay as it is.

A teacher's try SHALL end at the Submit of its last question, as a student's attempt does, and when its countdown runs out, without submitting, saving or grading anything. The page SHALL then leave full screen by itself. In place of a result, it SHALL show that the preview has ended and nothing was submitted, or that the time is up, together with a button to start the preview again. Starting it again SHALL show a freshly shuffled preview behind "Start the test in full screen".

#### Scenario: Starting a test

- **WHEN** a student opens the Exams page during an open sitting
- **THEN** the only control for the test reads "Start the test in full screen", with the request to stay in full screen above it
- **AND** pressing it shows the questions in full screen

#### Scenario: Reload during the attempt

- **WHEN** a student reloads the page during an attempt
- **THEN** the page shows "Continue in full screen" instead of the questions, and the remaining time has gone on
- **AND** pressing it shows the question the attempt is at, with the answer saved for it, in full screen

#### Scenario: Leaving full screen

- **WHEN** a writing student presses Esc
- **THEN** a "Back to full screen" bar appears above the questions, the questions can still be answered, and pressing the button returns to full screen

#### Scenario: A browser without full screen

- **WHEN** a student's browser refuses full screen
- **THEN** the attempt starts and the live view flags it as full screen not available

#### Scenario: Submitting leaves full screen

- **WHEN** a student writing in full screen submits the attempt
- **THEN** the page leaves full screen and shows the points and the grade

#### Scenario: The time runs out

- **WHEN** the deadline passes while the student writes in full screen
- **THEN** the page leaves full screen as soon as it shows the result

#### Scenario: Submitting a teacher's try

- **WHEN** a teacher trying their own test in full screen presses Submit on its last question
- **THEN** the page leaves full screen and says the preview has ended and nothing was submitted, with a button to start it again
- **AND** no attempt, answer or result has been recorded

#### Scenario: The time of a teacher's try runs out

- **WHEN** the countdown of a teacher's try reaches zero while the page is in full screen
- **THEN** the page leaves full screen and says the time is up, with a button to start the preview again

#### Scenario: Starting a teacher's try again

- **WHEN** the teacher presses the button to start the preview again
- **THEN** the test is shown behind "Start the test in full screen" with a newly shuffled order and no answer chosen
