Source: AI/open-proposals.md ("Testseite der Schüler: immer nur eine Frage, nur vorwärts", Gerald, 2026-12-23)

## Why

The writing page shows all questions of an online test at once, and a student may answer them in any order and come back to each until they submit. A student can therefore leave a question open on the screen, say nothing, and wait until the neighbour has copied it or has shown theirs; nothing on the page or in the live view tells this apart from thinking.

## What Changes

- **BREAKING** for students: the writing page shows one question at a time, in the attempt's own shuffled order as today. "Next" closes the question and leads to the following one; there is no way back to a closed question.
- The button of the last open question reads "Submit" and submits the test at once. The second confirmation Submit asks for today goes: with no way back there is nothing left to look over. There is no separate Submit beside the questions any more.
- "Next" or "Submit" on a question without an answer asks once before it goes on.
- "Later" puts a question off, once: it comes again after the questions not yet shown, with the answer chosen so far.
- The page says how far the student is, in relation to the questions of this test ("Question 4 of 12", and how many are put off).
- The server enforces it: it gives out the current question only, takes an answer only for that question, and resumes an attempt at the question it stands at after a reload, a crash or from another browser.
- In the live view a teacher opens a closed question again for one writing participant, for a slip of the finger: it comes again at the end of that participant's questions. What was opened again, when and by whom is kept and shown in the participant's details.
- The live view shows how many questions each writing participant has closed.
- A teacher's try of a test walks forward the same way.
- It holds for every online test; there is no setting per test.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `online-test`: an attempt is written one question at a time and only forward, with one "Later" per question; the server serves and accepts the current question only; the last step submits without a second confirmation, also in a teacher's try; the live view says how far a writing participant is and lets a teacher open a closed question again.

## Impact

- Module, server: `exam/attempts.js` (`writingView`, `saveAnswer`, a step forward that saves, advances and submits at the end), `exam/routes-attempts.js` (a route for the step; the student's submit route goes), `exam/live.js` and `exam/routes-live.js` (how far a participant is, opening a question again), one migration (the state of an attempt's questions, the record of what was opened again).
- Module, client: `exam/client/attempt.js` (one question, progress, the button's two states, the try), `exam/client/live.js` (the figure in a participant's line, the menu entry with its dialog, the details), `css/exam.css`.
- i18n: `en.json`, `de.json`.
- Checks: the unit tests of the attempt and of the live view (`test/exam-tests.test.js`, `test/mcp-tools.test.js`), the attempt suite of `test/exam.test.js`, which answers questions in any order and submits with one button today.
- MCP: `get_sitting_state` gives what the live view gives; no tool changes its arguments.
- Docs: `docs-exam-module.md`, `AI/architecture.md`.
- Not touched: grading, the review after the sitting, the deadline and its automatic submission, full screen, the focus log and the heartbeat, offline tests.
