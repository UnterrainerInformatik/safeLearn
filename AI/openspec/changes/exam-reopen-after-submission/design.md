## Context

See proposal.md for the motivation. `exam-one-question-forward` gives each question of an attempt a state (`closed_at`, `deferred`, `queue` on `attempt_question`), makes the open question with the smallest `queue` the current one, submits when a step closes the last open question, and lets a teacher open a closed question of a writing participant again (`POST …/reopen`, the record `attempt_reopen`). It refuses a submitted attempt.

What a submitted attempt is today: `attempt.submitted_at` and `score` are set, by the student's last step or by the sweep at the deadline (`finalize`). Everything else reads these two: `openTestsOf` (the student's list and its stream), the gradebook's column, the live view's status and grade, the sitting's state ("open until its last attempt is over"), and the review, which a student may open once the sitting is over. After submitting, a student sees their points and grade, not which answers were right. A teacher can add writing time to running attempts (`exam-record-maintenance`). The cookie that binds the browser lives a day past the deadline.

## Goals / Non-Goals

**Goals:**

- One rule for the teacher: while the sitting is open, any participant's closed question can be opened again.
- An attempt opened again is an ordinary running attempt for every reader of `submitted_at`; no second kind of state.
- Nobody gets a question back after correct answers became readable.

**Non-Goals:**

- Opening a question again after the sitting is over. A make-up sitting with the student as a retake stays the way to write again then.
- Opening a whole attempt again, or all questions at once.
- Keeping the earlier result visible while the attempt runs again.
- An MCP tool.

## Decisions

**D1 - Opening again un-submits.** For a submitted attempt of an open sitting the opening, in one transaction, clears `closed_at` of the question, puts it at the end of the queue, sets `submitted_at` and `score` to null and sets the deadline (D2). From then on every existing reader sees a running attempt: the student's list offers it, the column shows no result, the live view shows "writing", the sitting stays open, the sweep submits it at the deadline, and the last step grades it. Alternative: a separate state "reopened" beside submitted. Rejected: each of those readers would need to learn it, and each one forgotten would be a result shown that is no longer true.

**D2 - The deadline is at least two minutes per open question from now.** `deadline = max(deadline, now + 2 min × open questions)`, counted after the opening. Two minutes is the proposed 1.5 minutes per question, rounded up. A writing attempt with more time left keeps its deadline; `exam-one-question-forward` leaves a writing attempt's deadline alone, and this rule only ever moves it later. The teacher can add time with the existing action. Alternative: a field for minutes in the dialog. Rejected: one more decision in a moment when the teacher stands beside a student; the existing action covers the exception.

**D3 - The gate is the sitting, not the attempt.** Opening is refused when the sitting is over, by the meaning `online-test` gives that word, which is the moment the review opens. The check and the opening run in one transaction, so the last attempt submitting at that instant cannot open the reviews and be opened again. The live view's menu shows the entry disabled with the reason for a sitting that is over. Alternative: allow it while this student has not opened their review. Rejected: the neighbours' reviews show the same answers.

**D4 - The record keeps the first submission.** `attempt_reopen` gains `submitted_before TEXT` and `score_before` (null when the attempt was writing). The details of the participant list each opening with them. Nothing else of the earlier submission is stored: the answers are still the attempt's.

**D5 - The student is told by what already runs.** Opening notifies the student's stream of open tests like any change of their attempts; the list shows the test with the note "A question was opened again for you" and "Continue in full screen". The writing page needs nothing new: its view holds the open questions, and its progress display shows the rest as closed. The browser is still bound by its cookie; on another device the teacher unbinds as today.

**D6 - A result that was seen may change.** The student saw their points after submitting. They are not told which question was wrong, and the teacher chooses which question opens. The record of D4 shows a teacher what changed.

## Assumptions

Decided by Claude on 2026-12-24; to be confirmed by Gerald before the apply:

- Opening again ends when the sitting is over, because the reviews then show the correct answers (D3). For the last participant of a sitting this means: once they submit and the start window has closed, nothing can be opened again.
- At least two minutes per open question, no field for minutes (D2).
- The result is withdrawn while the attempt runs again; a student who does not come back gets the same points back at the deadline (D1).
- Also an attempt the deadline submitted can be opened again while the sitting is open.

## Risks / Trade-offs

- [The last participant submits, the sitting is over, and their slip cannot be mended] → the menu says why; a teacher who expects it keeps the start window open until all are done, or plans a make-up. To be judged by Gerald: the alternative is a delay before the review opens.
- [A student submits, sees 7 of 10, and asks for a question to try again] → the teacher decides; the page tells no student which question was wrong; every opening is on record with the earlier points (D4, D6).
- [The column shows a result, then none, then another] → as for a retake who starts; the live view shows the participant as writing meanwhile.
- [The student has left the room or closed the browser] → the deadline submits the unchanged answers; nothing is lost.
- [A reader of `submitted_at` that caches] → task 2.4 walks through the readers named in the proposal and checks each.

## Migration Plan

One migration with the next free number, after that of `exam-one-question-forward`. Rollback is a revert; the columns can stay.
