## Context

See proposal.md for the motivation. How an attempt works today:

- Starting an attempt writes its permutation: `attempt_question (attempt_id, position, test_question_id)` and a token per answer in `attempt_token`. `writingView(db, row)` in `exam/attempts.js` sends all questions in that order with their answers, tokens and the tokens chosen.
- `PUT /exam/api/attempts/:id/questions/:n` (`saveAnswer`) replaces the answer of any question `n` while the attempt is open; `POST /exam/api/attempts/:id/submit` submits. The deadline is the server's: a sweep finalizes due attempts with what is saved.
- `exam/client/attempt.js` draws every question as a field, saves each change at once, and arms Submit with a second press. A teacher's try (`previewView`, `preview: 1`) uses the same page with all questions and sends nothing.
- An attempt is bound to one browser by a cookie; a reload resumes it behind "Continue in full screen".
- The live view's participant (`exam/live.js`) carries `status`, `remainingMs`, `questionCount` and the running grade; `get_sitting_state` serves the same data to a teacher's LLM.
- Online tests hold no free-text question (`online-test`), so every answer is a set of tokens.

Gerald decided on 2026-12-23: one question, the per-student order as today, "Next" only forward, the last "Next" submits, the progress relative to this test's questions. He left a list of points "to clear in an explore"; this design decides them and lists them under "Assumptions" for him to confirm before the apply. The source entry asks for an explore with `impeccable` first; the look of the page is therefore the first task group, and nothing in the specs depends on it.

## Goals / Non-Goals

**Goals:**

- The rule holds against a reload, the developer tools and a second device: what the server never sends and never accepts cannot be gone back to.
- A press sent twice, a slow network and a reload in the middle of a step leave the attempt at a defined question.
- Grading, the review, the deadline, full screen and the signals stay untouched.

**Non-Goals:**

- A time limit per question. A question left open for long stays copyable; the live view shows who stays where, and the total time bounds it.
- A setting per test or per sitting.
- One question at a time in the review, in the teacher's question lists or in offline tests.
- A new MCP tool or argument.

## Decisions

**D1 - The attempt keeps its place.** A migration adds `attempt.position INTEGER NOT NULL DEFAULT 0`: the index into `attempt_question` of the current question. Nothing else is stored; which questions were left follows from it. Alternative: a timestamp per question. Rejected for now: it would be the base of a time per question, which is a non-goal, and can be added without touching this.

**D2 - `writingView` sends one question.** `{ attempt, name, language, remainingMs, count, question: { n, type, text, answers, chosen } }` in place of `questions`. The queries read only the row at `position`. Answers of questions that were left are not sent back either: the page has no use for them, and a student's own earlier choice on a second device would be a way to carry answers. Alternative: send all and hide them in the page. Rejected: that is what a reload or the developer tools undo.

**D3 - One route goes on.** `POST /exam/api/attempts/:id/next` with `{ n, tokens }`. In one transaction it checks that `n` is the current question, saves `tokens` as `saveAnswer` does (empty is allowed), and raises `position`; at the last question it submits instead and answers with the result. It answers with the new `writingView`. A request whose `n` is the question just left is answered with the current view and moves nothing (the doubled press); any other `n` is refused with 409. Alternative: let the client save, then advance without a body. Rejected: a save still in flight when "Next" is pressed could arrive after the step and be refused, and the answer would be lost.

**D4 - Saving stays, for the current question only.** `PUT …/questions/:n` keeps saving every change as it is made, so the deadline and a crash find the last choice; for an `n` other than the current question it answers 409 (`exam.errors.attempts.questionLeft`) and changes nothing. The student's `POST …/submit` route is removed: submitting is the step from the last question. `submitAttempt` stays for that step, for the sweep and for the teacher's actions.

**D5 - The page holds one question and replaces it.** `writingPage` draws the head (name, countdown, "Question n of count" with a thin bar), one `questionField` and one button. After a step it swaps the field for the answer's question, moves the focus to its heading and announces the count through the status line. No history entry is written, so the browser's back button leaves the question where it is. While a step is in flight the button is disabled.

**D6 - The button's two states.** With an answer chosen, "Next" goes on at once. Without one, the first press arms it ("Go on without an answer?"), and choosing an answer disarms it. On the last question the button reads "Submit" and is always armed first, with today's `exam.attempt.confirmSubmit`, or a wording that names the missing answer. Alternative: forbid going on without an answer. Rejected: it forces a guess where a student may leave a question blank today, and grading has no penalty that would make the difference matter.

**D7 - The try walks through what it already has.** `previewView` keeps sending all questions to the teacher, who may see them; the page keeps them in memory and steps through them with the same code, sending nothing. Alternative: a server-side place for a try. Rejected: a try has no row to keep it in, and nothing is to be protected from the teacher.

**D8 - The live view reads the place.** The participant of `exam/live.js` gains `question` (`position + 1`) while writing; a step notifies the sitting like a saved answer does, so the line follows within the view's regular update. The status cell and the card show "4/12". `get_sitting_state` serves the same object and so carries it too.

**D9 - Attempts open at the time of the update start at the first question.** `position` defaults to 0, their saved answers stay and are shown as they walk forward. An update is not made during a sitting. Alternative: place them at their first unanswered question. Rejected: a guess about a state that does not arise.

**D10 - Wording.** "Question {n} of {count}" / "Frage {n} von {count}", "Next" / "Weiter", "Go on without an answer?" / "Ohne Antwort weiter?", "Submit" / "Abgeben" and its confirmation as today. The start text before the test gains one sentence: one question at a time, no way back.

## Assumptions

Decided by Claude on 2026-12-24 from the points the source entry leaves open; to be confirmed by Gerald before the apply:

- "Next" without an answer is allowed after one confirmation in the button (D6).
- The last step keeps the second confirmation Submit has today (D6).
- No time per question; the total time and the live view's "4/12" are what there is (Non-Goals, D8).
- It holds for every online test, without a setting (spec).
- The teacher's try behaves the same and still saves nothing (D7).
- The live view shows each writing participant's question (D8).
- A student cannot submit before the last question; the old submit route goes (D4).
- Answers of questions that were left are not shown or sent again, also not to the student who gave them (D2).
- Attempts open during the update start at question 1 (D9).

## Risks / Trade-offs

- [A student presses "Next" by mistake and cannot go back] → intended by the rule; an empty question asks first, and the start text says there is no way back.
- [Students who used to skip and return lose time on a hard question] → the page says the count from the start; the proposed duration (`online-test`, "A fitting duration is proposed") is per question and stays valid.
- [A step lost on a bad network leaves page and server apart] → the answer of every step is the server's current view, a repeat is harmless (D3), and a reload always shows the server's question.
- [The existing browser checks answer in any order and press Submit] → one helper that answers and goes on replaces them; task 5.1.
- [A long question stays copyable] → named as a non-goal; "4/12" standing still in the live view is the teacher's hint.
- [Other clients of the old payload] → the writing page is the only one; the review and the teacher pages read other routes.

## Migration Plan

One migration with the next free number (`reader-course-colours` adds one too: whichever is applied second takes the later number). Deploy outside a sitting. Rollback is a revert; the column can stay.
