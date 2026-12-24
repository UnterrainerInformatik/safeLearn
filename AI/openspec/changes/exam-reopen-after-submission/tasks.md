## 1. The server

- [x] 1.1 Migration `NNN-attempt-reopen-submission.sql` with the next free number: `submitted_before` and `score_before` on `attempt_reopen` (design D4)
- [x] 1.2 Opening again in `exam/attempts.js`: accept a submitted attempt while its sitting is open; in one transaction check the sitting, open the question, clear `submitted_at` and `score`, set the deadline to at least 1.5 minutes per open question, write the record with the earlier submission (design D1 to D4)
- [x] 1.3 The list of closed questions and the route in `exam/routes-live.js` accept a submitted participant of an open sitting and refuse one of a sitting that is over, with an error the page can show
- [x] 1.4 `exam/live.js`: whether opening again is available for the sitting, and the earlier submission in a participant's details
- [x] 1.5 The list of closed questions with title, right, wrong and missing choices and state; every question of a submitted attempt (design D7, D8); no silence from the gap (D9)
- [x] 1.6 Unit tests: submitted at 10:20 and opened at 10:22 runs again with the one question open, every answer kept, the deadline not before 10:23:30, no score; submitting grades anew; the deadline submits the unchanged answers with the same points; two questions give three minutes; an attempt the deadline submitted; a writing attempt with more time keeps its deadline; a sitting that is over is refused, also when the last attempt was submitted in the same moment; a student's request and a teacher of another class are refused; the record holds the earlier time and points

## 2. What follows the attempt's state

- [x] 2.1 The student's list of open tests and its stream show the test again after an opening, and no longer after the second submission
- [x] 2.2 The test's column of the gradebook shows no result while the attempt runs again and the new one afterwards
- [x] 2.3 The sitting stays open while an attempt opened again runs, and the review stays closed for every student until it is over
- [x] 2.4 Walk through every reader of `submitted_at` and `score` (the list of tests, the evaluation, the live view's counts and grade, the view for the class, retakes of a make-up) and add a unit test where one would show a withdrawn result

## 3. The pages

- [x] 3.1 `exam/client/live.js`: the menu entry for a submitted participant while the sitting is open; disabled with its reason when the sitting is over; the row turning back to writing; the details with the earlier submission
- [x] 3.2 The dialog: title, right and wrong choices, tint, hint with the time a submitted participant gets (design D7)
- [x] 3.3 `exam/client/attempt.js`: the note on the list of open tests that a question was opened again
- [x] 3.4 i18n in `en.json` and `de.json`: the note, the reason in the menu, the lines of the details

## 4. Checks in the browser

- [x] 4.1 A student submits, the teacher opens a question again: the student's Exams page shows the test without a reload, "Continue in full screen" leads to that one question with its earlier answer and "Submit", the progress display shows the others as closed
- [x] 4.2 Submitting again shows the new result; the teacher's line turns from green to writing and back, and the details name the first submission
- [x] 4.3 One writing and one submitted participant both have the entry; a sitting that is over shows it disabled with the reason
- [x] 4.4 The student does not come back: after the deadline the result is the earlier one (clock moved)
- [x] 4.5 The gradebook's column while the attempt runs again and afterwards; no review can be opened meanwhile

## 5. Verification and records

- [x] 5.1 Shots of the menu with the entry available and disabled, of the dialog with its three tints, of the details and of the student's list with the note, at 1440 and 390 px, light and dark; show them to Gerald with the points under "Assumptions"
- [x] 5.2 Run the unit group and the exam browser groups that touch attempts, the live view and the gradebook; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [x] 5.3 Update `docs-exam-module.md` and `AI/architecture.md`
