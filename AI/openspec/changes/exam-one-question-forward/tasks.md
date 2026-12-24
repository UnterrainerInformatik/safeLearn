## 1. The look of the page

- [ ] 1.1 Shape the writing page with `impeccable`: one question, the count with "k for later", the progress display with one mark per question in its four states (also with 40 questions and at 390 px), the buttons ("Next", "Later", "Submit", armed without an answer), the mark of a question that came again, the notice that one was opened again, the countdown and the full-screen bar, at 1440, 820 and 390 px, light and dark, in the module's own values (`exam-ui-conventions`)
- [ ] 1.2 Shape the live view's dialog "Open a question again" and the figure in a participant's line and card
- [ ] 1.3 Show both to Gerald together with the points under "Assumptions" of design.md, and go on when he agrees

## 2. The server: one question, forward

- [ ] 2.1 Migration `NNN-attempt-question-state.sql` with the next free number: `closed_at`, `deferred` and `queue` on `attempt_question`, `queue` filled with `position`; the table `attempt_reopen` (design D1, D8)
- [ ] 2.2 The current question of an attempt as one query; `writingView` with `count`, `closed`, `later`, `progress` and the one `question` with `cameAgain` and `canDefer`, nothing of any other question (design D2)
- [ ] 2.3 The step in `exam/attempts.js`: checks `n`, saves the tokens, closes or puts off, submits when no question is open, in one transaction; a repeated step answers the current view, a wrong `n` and a second putting off are refused (design D3, D7)
- [ ] 2.4 `saveAnswer`: refuse a question other than the current one with `exam.errors.attempts.notCurrent` (design D4)
- [ ] 2.5 `exam/routes-attempts.js`: `POST /api/attempts/:id/next`; remove the student's `POST /api/attempts/:id/submit`; the answer of the beat carries `later`, `progress` and whether the current question is the last open one (design D9)
- [ ] 2.6 Unit tests: the view holds one question and no token of another; a step saves and moves; the doubled step moves once; a step from a question that is not current and a save for a closed one are refused and change nothing; the last step submits and grades as before; an empty answer is accepted; the deadline in the middle submits what is saved; an attempt from before the migration starts at the first question with its answers; a retake's new attempt starts at the first question
- [ ] 2.7 Unit tests of putting off: the question comes after those not yet shown, two in the order they were put off, the chosen answer kept, no second putting off, none for the only open question, no submission while one waits

## 3. The server: opening again

- [ ] 3.1 The list of a participant's closed questions, last closed first, with the beginning of the text and whether an answer is saved; opening one again: `closed_at` cleared, at the end of the queue, a row in `attempt_reopen` (design D8)
- [ ] 3.2 `exam/routes-live.js`: the two routes behind `requireTeacher` and the check of the sitting; refuse a submitted attempt, one past its deadline, a question that is not closed and a question of another attempt
- [ ] 3.3 `exam/live.js`: `closed` and `later` of a writing participant, what was opened again in the details; a step and an opening notify the sitting (design D11)
- [ ] 3.4 Unit tests: only the chosen participant's attempt changes; the question comes at the end with its answer and cannot be put off; opened while the student is at the last open question, the step shows it instead of submitting; opening twice; a student's request and a teacher of another class are refused; submitted and past the deadline are refused; the record holds time and teacher; `get_sitting_state` carries the counts

## 4. The writing page

- [ ] 4.1 `exam/client/attempt.js`: draw one question with the counts and the progress display from the new view, each mark with its state's name and none of them a control; swap it after a step, move the focus to it and announce the counts; no history entry (design D5)
- [ ] 4.2 The buttons: "Next" or "Submit" at once with an answer, armed without one and disarmed by choosing; "Later" while `canDefer`; no second confirmation; disabled while a step is in flight (design D6)
- [ ] 4.3 The mark of a question that was put off or opened again; from the beat's answer the counts, the button's word and, once, the notice that a question was opened again (design D9)
- [ ] 4.4 A refused step or save shows the server's current question, never an error that leaves the page between two questions; the deadline and a submission by the server end the page as today
- [ ] 4.5 The try: the same queue over the questions of `previewView` in memory, ended by "Submit" on its last open question and by the deadline as today, without a second confirmation (design D10)
- [ ] 4.6 The start text before the test: one question at a time, no way back, "Later" once per question
- [ ] 4.7 i18n in `en.json` and `de.json` (design D13), `exam.attempt.confirmSubmit` removed; `css/exam.css` after task 1

## 5. The live view

- [ ] 5.1 `exam/client/live.js`: "4/12" with the status of a writing participant in the table and on the cards, with its tooltip; nothing on the view for the class
- [ ] 5.2 The menu entry "Open a question again" for a writing participant, its dialog with the list of closed questions, and the row following after the choice
- [ ] 5.3 Details: the questions put off and every question opened again with time and teacher; the help behind the table's help control names the figure and the entry

## 6. Checks in the browser

- [ ] 6.1 A helper of the harness that answers the question shown and goes on; replace the places where the attempt suite of `test/exam.test.js` fills all questions and presses Submit twice
- [ ] 6.2 One question with "Question n of count"; "Next" shows the following; the browser's back button and a reload show the current question, with the saved answer after the gate
- [ ] 6.3 No response of an attempt holds another question than the current one (every response of the page collected); hand-made requests for a closed question, for one not yet shown and for a second putting off are refused
- [ ] 6.4 Going on without an answer asks once; choosing an answer takes the question back; "Submit" on the last open question submits at once and shows the result
- [ ] 6.5 "Later": the question comes again at the end with its answer, marked, without "Later"; the count "for later"; no "Later" on the only open question; the progress display shows closed, shown, waiting and not yet shown by more than colour, follows every step, and a click on a mark does nothing
- [ ] 6.6 A teacher opens a question again from the live view: the dialog lists the closed questions, the student's page says so without a reload and its "Submit" turns into "Next", the question comes at the end, the teacher's figure goes down by one and the details name it; nothing is offered for a submitted participant
- [ ] 6.7 Focus and the announcement after a step; the page worked by keyboard alone; the dialog by keyboard
- [ ] 6.8 The teacher's try: a question put off, the others closed, the end at "Submit" without anything submitted, the try started again
- [ ] 6.9 Full screen, the focus log and the heartbeat still pass their checks with the new page; adapt `test/coverage-map.json`

## 7. Verification and records

- [ ] 7.1 Shots of the page at a question in the middle, armed without an answer, with a question that came again, at the last question, and of the live view with its dialog, at 1440 and 390 px, light and dark, in Chromium and Firefox
- [ ] 7.2 Run the unit group and the exam browser groups that touch attempts and the live view; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [ ] 7.3 Update `docs-exam-module.md`, `docs-mcp.md` where it describes `get_sitting_state`, and `AI/architecture.md`
