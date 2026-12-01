## 1. Server

- [ ] 1.1 In `exam/live.js`, add `runningScore` and `runningGrade` for a writing attempt to `participantFrom` (via `scoreAttempt` and `gradeFor` on the snapshot's scale), fill `questionCount` while writing, keep `score`/`grade` null until submission; verify with a server test in `test/exam-seating.test.js` that a writing attempt with no answers has `runningScore` 0 and the scale's lowest grade, and after `saveAnswer` of a correct answer the score rises by its weight
- [ ] 1.2 Strip `runningScore` and `runningGrade` in `withoutNoteOnScreen`; verify with a server test that `liveSnapshot(..., { screen: true })` has no grade or points key for writing or submitted participants
- [ ] 1.3 Add `{ participants: false }` to `liveSnapshot` and use it in the stream's change handler in `exam/routes-live.js`; verify the existing live-view tests still pass and a server test that the option returns no participants
- [ ] 1.4 Measure: a server test (or script) with 30 writing attempts of 20 questions times `liveParticipant` per saved answer and one full `liveSnapshot`; record the timings in the task's commit message and verify each stays in the low milliseconds
- [ ] 1.5 Verify the last grade so far equals the final grade: a server test saves answers, reads `runningGrade`, submits, and compares with `grade`

## 2. Client

- [ ] 2.1 In `exam/client/live.js` `gradeCell`, render `runningGrade` with the class `sl-exam-live-grade-running` and the tooltip "points so far / total" plus `exam.live.explain.gradeRunning`; the final grade as before; verify in the browser check of 3.1
- [ ] 2.2 On the live view's seating plan, render the grade so far on a writing seat with the running class, and the tooltip line accordingly; verify in the browser check of 3.1 that the seat size does not change
- [ ] 2.3 Add the style for `.sl-exam-live-grade-running` (and the seat variant) to `css/exam.css`, muted and italic, module tokens only; verify `npm test` convention checks pass
- [ ] 2.4 Add `exam.live.explain.gradeRunning` and `exam.live.gradePointsRunning` to `i18n/en.json` and `i18n/de.json` with the same keys (BabelEdit format); verify the i18n check passes
- [ ] 2.5 In `exam/client/live.js` `pollOnly`, leave `this.state` empty instead of `exam.live.polling` (keep `dataset.mode = "polling"`); the live view's own fallback (`fallBack`) keeps its line; verify in the browser check of 3.2

## 3. Verification

- [ ] 3.1 Extend the browser check "Live grade" in `test/exam.test.js`: a student starts, the teacher's row shows the lowest grade set apart; the student saves a correct answer and the row's grade so far and tooltip update without reload; after submission the cell shows the final grade not set apart; the view for the class page and its loaded data contain no grade
- [ ] 3.2 Extend the browser check of the view for the class in `test/exam.test.js`: while polling, `.sl-exam-screen-connection` is empty; after a failed fetch it reads "waiting for the connection…", and after the next successful fetch it is empty again
- [ ] 3.3 In `docs-exam-module.md`, *The class screen*: say that it shows no line about its updates while they work
- [ ] 3.4 Run the affected checks, then the full `npm test` once at the end, and verify it passes
