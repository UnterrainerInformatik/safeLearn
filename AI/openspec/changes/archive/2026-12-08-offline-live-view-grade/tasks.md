## 1. Server

- [x] 1.1 `exam/live.js`: an offline participant carries `grade`, `value`, `points`, `maxPoints` and, where the factor raised it, `group`/`factor`/`enteredValue` from the student's entry in the test's column (design D1); `liveSnapshot` computes the course's entries once, `liveParticipant` for the one student
- [x] 1.2 `withoutNoteOnScreen` strips those keys for the view for the class (design D3)
- [x] 1.3 `notifyResult(sittingIds, username)` in `exam/live.js`, called after `setResult`/`deleteResult` on an offline test's column (`exam/routes-gradebook.js`) and after `setQuestionGrade` (`exam/routes-paper.js`); only the live views hear it (design D4)

## 2. Client

- [x] 2.1 `exam/client/live.js` `attendanceView`: a "Grade" column after group/presence and before the note, "–" without a result, tooltip with the sheet's hover text and the explanation (design D5)
- [x] 2.2 `decorateAttendanceSeat`: the grade on the seat and the card beside the plan, the grade in the seat's `shown` key and tooltip; seats sized for it from the start
- [x] 2.3 The frame by grade (design D6): `data-grade-tone` from `gradeTone` on the seat card, the card beside the plan and the name's cell; inset frame in `css/exam.css` for light and dark, kept on a dimmed seat; the tooltip line on what the colour means
- [x] 2.4 `i18n/en.json`, `i18n/de.json`: `exam.offline.explain.grade` and the frame's explanation (BabelEdit format, same keys)

## 3. Verification

- [x] 3.1 Server checks (`test/exam-offline.test.js`, `test/exam-paper.test.js`): the snapshot's grade for a typed result, "–" without one, the factor's counted grade, a test on paper only once complete, a make-up's page with the result, the view for the class without any of the keys, and a `result` event after a typed result reaching the stream's listener
- [x] 3.2 Browser check: the column with grade and tooltip, "–", a result typed via the API appearing on the open page without reload, the grade on the seat in plan mode without the seat changing size, the frame green for a 1 or 2, red for a 5, neutral for a 3 and without a grade, on the seat and the name's cell
- [x] 3.3 Register the new behaviour in `test/coverage-map.json`
- [x] 3.4 Run the affected checks first, then the full `npm test` once at the end

## 4. Docs

- [x] 4.1 `docs-exam-module.md` (attendance table, plan) and `AI/architecture.md` (live view's offline participant, the `result` event)
