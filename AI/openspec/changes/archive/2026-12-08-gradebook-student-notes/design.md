## Context

`semester_grade` (migration 003) holds, per course, student and semester, `override`, `comment` and `comment_visible`. The closed-year triggers of migration 010 guard it, and the retention purge deletes it with the student. `setSemesterGrade` in `exam/gradebook.js` merges a partial input with the stored row and keeps no row without override and comment. `teacherSemester` puts `comment`/`commentVisible` into every teacher row. The student's answer (around `exam/gradebook.js:1496`) passes the comment only while it is visible. The sheet shows the comment as a ✎ button in the override cell (`commentToggle`), which opens a read-only row under the student. Only the teacher's page of the student (`exam/client/gradebook.js` around line 1418) edits the comment, with a textarea and a checkbox. `get_gradebook` (MCP) answers `gradebookView` → `courseOverview`, so it carries the teacher rows as they are.

## Goals / Non-Goals

**Goals:**
- Two texts per semester, kept in the existing row, with the private note structurally out of every student answer.
- Both texts written in the sheet without leaving it. No existing comment is lost or changes who sees it.

**Non-Goals:**
- A note per course that spans both semesters (decided 2026-12-08: per semester).
- An MCP tool that writes the texts, or a release step for feedback. Feedback is seen on the next load, as the visible comment is today.
- Notes for students who have left the roster beyond what the sheet shows of them today.

## Decisions

### D1: Two columns in `semester_grade`, not a new table

The texts belong to exactly the key of `semester_grade` (course, student, semester), which already has the closed-year triggers and the retention purge. A separate table would need its own triggers, its own purge line and a second read per row. `teacher_note`/`result_note` were separate tables because they hang off a test or column. That reason does not apply here.

Leaking stays impossible by construction: the student's answer is built field by field from a whitelist (`feedback` only), never by spreading the teacher row. A test asserts this (D5).

### D2: The migration renames, adds, moves and drops

Next free number (032 is planned by `preferences-in-database`; take whichever is free at apply time):

```sql
DROP TRIGGER semester_grade_closed_year_update;
ALTER TABLE semester_grade RENAME COLUMN comment TO private_note;
ALTER TABLE semester_grade ADD COLUMN feedback TEXT;
UPDATE semester_grade SET feedback = private_note, private_note = NULL WHERE comment_visible = 1;
ALTER TABLE semester_grade DROP COLUMN comment_visible;
CREATE TRIGGER semester_grade_closed_year_update ... -- unchanged from 010
```

The trigger is lifted because closed years must be moved too, as migration 019 did. The migration runs in one transaction, so the trigger is never missing outside it. `DROP COLUMN` works on the node's SQLite (3.51): `comment_visible` is in no index or trigger, and its CHECK is its own. A visible comment that is empty cannot exist (`setSemesterGrade` stores null for an empty text), so no empty feedback arises.

Alternative considered: keep `comment` + `comment_visible` and add one column. Rejected. The meaning of `comment` would then depend on a flag, and that is exactly the confusion this change removes.

### D3: API shape

`PUT /courses/:id/grades/:username/:semester` takes `{ override?, privateNote?, feedback? }`. What it leaves out stays as it is, so each sheet field saves alone. A body that still holds `comment` or `commentVisible` is refused with `exam.errors.gradebook.unknownField` (or the module's existing unknown-field reason, if there is one). A stale client fails loudly and never silently drops a text. Validation per text: a string or null, trimmed, empty → null, more than 2000 characters → `exam.errors.gradebook.noteTooLong`-style reason (`privateNoteLength`, `feedbackLength`). A row with neither override nor text is deleted, as today. Teacher rows carry `privateNote` and `feedback`. The student's semester carries `feedback` only.

### D4: Sheet UI: a notes button, an expandable row with fields

The ✎ button in the override cell becomes a notes button with two glyphs: a lock for the private note and a speech bubble for the feedback. Each is drawn filled or outlined by whether its text exists, so the state does not rest on colour alone. In an editable sheet it is present in every row, so that a first text can be written. In a read-only sheet only rows with a text have it. Choosing it toggles a `tr` under the student, the same element `commentToggle` creates today. That `tr` holds one cell spanning the row, with a wrapper that is `position: sticky; left: 0`, so that the fields stay in view when the sheet scrolls. The two fields reuse `saveOnChange` and the textarea autogrow of the cell notes (six lines, then scroll). The fields carry no `data-sticky` grid position and are skipped by the arrow-key navigation, which only walks result and cell-note fields. After a save, the button's glyph state is recomputed from the answer.

Why not open the fields on row marking, like the cell notes of the active column? Marking a row happens constantly while typing grades down a column. A row that grows on every mark would shift the sheet under the teacher's eyes. An explicit toggle keeps the layout still, and the teacher can still open several rows to go through the class.

### D5: Tests

- Unit (`test/exam-gradebook.test.js`): set/clear each text independently, the length limit, the row deleted when all three are empty, the closed year refused, and a student answer that never contains `privateNote` (asserted on the serialized JSON, not on a field).
- Migration (`test/exam.test.js` or the migration test there): a database at the previous version with one visible and one hidden comment, one of them in a closed year, migrates into feedback and private note.
- The year-change test keeps counting `semester_grade` rows as overrides; it only needs its fixtures renamed.
- Browser check: the notes button opens the row, typing saves, and the glyph fills.

## Risks / Trade-offs

- [The migration number collides with `preferences-in-database`] → The number is chosen at apply time. Both migrations are independent of each other.
- [A teacher types something private into the feedback field by mistake] → The labels say who sees which field, and the two glyphs differ. There is no release step: that was ruled out to keep feedback as immediate as the visible comment is today.
- [The MCP client's LLM now reads `privateNote`] → It already read the hidden comment. It acts with the teacher's rights, and the tool description names the field as private, so that the LLM does not quote it to students.
