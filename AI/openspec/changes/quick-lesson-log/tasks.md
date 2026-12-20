## 1. Server

- [x] 1.1 `lessonsToCheck` in `exam/home.js` (design D1, D2): the user's started, not cancelled lessons of the last 14 days with a page/text entry not held, latest first, plus the `older` count; unit tests for started/not started today, a colleague's lesson, cancelled, task bricks only, the window's edge and `older`
- [x] 1.2 Route `GET /api/exam/home/check` in `exam/routes-classes.js`, `null` without periods or without lessons; unit test of the answer's shape
- [x] 1.3 `openAt` on the teacher's plan answer (design D5), absent for students and a closed year; unit tests for the scenarios of "The lesson log opens at the lesson still to check off"

## 2. Shared client controls

- [x] 2.1 Move the held mark, the held toggle and the "Reached up to …" dialog out of `exam/client/plan.js` into `exam/client/held-controls.js` (design D3), the lesson log unchanged in behaviour
- [x] 2.2 Run the lesson log's held and reached browser groups to confirm nothing moved

## 3. Start page

- [x] 3.1 Section "To check off" in `exam/client/classes.js` before "Your next lessons": heading with count, tiles as the next lessons' tiles, link to the week, "older" line, "nothing left" line, hidden without periods or lessons
- [x] 3.2 On a tile: held toggle per page/text brick, "Mark all as held", "Reached up to …" with Undo; redraw only the tile, `is-done` with "Checked off" when nothing is left (design D4)
- [x] 3.3 Course cards: link Lesson log with periods configured (design D6)
- [x] 3.4 CSS: tiles flow like the next lessons', fit 390 px, done state told by words and not by colour alone; check in Chromium and headless Firefox
- [x] 3.5 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit format): section heading with count, "Checked off", older line, nothing-left line, toggle names, card link

## 4. Lesson log

- [x] 4.1 `exam/client/plan.js` opens at `?week=`, else at `openAt` with that cell chosen, else at the current week

## 5. Browser checks and docs

- [x] 5.1 `test/exam-home.test.js`: the scenarios of "The start page lets the teacher check off their past lessons" (right after the lesson, one entry, whole lesson, reached with Undo, taking back, colleague's lesson, older, nothing left, cancelled, without periods) and the card link
- [x] 5.2 Lesson log opening position: last Monday not checked off, everything checked off, a link to a week
- [x] 5.3 Update `test/coverage-map.json` for the new files, and `AI/architecture.md` (feature and component map)
- [x] 5.4 Ask Gerald before the full `npm test` ([[test-runs-targeted-first]], state in `test-full-run-state`); otherwise run unit tests and the touched groups
