## 1. The look of the page

- [ ] 1.1 Shape the writing page with `impeccable`: one question, the count with its bar, the button's states ("Next", "Go on without an answer?", "Submit", its confirmation), the countdown and the full-screen bar, at 1440, 820 and 390 px, light and dark, in the module's own values (`exam-ui-conventions`)
- [ ] 1.2 Show the result to Gerald together with the points under "Assumptions" of design.md, and go on when he agrees

## 2. The server

- [ ] 2.1 Migration `NNN-attempt-position.sql` with the next free number: `attempt.position` (design D1)
- [ ] 2.2 `writingView`: `count` and the one `question` at the attempt's place, nothing of any other question (design D2)
- [ ] 2.3 The step in `exam/attempts.js`: checks `n`, saves the tokens, raises the place or submits at the last question, in one transaction; the question just left answers the current view, any other `n` is refused (design D3)
- [ ] 2.4 `saveAnswer`: refuse a question other than the current one with `exam.errors.attempts.questionLeft` (design D4)
- [ ] 2.5 `exam/routes-attempts.js`: `POST /api/attempts/:id/next`; remove the student's `POST /api/attempts/:id/submit`
- [ ] 2.6 `exam/live.js`: `question` of a writing participant; a step notifies the sitting (design D8)
- [ ] 2.7 Unit tests: the view holds one question and no token of another; a step saves and moves; the doubled step moves once; a step from a question further on and a save for a question left are refused and change nothing; the last step submits and grades as before; an empty answer is accepted; the deadline in the middle submits what is saved; an attempt created before the migration starts at the first question with its answers; a retake's new attempt starts at the first question
- [ ] 2.8 Unit tests of the live view and of `get_sitting_state`: the question while writing, none before the start and after submission

## 3. The writing page

- [ ] 3.1 `exam/client/attempt.js`: draw one question with the count and the bar from the new view; swap it after a step, move the focus to it and announce the count; no history entry (design D5)
- [ ] 3.2 The button: "Next" with an answer, armed without one and disarmed by choosing, "Submit" with its confirmation on the last question, disabled while a step is in flight (design D6)
- [ ] 3.3 A refused step or save shows the server's current question, never an error that leaves the page between two questions; the deadline and a submission by the server end the page as today
- [ ] 3.4 The try: step through the questions of `previewView` in memory with the same code, end at the confirmed "Submit" and at the deadline as today (design D7)
- [ ] 3.5 The start text before the test: one question at a time, no way back
- [ ] 3.6 i18n in `en.json` and `de.json` (design D10); `css/exam.css` after task 1

## 4. The live view

- [ ] 4.1 `exam/client/live.js`: "4/12" with the status of a writing participant in the table and on the cards, in the tooltip's words; nothing on the view for the class
- [ ] 4.2 The help behind the table's help control names the figure

## 5. Checks in the browser

- [ ] 5.1 A helper of the harness that answers the question shown and goes on; replace the places where the attempt suite of `test/exam.test.js` fills all questions and presses Submit
- [ ] 5.2 One question with "Question n of count"; "Next" shows the following; the browser's back button and a reload show the current question, with the saved answer after the gate
- [ ] 5.3 No response of an attempt holds a question further on or one that was left (every response of the page collected); a hand-made request for a question left and for one further on is refused
- [ ] 5.4 Going on without an answer asks once; choosing an answer takes the question back; the last question submits after its confirmation and shows the result
- [ ] 5.5 Focus and the announcement after a step; the page worked by keyboard alone
- [ ] 5.6 The teacher's try: three questions forward, the end without anything submitted, the try started again
- [ ] 5.7 The live view counts a participant up as they go on and shows no question after they submit
- [ ] 5.8 Full screen, the focus log and the heartbeat still pass their checks with the new page; adapt `test/coverage-map.json`

## 6. Verification and records

- [ ] 6.1 Shots of the page at a question in the middle, armed without an answer, at the last question and of the live view, at 1440 and 390 px, light and dark, in Chromium and Firefox
- [ ] 6.2 Run the unit group and the exam browser groups that touch attempts and the live view; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [ ] 6.3 Update `docs-exam-module.md`, `docs-mcp.md` where it describes `get_sitting_state`, and `AI/architecture.md`
