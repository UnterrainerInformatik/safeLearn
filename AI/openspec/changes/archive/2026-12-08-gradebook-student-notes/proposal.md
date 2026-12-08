Source: Gerald's request of 2026-12-08 (two fields per student in the grading sheet: one only the teacher sees, one the student sees)

## Why

A teacher needs two kinds of text about a student in a course. One is a private reminder ("parents called on 3 Dec", "needs extra time"), and the student must never see it. The other is a word to the student ("Streng Dich an", "Gut gemacht"), and the student is meant to read it. Today each semester holds a single comment with a "visible to the student" checkbox. So a teacher can keep one of the two kinds but not both. The comment can only be edited on the student's own page, not in the sheet, where a teacher actually works through the class.

## What Changes

- **BREAKING (data model and module API):** the semester comment and its visibility checkbox are replaced by two texts per student and semester: a **private note** that no student ever sees, and **feedback** that the student sees. The checkbox goes away. `PUT /courses/:id/grades/:username/:semester` takes `privateNote` and `feedback` instead of `comment` and `commentVisible`, and every answer that carried `comment`/`commentVisible` carries the two new fields.
- Existing comments are kept: a comment marked visible becomes the feedback, every other comment becomes the private note. No text is lost, and none becomes visible that was not visible before.
- Both texts can be written in the sheet. The row's comment mark becomes a pair of marks, one for each text. Choosing the pair opens a row under the student with both fields, which are saved as they change. Both texts can also be written on the teacher's page of the student, which replaces the comment field and checkbox there.
- The student sees the feedback of a semester under that semester's grade, the next time their page loads, whether or not there is an override. The private note never reaches a student's answer.
- A semester row is kept while it holds an override, a private note or feedback. Without any of the three, nothing is kept, as today.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `gradebook`: "An override replaces the proposal without erasing it" no longer owns the comment. A new requirement defines the two texts per semester. "A student sees their own results live, and only their own" shows the feedback and never the private note.
- `gradebook-sheet`: "A comment is visible in the sheet" becomes "Private note and feedback are written in the sheet": two marks, and both fields can be edited in a row under the student.

## Impact

- Database: a new migration with the next free number (`033-private-note-and-feedback.sql` if `preferences-in-database` has taken 032 by then). It adds `feedback`, moves visible comments into it, renames `comment` to `private_note` and drops `comment_visible`. The closed-year update trigger of `semester_grade` is lifted for the move and put back, as in migration 019.
- Server: `exam/gradebook.js` (`setSemesterGrade` or its equivalent, the course map of overrides, `teacherSemester`, the student's semester answer), `exam/routes-gradebook.js` (body validation), i18n error keys `exam.errors.gradebook.comment*`.
- Client: `exam/client/gradebook.js`: the sheet's `commentToggle` becomes the note pair with editable fields, the teacher's student page gets two text areas instead of textarea and checkbox, and the student's page shows `feedback`. i18n keys in both language files (BabelEdit format).
- Retention and year change: no change. `semester_grade` is already removed with a leaver, and its count stays "overrides".
- MCP: `get_gradebook` answers the course overview (`exam/actions.js` `gradebookView`), and today each row carries `comment`/`commentVisible`. Afterwards it carries `privateNote` and `feedback`. These are the signed-in teacher's own data, and the LLM acts with that teacher's rights. The tool's description names both fields so that the LLM keeps them apart. There is no tool to write them in this change.
- Tests: `test/exam-gradebook.test.js`, `test/exam.test.js`, `test/exam-year-change.test.js` (anything that sets `comment`/`commentVisible`), a migration test for the move, and a browser check that a student's answer never holds the private note.
