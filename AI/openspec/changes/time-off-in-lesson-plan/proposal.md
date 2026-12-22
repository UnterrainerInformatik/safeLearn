## Why

A lesson plan's page with a course's dates jumps over the holidays without a word: after Wednesday 23.12. stands Thursday 07.01. A teacher planning the year needs to see the breaks, as the lesson log shows them.

## What Changes

- With a course's dates, the time off that cancels lessons of that course stands in the lesson plan where it falls: a row on the lesson log's grey band with its days and its name.
- Time off between two lessons of one row parts the row there; the lessons keep their columns.
- Without dates nothing changes, and the time off is shown only: it takes no lesson, no number and no entry.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-forecast`: a lesson plan's page with a course's dates shows the course's time off between the lessons.

## Impact

- Server: `lessonDatesOf` in `exam/plan.js` (`GET /exam/api/courses/:id/lesson-dates`) answers `off` per semester.
- Client: `ForecastView` in `exam/client/plan.js`; the band's styles are the lesson log's.
- Tests: `test/exam-plan.test.js`, `test/exam.test.js`; docs `docs-exam-module.md`.
