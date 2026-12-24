Source: Gerald, 2026-12-24, in the session that proposed `exam-one-question-forward` (no entry in AI/open-proposals.md)

Depends on: `exam-one-question-forward` (one question at a time, the state of an attempt's questions, opening a closed question again for a writing participant). Apply and archive after it: this change modifies a requirement that change adds.

## Why

`exam-one-question-forward` lets a teacher open a closed question again only while the participant still writes. Whoever notices a slip of the finger one press later, on the last question, has submitted and cannot be helped. In the room that reads as "you yes, you no", decided by one click, and a teacher cannot explain it.

## What Changes

- In the live view a teacher opens a closed question again also for a participant who has submitted, or whose deadline has passed, as long as the sitting is open.
- The attempt then runs again: its saved answers stay, only the questions opened again are open, and it gets at least 1.5 minutes per open question, the time the module gives a question everywhere. The participant's result is withdrawn until they submit again; the earlier points stay on record.
- The participant's Exams page shows the test again without a reload and leads into it through "Continue in full screen"; the writing page shows only the questions opened again.
- A participant who does not come back ends, at the new deadline, with the answers and points they had.
- The dialog names each question by its title and shows how it stands: how many of the participant's choices are right and wrong, on a light green, red or yellow (nothing chosen) ground.
- After a submission every question can be opened again, also one the deadline cut off before the participant finished it.
- Once the sitting is over nothing is opened again: from then on the reviews show the correct answers. The menu shows the entry as not available and says why.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `online-test`: opening a closed question again also reaches a submitted attempt while its sitting is open; such an attempt runs again with a new least deadline, loses its result until it is submitted again and keeps a record of its first submission.

## Impact

- Module, server: `exam/attempts.js` (opening again un-submits, sets the deadline, clears the score; submitting grades anew), `exam/routes-live.js` (the routes accept a submitted attempt of an open sitting and refuse one of a sitting that is over), `exam/live.js` (the earlier submission in the details), one migration (the earlier submission in `attempt_reopen`).
- What already follows an attempt's state and must be checked, not rebuilt: the stream of open tests (`/api/my/events`), the gradebook's test column, the sweep at the deadline, the sitting's state and the review's gate.
- Module, client: `exam/client/live.js` (the menu entry for submitted participants, its unavailable state, the details), `exam/client/attempt.js` (the notice on the list of open tests).
- i18n: `en.json`, `de.json`.
- Checks: unit tests of the attempt and the live view, the attempt suite of `test/exam.test.js`.
- Docs: `docs-exam-module.md`, `AI/architecture.md`.
- No MCP tool; no change of grading rules, of the review itself or of offline tests.
