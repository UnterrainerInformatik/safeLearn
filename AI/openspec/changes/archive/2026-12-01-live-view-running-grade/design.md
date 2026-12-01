## Context

See proposal.md for the motivation. The relevant current state:

- `saveAnswer` (`exam/attempts.js`) replaces the saved choice for one question and then calls `notify(sitting, "saved", username, { remainingMs })`.
- Every open live view runs its own stream handler (`exam/routes-live.js`). For each event it calls `liveSnapshot(db, sittingId, at)` only to read `sitting` and `course`, then sends the one participant built by `liveParticipant`. So a `saved` change already carries a freshly built participant to every open live view.
- `participantFrom` (`exam/live.js`) adds `score`, `questionCount` and `grade` through `gradeOf` for a submitted attempt only (live-view-and-seating-plan D5). `withoutNoteOnScreen` removes those keys and the teacher note from the snapshot for the view for the class (`?screen=1`), which only polls snapshots and opens no stream.
- `scoreAttempt` sums the weights of the questions `questionScores` rates 1. A question without a response scores 0 already, so it works on a running attempt unchanged. `attempt.question_count` holds the total weight from the start.
- An online test cannot hold a free-text question (`tests.js` refuses it, `online-test` requirement). Every question of an online attempt is scored automatically.
- The database is `node:sqlite` (`DatabaseSync`), synchronous and in-process.

## Goals / Non-Goals

**Goals:**
- A writing participant's grade so far in the live view's list and on its seating plan, current with each saved answer.
- The same scoring rule as on submission, so the grade so far of the last moment equals the final grade.

**Non-Goals:**
- Any grade during writing for the student, the view for the class, or the gradebook.
- Storing the running score. It is computed when read.
- Offline (paper) sittings.
- A new stream event type or a periodic push of grades.

## Decisions

### D1 — The grade so far travels in the existing `saved` change

The `saved` event is already emitted for every saved answer, and the stream answers it with `liveParticipant`, which runs `participantFrom`. Adding the grade so far to `participantFrom` therefore reaches the live view with the next change, without a new event, and snapshots (initial load, reconnect) carry it too. The 5-second `beats` message does not carry it: grades change only when an answer is saved, never with time.

Rejected alternative: a new `score` event, or adding the grade to `beats`. The first duplicates `saved`; the second recomputes every writing attempt's score every 5 seconds for nothing.

### D2 — Separate keys: `runningScore` and `runningGrade`

For a writing participant, `participantFrom` adds `runningScore` (from `scoreAttempt`) and `runningGrade` (from `gradeFor(runningScore / question_count, scale)`), both null otherwise. `score` and `grade` stay null until submission, as today, so every existing reader that treats a non-null `grade` as "submitted" keeps its meaning. `questionCount` is filled for a writing attempt too, since it is fixed at start and the tooltip needs it. `withoutNoteOnScreen` removes `runningScore` and `runningGrade` with the other grade keys: removed, not left empty.

Rejected alternative: filling `score`/`grade` while writing with a `final: false` flag. Every place reading `grade` would have to learn the flag, and the risk of showing a running grade as final (or leaking it) grows with each reader.

### D3 — Score only what is sent

Building a full snapshot scores every writing attempt: about three small statements per question (`questionScores` plus the weight lookup), so for 30 writers and 20 questions roughly 1,800 statements, a few milliseconds on `node:sqlite`. That is acceptable for the initial load and a reconnect. It is not acceptable on every change: today the stream handler builds a full `liveSnapshot` for each event just to read `sitting` and `course`. With the grade so far inside `participantFrom`, every saved answer would score every writing attempt once per open live view.

So the handler stops building participants it throws away: `liveSnapshot` gets an option `{ participants: false }` (the participant list is then empty and nothing is scored), and the handler uses it. Per saved answer the cost is then one `scoreAttempt` per open live view: about 60 statements for 20 questions. With 30 students saving an answer every few seconds and two teachers watching, that is well under a thousand small statements per second, synchronous and in-process. Task 1.4 measures it.

Rejected alternative: caching the running score on the attempt row and updating it in `saveAnswer`. Faster to read, but a second place the score lives, a schema change, and the cache must follow every path that changes responses (release, delete). The computed value stays exact by construction.

### D4 — Set apart until submitted

The client renders `runningGrade` in the same cell as the final grade, with the class `sl-exam-live-grade-running` (muted colour and italic, module tokens only), its tooltip "so far: 8 / 18" and the explanation `exam.live.explain.gradeRunning` ("Grade if submitted now; unanswered questions count as wrong. Final once submitted."). On submission the change brings `grade` and no `runningGrade`, so the same cell switches to the final rendering. The seat on the plan does the same with `sl-exam-seat-grade` plus the running class. The seat is already sized for a grade from the start, so nothing grows. No change to row tone, stripe or ordering.

### D5 — No lower-bound marking

The open proposal asked how to treat tests with manually graded free-text questions. Online tests cannot hold them (`tests.js` refuses `freetextOnline`; a question turned free-text after a test began keeps its choice snapshot). So the grade so far is exact for the saved answers. Recorded alternative, should online free-text questions ever be allowed: show the grade so far marked as a lower bound ("at least"), since an ungraded free-text answer scores 0 until graded; hiding it entirely would throw away the information of the choice questions.

### D6 — The view for the class says nothing while it updates

The view for the class polls every 5 seconds and showed "updating every 5 seconds" below the clock. On a projector that line only makes the class wonder what is going on. `pollOnly` now leaves the connection line empty. `dataset.mode` stays `polling`, so the checks that read it keep working. The line still says "waiting for the connection…" after a failed fetch, and the next fetch that succeeds goes through `pollOnly` again, so the line is cleared again. The live view's own fallback (`fallBack`, the stream lost) keeps its line, because the teacher is the one who reads it there.

## Risks / Trade-offs

- [The grade so far can mislead early: everyone shows the lowest grade at the start] → The distinct rendering and the explanation on mouse-over say what it is; the teacher sees it only in their own view.
- [A teacher's screen is visible to the class, e.g. shared on the projector by mistake] → Unchanged risk; the dedicated view for the class never loads grades, and the teacher's own view already shows final grades since D5.
- [Scoring cost on many simultaneous saves] → D3 limits it to one attempt per change per view; measured in a task.
- [Grade so far and final grade could drift] → Both use `scoreAttempt` and `gradeFor` on the same `question_count` and scale; a server test compares the last grade so far with the final grade.

## Migration Plan

None: no schema or stored data changes. Rollback is reverting the code.
