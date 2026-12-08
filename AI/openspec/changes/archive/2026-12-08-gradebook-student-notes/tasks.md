## 1. Database

- [x] 1.1 Migration with the next free number (`032` or `033`, see design risks): lift `semester_grade_closed_year_update`, rename `comment` → `private_note`, add `feedback`, move visible comments, drop `comment_visible`, recreate the trigger unchanged (D2)
- [x] 1.2 Migration test in `test/exam.test.js`: a database at the previous version with a visible and a hidden comment, one in a closed year, ends with the right feedback/private note and the trigger in place

## 2. Server

- [x] 2.1 `exam/gradebook.js`: `courseGrades` reads `private_note`/`feedback`; `setSemesterGrade` takes `privateNote`/`feedback` (each independent, trimmed, empty → null, max 2000, own error reasons) and refuses `comment`/`commentVisible`; a row without override and texts is deleted (D3)
- [x] 2.2 `exam/gradebook.js`: `teacherSemester` answers `privateNote` and `feedback`; the student's semester answers `feedback` only, built from a whitelist (D1, D3)
- [x] 2.3 i18n (`i18n/de.json`, `i18n/en.json`, same keys): error reasons for the two texts; remove the `comment*` reasons no longer used
- [x] 2.4 MCP `get_gradebook` description: name `privateNote` (teachers only, never to be passed to a student) and `feedback` (the student sees it)

## 3. Client

- [x] 3.1 Sheet: replace `commentToggle` with the notes button (lock and bubble glyphs, filled/outlined, hover text labelled), present in every editable row and only in rows with a text otherwise (D4)
- [x] 3.2 Sheet: the toggled row under the student with two labelled autogrowing fields (sticky left, six lines then scroll, Enter = line break, outside the arrow-key navigation), saved via `saveOnChange`, glyphs updated after a save; read-only text where the sheet cannot be edited (D4)
- [x] 3.3 Teacher's student page: two textareas (private note, feedback) with labels saying who sees them, instead of comment and checkbox
- [x] 3.4 Student's page: show `feedback` under the semester grade in place of `comment`
- [x] 3.5 i18n keys for labels, glyph titles and aria labels in both language files; remove `comment`, `commentVisible`, `showComment` if unused

## 4. Tests

- [x] 4.1 `test/exam-gradebook.test.js`: each text set and cleared independently, override untouched; the 2000-character limit; the row deleted when all three are empty; closed year refused; old body fields refused
- [x] 4.2 `test/exam-gradebook.test.js`: the serialized student answer never contains the private note's text, with and without an override and feedback
- [x] 4.3 Update `test/exam.test.js` and `test/exam-year-change.test.js` fixtures from `comment`/`commentVisible` to the new fields; the sheet test of the comment toggle becomes the notes-button test (open, type, saved, glyph filled, two rows open at once)

## 5. Docs

- [x] 5.1 `docs-exam-module.md`: the override paragraph, the teacher's student page, and the remark in the sheet section ("A remark about the whole semester belongs in…") describe the private note and the feedback; the year-change list says "overrides and semester notes"
- [x] 5.2 `AI/architecture.md`: the `003-gradebook` description and the new migration in the `migrations/` list
