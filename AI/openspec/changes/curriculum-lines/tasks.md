## 1. Before the work

- [x] 1.1 Take a copy of the htl.dev database (`exam.sqlite` on babylon5) for the migration test, and note from it: competences per curriculum, rows of `class_block`, `class_competence` and class-owned `competence`, online tests in curricula with competences
- [x] 1.2 Read `AI/use-cases/` (UC-F3, UC-T1, UC-T3, UC-M1, UC-M2, UC-O1) and `gaps.md` again against the specs of this change; stop and ask if one contradicts

## 2. Data model and migration

- [x] 2.1 Write `exam/migrations/068-curriculum-lines.sql` (design 1 to 4): `line`, `line_owner`, `line_block` with the triggers of `class_block`, `line_competence`, `line_block_competence`, `class_line`, `curriculum.default_line_id`; rebuild `competence` to identity alone; `line_id` in the keys of `competence_page` and `competence_setup`; triggers: a link and a tick only for a competence of the line and a block of its curriculum
- [x] 2.2 In the same migration carry over the school's competences: per curriculum with competences the line `Standard`, default, without owners; `line_competence` from `competence`; links from page ticks and from the own ticks of online tests; ticks with `line_id`
- [x] 2.3 In the same migration carry over the class layers: per class over the years with `class_block`, `class_competence` or own competences a class's line copied from `Standard` (or empty where the curriculum has no line), with places, wordings, without the struck, with the own; `class_line`; then drop `class_block`, `class_competence`, `competence.class_letters`/`class_entry` and their triggers
- [x] 2.4 The migration's `report` line: lines created, links derived, classes cut loose, online tests in curricula with competences
- [x] 2.5 Run the migration on the copy of 1.1 and compare before and after, by script: labels of every competence, `owed` of every course, the competences each block carries on the board of every class, the ticks on every page, the counts of gradebook ticks
- [x] 2.6 Migration test in `test/` with a fixture that holds a changed, a struck and an own competence and a moved block (scenarios of `curriculum-lines`, "What was stored before lines is carried over")

## 3. Lines on the server

- [x] 3.1 New module `exam/lines.js`: read the lines of a curriculum, one line, create, copy (places, competences with the same ids, links, ticks), rename, owners (never remove the last, but for an admin), delete with its refusals, default line
- [x] 3.2 `effectiveLine(db, cohort, curriculumId)`: chosen, else default, else null; `proposedLines` from the timetable's teachers of the current school year
- [x] 3.3 `cutLoose(db, cohort, curriculumId)` inside the transaction of a class's first write, and `followLine` with the preview of what the class loses and the removal of the copy
- [x] 3.4 `mayChangeLine(db, session, line)` (design 6) and its use for a class that still follows; the refusal names the owners
- [x] 3.5 Unit tests for the scenarios of `curriculum-lines` requirements 1, 5, 6 and 7

## 4. Places, competences, links, ticks per line

- [x] 4.1 `exam/class-curriculum.js`: `placesOf(db, curriculumId, line)`, placing for a line and for a class (cuts loose), the return to the school's place, refusing a grade without lessons; remove the cohort-keyed code
- [x] 4.2 `exam/competences.js`: `competencesOf(db, curriculumId, line)` from `line_competence`; labels per line; add, change, move, remove in a line; the limit of 24 and name uniqueness per line; removal drops the identity with the last holder and answers the ticks that went; remove `class_competence`, struck and own
- [x] 4.3 `exam/competences.js`: links (`coversOf`, set for one block as a whole, the ticks that go with a removed link); `carriersOf` reads the links
- [x] 4.4 `exam/competences.js`: `ticksOf`, `setTick`, `setTicks`, `copyTicks`, `pageTickRows` per line; refuse a tick no block of the page or test covers, naming the blocks; `exam/references.js`, `exam/planned-setup.js`, `exam/planning-marks.js` follow
- [x] 4.5 `exam/course-scope.js` and `owed`, `coveredEarlier`, `assessedBy`, `checkedCompetences`, column and result ticks: read the class's effective line; a tick for a competence the line does not hold stays and does not count; a course without a line owes nothing
- [x] 4.6 `exam/undo.js`: Undo for a line's competence, link, place and for the change that cut a class loose (restores following)
- [x] 4.7 Unit tests for the scenarios of `curriculum-lines` requirements 2 to 4, of `competences` (all modified requirements) and of `curriculum-grades`, "A course works on the grade of its class"

## 5. Routes and rights

- [x] 5.1 Routes for lines: list, read, create, copy, rename, owners, delete, default line; for a class: choose a line, preview and confirm the way back
- [x] 5.2 The existing routes of competences, ticks, places and the board take a line or a class and use `mayChangeLine`; writes without a line for the school's standard are refused
- [x] 5.3 Route tests: an owner, a teacher who is not one, the teacher of the subject in a class, a teacher of the class without the subject, an admin, a student, for each write

## 6. The board

- [x] 6.1 `exam/class-board.js`: the board of a line (its subject in the line, the rest as the school), and for a class per subject the line, "planned for itself since, copied from", the proposed lines
- [x] 6.2 `exam/client/class-curriculum.js`: the selector school / lines / classes, the heading, the address with `line=`, no key date for a line, "deine Vorlage" on the row; one arrow from the school's place
- [x] 6.3 The sheet of a subject: the line a class follows, choosing a line with the proposed first, the way back with its confirmation that names what is lost
- [x] 6.4 The sheet of a block: what it covers in the layer shown, adding and taking away; the row of competences for a line and for a class; the school's standard shows none and leads to the default line
- [x] 6.5 The announcement and Undo when a class is cut loose; the marks "worded differently than the line" and "only this class"
- [x] 6.6 UI pass with the skill `impeccable` on the board's new states, in the light and the dark scheme and at 390 px; measure the changed layout headless in Firefox as well
- [x] 6.7 Browser checks for the scenarios of `class-curriculum` (all modified requirements)

## 7. The curriculum's pages

- [x] 7.1 `exam/curriculum.js` and `exam/client/curriculum.js`: the line chooser in the band (from a course: the class's line or copy), new line, copy, the address; a curriculum without a line
- [x] 7.2 First page: competences of the line shown, edited by who may change it; legal competences and blocks stay the admin's; who can is told by name; the default line is set here
- [x] 7.3 Page of a grade: each block shows and edits what it covers; the tick boxes offer what the item's blocks cover; read-only boxes for who may not change the line
- [x] 7.4 "Where the school departs" and the marks of the sheet read the links ("no block covers")
- [x] 7.5 Browser checks for the scenarios of `curriculum` and `curriculum-grades` (modified requirements); keep the look of the pages as it is

## 8. Gradebook

- [x] 8.1 The competence boxes of columns, tests and results, the missing marks and the coverage read the class's line (labels, names); check `gradebook-sheet` and `mcp-gradebook-tools` for a statement that changes, and add a delta if one does
- [x] 8.2 Browser check: a class that changes its line keeps its columns' ticks, and a tick counts again after going back

## 9. MCP

- [x] 9.1 `exam/mcp-tools/planning.js`: `get_curriculum` and `list_curricula` with lines; `set_competences` and `set_competence_ticks` with `lineId` or `classId`; new `set_block_competences`
- [x] 9.2 `exam/mcp-tools/programmes.js`: `get_class_curriculum` with `lineId` and the class's line; `set_class_block` cuts loose; new `set_line_block` and `set_class_line` (preview without `confirm`); remove `set_class_competences`
- [x] 9.3 New tools `list_lines`, `create_line`, `update_line`, `delete_line`, `set_default_line`, `rename_curriculum`; the lists of reading, changing and not undoable tools and the server's instructions (the layers in one place)
- [x] 9.4 `test/mcp-tools.test.js` for every scenario of `mcp-planning-tools` in this change
- [x] 9.5 Core skills under `skills/` and the instance's `CONVENTIONS.md` pointers that name `set_class_competences`, `set_competences` or ticks: fit them to the new tools

## 10. Words and documents

- [x] 10.1 Both language files (BabelEdit format, same keys): "Vorlage", "eigene Planung seit …, kopiert von …", "zurück zur Vorlage", "deine Vorlage", the refusals and announcements
- [x] 10.2 `AI/architecture.md`: the layers, the tables, the component map
- [x] 10.3 `AI/use-cases/`: "Today" and "Missing" of UC-F3, UC-T1, UC-T3, UC-M1, UC-M2, UC-O1, the README's "Layers" and "Where the instance differs today", and `gaps.md` (gaps 2 to 4 and the answered questions)
- [x] 10.4 `AI/open-proposals.md`: remove what this change delivered from the entry "Vorlagen", keep `subject-blocks` and `line-takeover`

## 11. Verification and rollout

- [x] 11.1 `npm run test:unit` and the browser groups this change touches; then ask Gerald before the full `npm test`
- [ ] 11.2 Commit, push, merge into secureLectures and push; check that a deploy run starts for HEAD
- [ ] 11.3 After the deploy on htl.dev: read the migration's report, `list_lines` (`WMC` and `POSE` each with `Standard`), the board of `5chif` (planned for itself, `Kubernetes` in `5 WS`, `OAuth2 & OIDC` in `4 SS`), and the gradebook of one course (the same competences owed as before)
- [ ] 11.4 With Gerald: enter the owners of `Standard` in `WMC` and `POSE`, and rename the lines if wanted
