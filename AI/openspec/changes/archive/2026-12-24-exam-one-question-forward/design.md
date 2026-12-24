## Context

See proposal.md for the motivation. How an attempt works today:

- Starting an attempt writes its permutation: `attempt_question (attempt_id, position, test_question_id)` and a token per answer in `attempt_token`. `writingView(db, row)` in `exam/attempts.js` sends all questions in that order with their answers, tokens and the tokens chosen.
- `PUT /exam/api/attempts/:id/questions/:n` (`saveAnswer`) replaces the answer of any question `n` while the attempt is open; `POST /exam/api/attempts/:id/submit` submits. The deadline is the server's: a sweep finalizes due attempts with what is saved.
- `exam/client/attempt.js` draws every question as a field, saves each change at once, and arms Submit with a second press. It sends a heartbeat every few seconds (`POST …/beat`). A teacher's try (`previewView`, `preview: 1`) uses the same page with all questions and sends nothing.
- An attempt is bound to one browser by a cookie; a reload resumes it behind "Continue in full screen".
- The live view's participant (`exam/live.js`) carries `status`, `remainingMs`, `questionCount` and the running grade; its routes (`exam/routes-live.js`) are a teacher's and check that the teacher may see the sitting. The row's menu holds Details, Unbind browser, Note and, for an admin, Delete attempt. `get_sitting_state` serves the same data to a teacher's LLM.
- Online tests hold no free-text question (`online-test`), so every answer is a set of tokens.

Gerald decided on 2026-12-23: one question, the per-student order as today, "Next" only forward, the last "Next" submits, the progress relative to this test's questions. On 2026-12-24 he added: no second confirmation before submitting (with no way back it protects nothing), "answer later", and a teacher opening single questions again for single students in the live view. The remaining points are decided here and listed under "Assumptions". The source entry asks for an explore with `impeccable` first; the look of the page is therefore the first task group, and nothing in the specs depends on it.

## Goals / Non-Goals

**Goals:**

- The rule holds against a reload, the developer tools and a second device: what the server never sends and never accepts cannot be gone back to.
- A press sent twice, a slow network and a reload in the middle of a step leave the attempt at a defined question.
- "Later" and opening again use one mechanism: an open question that waits at the end.
- Grading, the review, the deadline, full screen and the signals stay untouched.

**Non-Goals:**

- A time limit per question. A question left open for long stays copyable; the live view shows who stands still, and the total time bounds it.
- A setting per test or per sitting.
- Opening a question again after the attempt was submitted, or opening an attempt again. That would undo a result and belongs to `exam-record-maintenance`.
- Opening questions again for a whole sitting at once, or through an MCP tool: it is a teacher's move in the room, with the student beside them.
- One question at a time in the review, in the teacher's question lists or in offline tests.

## Decisions

**D1 - Each question of an attempt has a state and a place in the queue.** A migration adds to `attempt_question`: `closed_at TEXT` (null while open), `deferred INTEGER NOT NULL DEFAULT 0` (put off once already) and `queue INTEGER NOT NULL` (filled with `position`). The current question is the open one with the smallest `queue`; no pointer is stored on the attempt, so there is nothing that could disagree with the rows. Putting off and opening again both set `queue` to the attempt's highest plus one. Alternative: a pointer `attempt.position` as first proposed. Rejected: with questions that come again, a pointer needs the per-question state anyway and then says the same thing twice.

**D2 - `writingView` sends one question.** `{ attempt, name, language, remainingMs, count, closed, later, progress, question: { n, type, text, answers, chosen, cameAgain, canDefer } }` in place of `questions`. `progress` is one state per question in the attempt's order: `closed`, `current`, `waiting` (put off or opened again, still open) or `open` (not yet shown); it says nothing a student does not know of their own attempt. `n` stays the question's position, the name the routes use; the page shows `closed + 1` of `count`. `later` is the number of open questions waiting behind the current one that were put off or opened again; `canDefer` is false for a question that was put off, for one opened again and for the only open one. Nothing of any other question is sent, also not the student's own earlier answers: a second device would be a way to carry them. Alternative: send all and hide them in the page. Rejected: that is what a reload or the developer tools undo.

**D3 - One route takes a step.** `POST /exam/api/attempts/:id/next` with `{ n, tokens, later }`. In one transaction it checks that `n` is the current question, saves `tokens` as `saveAnswer` does (empty is allowed), then closes the question, or with `later: true` puts it off (refused with 409 when `canDefer` is false). When no open question is left it submits and answers with the result, otherwise with the new `writingView`. A request whose `n` is closed, or was just put off, and is not current is answered with the current view and moves nothing (the doubled press); an `n` that is open and not current, or no question of the attempt, is refused. Alternative: let the client save, then advance without a body. Rejected: a save still in flight when the button is pressed could arrive after the step and be refused, and the answer would be lost.

**D4 - Saving stays, for the current question only.** `PUT …/questions/:n` keeps saving every change as it is made, so the deadline and a crash find the last choice; for an `n` other than the current question it answers 409 (`exam.errors.attempts.notCurrent`) and changes nothing. The student's `POST …/submit` route is removed: submitting is the step that closes the last open question. `submitAttempt` stays for that step, for the sweep and for the teacher's actions.

**D5 - The page holds one question and replaces it.** `writingPage` draws the head (name, countdown, "Question n of count", "k for later" while there are some, and the progress display: one mark per question from `progress`, the waiting ones with a sign of their own and not by colour alone, as a list with a name per state and no control in it; with many questions the marks shrink and wrap, they are never cut), one `questionField` and the buttons. After a step it swaps the field for the answer's question, moves the focus to its heading and announces the counts through the status line. No history entry is written, so the browser's back button leaves the question where it is. While a step is in flight the buttons are disabled.

**D6 - The buttons.** "Next", or "Submit" when `later` is 0 and no other question is open (the server says so with the view), goes on at once with an answer chosen. Without one, the first press arms it ("Go on without an answer?" / "Submit without an answer?"), and choosing an answer disarms it. "Later" stands beside it while `canDefer` is true and never asks. Submit has no second confirmation. Alternative: forbid going on without an answer. Rejected: it forces a guess where a student may leave a question blank today.

**D7 - A question is put off once.** When it comes again it shows a mark ("put off" / "opened again") and no "Later". Alternative: as often as the student likes. Rejected: a student could cycle through the questions they put off and so go back and forth among them, which is the free order this change removes.

**D8 - Opening again is a teacher's write on one row.** `GET /exam/api/sittings/:id/participants/:username/closed` lists the participant's closed questions, last closed first, with the beginning of the text and whether an answer is saved. `POST …/reopen` with the question clears `closed_at`, sets `queue` to the end and writes `attempt_reopen (attempt_id, test_question_id, by, at)`. Both stand with the live routes behind `requireTeacher` and the check of the sitting; both refuse an attempt that is submitted or past its deadline. The opened question keeps `deferred = 1` semantics for the page (`canDefer` false, mark "opened again"). It comes at the end, not next: the student is in the middle of another question, and the queue has one rule. Alternative: show it at once. Rejected: it would take the current question from under the student's hands.

**D9 - The student's page learns of it through the heartbeat.** The answer of `POST …/beat` gains `later`, `progress` and whether the current question is the last open one. The page updates the counts and its button ("Submit" turns into "Next"), and says once that a question was opened again. A step taken before the next beat is still right: the server decides what follows, so a "Submit" pressed in that moment shows the opened question instead of submitting. Alternative: a stream event. Rejected: the beat is already there, at a few seconds.

**D10 - The try walks through what it already has.** `previewView` keeps sending all questions to the teacher, who may see them; the page keeps them in memory and runs the same queue there, sending nothing.

**D11 - The live view reads the rows.** The participant of `exam/live.js` gains `closed` and `later` while writing; a step and an opening notify the sitting like a saved answer does. The status cell and the card show "4/12"; Details name the questions put off and list what was opened again. The menu's entry "Open a question again" opens a dialog of the module's kind (`exam-ui-conventions`) with the list of D8. `get_sitting_state` serves the same participant object and so carries the counts; it gets no way to open a question.

**D12 - Attempts open at the time of the update start at the first question.** `queue` is filled with `position` and nothing is closed; their saved answers stay and are shown as they walk forward. An update is not made during a sitting.

**D13 - Wording.** "Question {n} of {count}" / "Frage {n} von {count}", "{k} for later" / "{k} für später", "Next" / "Weiter", "Later" / "Später", "Submit" / "Abgeben", "Go on without an answer?" / "Ohne Antwort weiter?", "Submit without an answer?" / "Ohne Antwort abgeben?", "A question was opened again for you." / "Eine Frage wurde für dich wieder geöffnet.", the menu entry "Open a question again" / "Frage wieder öffnen". The start text before the test gains one sentence: one question at a time, no way back, "Later" once per question.

## Assumptions

Decided by Claude on 2026-12-24 from the points the source entry leaves open; to be confirmed by Gerald before the apply:

- "Next" and "Submit" without an answer ask once in the button (D6). This is the only question the page asks.
- A question is put off once; "Later" keeps the answer chosen so far (D7).
- The progress display is one mark per question in the student's own order, not clickable; a question opened again by a teacher is marked like one put off (D2, D5).
- A question opened again comes at the end of the participant's questions, not at once, and cannot be put off (D8).
- Opening again works only while the attempt is still written, not after submission (Non-Goals).
- The teacher finds the question by the beginning of its text among those the participant closed, last closed first (D8).
- The figure in the live view is the number of closed questions, "4/12" (D11).
- No time per question; it holds for every online test without a setting.
- A student cannot submit while a question is open; the old submit route goes (D4).
- Closed questions are not shown or sent again, also not to the student who answered them (D2).
- Attempts open during the update start at question 1 (D12).

## Risks / Trade-offs

- [A student presses "Next" by mistake] → the teacher opens the question again (D8); an empty question asks first, and the start text says there is no way back.
- ["Later" is a small way to wait for a neighbour's answer] → once per question (D7), and the question comes back only at the end; accepted by Gerald for the relief it gives on hard questions.
- [Opening again is a way to favour a student] → kept with time and teacher and shown in the details (D8).
- [A step lost on a bad network leaves page and server apart] → the answer of every step is the server's current view, a repeat is harmless (D3), and a reload always shows the server's question.
- [The page's "Submit" is stale for some seconds after a question was opened again] → the server decides at the step (D9).
- [The existing browser checks answer in any order and press Submit] → one helper that answers and goes on replaces them; task 6.1.
- [Other clients of the old payload] → the writing page is the only one; the review and the teacher pages read other routes.

## Migration Plan

One migration with the next free number (`reader-course-colours` adds one too: whichever is applied second takes the later number). Deploy outside a sitting. Rollback is a revert; the columns and the table can stay.
