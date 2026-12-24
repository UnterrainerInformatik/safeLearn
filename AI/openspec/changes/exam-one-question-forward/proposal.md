Source: AI/open-proposals.md ("Testseite der Schüler: immer nur eine Frage, nur vorwärts", Gerald, 2026-12-23)

## Why

The writing page shows all questions of an online test at once, and a student may answer them in any order and come back to each until they submit. A student can therefore leave a question open on the screen, say nothing, and wait until the neighbour has copied it or has shown theirs; nothing on the page or in the live view tells this apart from thinking.

## What Changes

- **BREAKING** for students: the writing page shows one question at a time, in the attempt's own shuffled order as today. "Next" leads to the following question, and there is no way back to a question that was left.
- The last question's button submits the test, after the second confirmation Submit asks for today. There is no separate Submit beside the questions any more.
- The page says where the student stands, in relation to the questions of this test ("Question 4 of 12").
- The server enforces it: it gives out the current question only, takes an answer only for that question, and resumes an attempt at the question it stands at after a reload, a crash or from another browser.
- "Next" on a question without an answer is allowed and asks once before it goes on.
- A teacher's try of a test walks forward the same way.
- The live view shows at which question each writing participant stands.
- It holds for every online test; there is no setting per test.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `online-test`: an attempt is written one question at a time and only forward; the server serves and accepts the current question only; the last step submits; the live view names a writing participant's question.

## Impact

- Module, server: `exam/attempts.js` (`writingView`, `saveAnswer`, a step forward that saves, advances and submits at the end), `exam/routes-attempts.js` (a route for the step; the student's submit route goes), `exam/live.js` (the question of a writing participant), one migration (the attempt's place).
- Module, client: `exam/client/attempt.js` (one question, progress, the button's two states, the try), `exam/client/live.js` (the question in a participant's line), `css/exam.css`.
- i18n: `en.json`, `de.json`.
- Checks: the unit tests of the attempt and of the live view (`test/exam-tests.test.js`, `test/mcp-tools.test.js`), the attempt suite of `test/exam.test.js`, which answers questions in any order and submits with one button today.
- MCP: `get_sitting_state` gives what the live view gives; no tool changes its arguments.
- Docs: `docs-exam-module.md`, `AI/architecture.md`.
- Not touched: grading, the review after the sitting, the deadline and its automatic submission, full screen, the focus log and the heartbeat, offline tests.
