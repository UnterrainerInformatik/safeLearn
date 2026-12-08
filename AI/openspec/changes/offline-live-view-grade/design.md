## Context

The page of an offline sitting is the live view's element (`exam/client/live.js`) in its attendance mode: `attendanceView` draws the table, `decorateAttendanceSeat` the seats of the plan. Its data is `liveSnapshot` (`exam/live.js`), and `participantFrom` builds an offline participant from the attendance row alone: name, `present`, `group`, `retake`, `teacherNote`. An online participant additionally gets `score`, `questionCount` and `grade` from its attempt (`gradeOf`), shown in the "Grade" column (`gradeCell`) and on the seat (`decorateSeat`), and stripped for the view for the class by `withoutNoteOnScreen`.

An offline test has no attempt. Its results live in its gradebook column: `manual_entry` rows for a test with handouts, `paper_grade` rows turned into results by `paperResults` for a test on paper. Every reader gets them through `courseEntries(db, course, scale, username)` (`exam/gradebook.js`), which already applies the factor A:B (`group`, `factor`, `enteredValue`) and computes each entry's `grade` on the current scale. The live stream (`routes-live.js`) sends a `change` with `liveParticipant(db, sittingId, username)` whenever `notify`/`notifyNote` emits on `sitting:<id>`; a result typed in the sheet or graded in the correction table emits nothing today.

## Goals / Non-Goals

**Goals:**
- The attendance page shows the grade the sheet counts, from the same function, so the two never disagree.
- A typed or graded result reaches an open attendance page like a submission reaches the online live view.

**Non-Goals:**
- No grade on the view for the class.
- No fill by grade: rows and seats stay filled in their group's colour, and dimmed when absent; only the frame carries the grade (D6).
- No live update for column-wide changes (maximum, factor, scale, weights); the next load shows them.
- No editing of results on the attendance page; the sheet and the correction table stay where results are entered.

## Decisions

**D1 — The grade comes from `courseEntries`, not from a query of its own.**
`participantFrom` for an offline sitting looks up the student's entry in the test's column (`assessment_id`) among `courseEntries(db, course, scale, username)` and adds `grade`, `value`, `points`, `maxPoints`, and where the factor raised it `group`, `factor`, `enteredValue`. `liveSnapshot` computes the entries once per course for all participants (`courseEntries(db, course, scale)` without a username, grouped by student and filtered to the column) rather than once per participant; `liveParticipant` for one event computes them for that student only. Alternative considered: reading `manual_entry` directly. Rejected because a test on paper's result, the factor and the scale's band midpoints would all have to be computed a second time, and the attendance page would drift from the sheet.

**D2 — One result per student, whatever the sitting.**
The column holds one result per student, so every sitting's page shows it for each of its participants: a make-up shows the result typed for the make-up (or a retake's new one), the first sitting's page shows the same. A participant marked absent who has a result (typed after a make-up, for instance) shows it too. Alternative considered: only for participants present in this sitting. Rejected: the page would hide a result the teacher has entered, and a retake would show nowhere on the first sitting's page.

**D3 — Teachers only, release irrelevant.**
`withoutNoteOnScreen` strips `grade`, `value`, `points`, `maxPoints`, `group`'s factor fields for the view for the class, as it strips the online grade. The attendance page is a teacher's, so the release of the test (offline-test-grade-release) does not apply: like the sheet, it shows every result.

**D4 — A `result` event per student.**
After `setResult` and `deleteResult` on an offline test's column, and after `setQuestionGrade` on a test on paper, the module emits `{ type: "result", username }` on every sitting of the test (a `notifyResult(sittingIds, username)` beside `notifyNote`), from the route handlers as `notifyNote` is emitted today. The stream answers it like a note: `liveParticipant` for that student, which now carries the grade. Only the live views hear it; the student's stream of open tests is not told. A regrouping already returns the participant from the attendance route, so the client redraws the row with the new group's result at once. Column-wide changes emit nothing (non-goal); the teacher sees them on the next load.

**D5 — How it shows.**
The table gets a "Grade" column after the group (or after presence with one group) and before the note, a `td.sl-exam-live-grade` with `data-grade` like the online cell, "–" without a result. Its tooltip is the sheet's hover text for a test's result: `18/24 · 75 %`, the percentage for a test on paper, with `→ 90 %` where the factor raised it, followed by an explanation of where the grade comes from (`exam.offline.explain.grade`: the result in the test's column, as the sheet counts it; typed in the sheet or graded in the correction table). The seat gets a `span.sl-exam-seat-grade` "Grade 2" as an online seat does, and its tooltip the same lines. The seat's `shown` key (`decorateAttendanceSeat`) includes the grade, so a new grade redraws it. The seat is sized for the grade from the start, as online seats are, so a grade appearing changes nothing of its size.

**D6 — The frame by grade, the fill by group.**
The person's frame takes the grade's tone from `gradeTone` (`exam/client/row-tone.js`): `bad` for a 5, `good` for a 1 or 2, none otherwise, the same rule as every row that stands for a grade (`exam-ui-conventions`). The fill already says the group A/B and absence dims the seat, so the grade goes on the frame, not the fill. On the plan it is the seat card and the card beside the plan, in the table the name's cell (`td` of the student): `data-grade-tone="good|bad"` on the element, drawn in CSS as `box-shadow: inset 0 0 0 2px var(--sl-exam-tone-good|bad)`, an inset shadow so neither a seat nor a cell changes its size, in light and dark through the tone variables. A dimmed (absent) seat keeps its coloured frame. The seat's and the cell's tooltip gain a line on what the frame's colour means. The view for the class never gets the attribute, because its participants carry no grade (D3). Alternative considered: tinting the row like the sheet's grade rows. Rejected because the fill is the group's colour here, and two meanings in one fill would read as neither.

## Risks / Trade-offs

- [A whole-course `courseEntries` per snapshot costs more than the attendance rows did] → One call per snapshot, the same work the sheet does per load, and none per event beyond one student.
- [A teacher changes the factor in the sheet and the open attendance page still shows the old grades] → Stated as a non-goal; the page's next load is right. A per-column event can be added later if it is missed.
- [The grade on the projector by mistake] → Stripped server-side for the view for the class, checked by a server check on the screen snapshot's keys.

## Migration Plan

No schema change. Deploy to safeLearn, then merge into secureLectures as usual.
