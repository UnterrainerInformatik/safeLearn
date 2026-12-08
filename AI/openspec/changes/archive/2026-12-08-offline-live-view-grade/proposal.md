## Why

In the live view of an online sitting the teacher sees each participant's grade, in the list and on the seating plan, as soon as it exists. The page of an offline sitting - the attendance table and its plan - shows only presence, group and the teacher's note, even when the test is long graded. To see who got what on paper, the teacher has to leave the room's view for the sheet or the correction table, and loses the arrangement of the room the plan gives them (who sat next to whom, the front row, group A beside group B).

## What Changes

- **New:** the page of an offline sitting shows each participant's grade, in a column "Grade" of the attendance table and on their seat in the seating plan (and on their card beside it), as the live view of an online sitting does once a participant has submitted.
- The grade is the student's result in the test's column as the sheet counts it: the typed result of a test with handouts, the computed result of a test on paper once every question of their group is graded, each with the factor A:B where it raises it, as a grade on the grading scale. Its tooltip gives the result as the sheet's cell hover does (points out of the maximum and percent, or the percent, and the counted value where the factor raised it).
- The person's frame is coloured by the grade with the module's grade colours: a 5 red, a 1 or 2 green, a 3, a 4 or no grade neutral. That is the seat's and the card's frame on the plan, and the person's cell in the table. The fill keeps showing the group A/B, and an absent participant stays dimmed.
- A participant without a result shows "–". A result is shown in the page of every sitting of the test the student is a participant of, the make-up's included: the column holds one result per student.
- A result typed in the sheet or graded in the correction table appears on an open attendance page without reloading, as the grade of an online participant does; a regrouping in the attendance table shows the regrouped result at once. A change of the whole column (maximum, factor A:B, scale, weights) shows on the next load.
- Teachers only: the grade is never sent to the view for the class. It is shown whether or not the test is released (`offline-test`, offline-test-grade-release), since the attendance page is a teacher's.
- **Changed:** the attendance table's "no other student data than the names" becomes "than the names and the grade".

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `offline-test`: the attendance table and the attendance page's seating plan show each participant's grade; a new requirement says what grade, when it updates, and that it stays teachers'.

## Impact

- `exam/live.js`: `participantFrom` for an offline sitting adds `grade`, `value`, `points`, `maxPoints` and the factor fields from the student's entry in the test's column (`courseEntries` of the course, filtered by column and student); `withoutNoteOnScreen` strips them for the view for the class.
- `exam/gradebook.js`, `exam/paper-grades.js`: after a result or a question grade of an offline test's column changes, tell the test's sittings (a `result` event per student, like `notifyNote`).
- `exam/client/live.js`: a "Grade" column in `attendanceView`, the grade on the seat in `decorateAttendanceSeat`, both with tooltips; seats sized for it from the start.
- `i18n/en.json`, `i18n/de.json`: the column's explanation for an offline sitting.
- `test/`: server checks of the snapshot (grade, "–", factor, paper complete only, view for the class without it), of the event after a typed result, and a browser check of the column and the seat.
