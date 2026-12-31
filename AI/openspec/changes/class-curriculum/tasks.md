## 1. Before the work

- [x] 1.1 Archive `subject-curriculum` (`/opsx:archive`), so that `curriculum-grades` and its changes to `competences`, `lesson-forecast` and `mcp-planning-tools` are main specs; run `openspec validate class-curriculum --strict` afterwards
- [x] 1.2 Take a copy of the htl.dev database for the migration test

## 2. Data model

- [x] 2.1 Write `exam/migrations/067-class-curriculum.sql`: `programme`, `programme_subject`, `curriculum.full_name`, `class_block`, `class_competence`, `competence.class_letters` and `class_entry`, `block_need`, the trigger that keeps a class's competence off `competence_page`
- [x] 2.2 In the same migration move each `course_block` row to a `class_block` row of the course's class over the years (grade of the course, first semester), then drop `course_block` and its triggers
- [x] 2.3 Run the migration on the copy and compare: every block a course had taken in is a departure of its class; nothing else changed
- [x] 2.4 `exam/classes.js`: `programmeOfClass` and `cohortOf` beside `gradeOfClass`, with tests for `5chif`, `kolleg-a`, two classes of one name in two years, and a renamed class

## 3. Programmes

- [x] 3.1 `exam/programmes.js`: read, write as a whole and delete a programme with its subjects and lessons per grade, with every refusal of `study-programmes`
- [x] 3.2 Routes for programmes: read for every teacher, write for an admin, refused to students; tests

## 4. The class layer and what a course works on

- [x] 4.1 `exam/class-curriculum.js`: `placesOf(db, curriculumId, cohort)`, placing a block for a class, returning it to the school, the clean-up when the school moves onto a class's place, refusing a grade without lessons
- [x] 4.2 `exam/course-scope.js`: `courseScope` reads `placesOf` instead of `course_block`; remove `takenInOf` and its callers in `exam/plan.js`
- [x] 4.3 `exam/competences.js`: `competencesOf(db, curriculumId, cohort)` with changed, struck and own; labels as design 9; the limit of 24 with the class's own; name uniqueness within what the class sees
- [x] 4.4 `exam/competences.js`: `owed` as design 4; struck out of "not assessed", of missing and of the coverage; gradebook columns and results accept a class's own competence for that class's courses alone
- [x] 4.5 Lesson log: remove the panel's taking in and giving back (`exam/plan.js`, `exam/routes-plan.js`, `exam/client/plan.js`); the panel says where the school has a block the class moved in and links to the board
- [x] 4.6 Tests for the scenarios of `curriculum-grades` "A course works on the grade of its class" and of `competences` "A class has a layer of competences of its own"

## 5. Rights

- [x] 5.1 `requireAdmin` on the routes that change the frame: curricula (create, rename, full name, delete), blocks (add, rename, remove, move, reorder), the school's competences, legal competences and their assignment
- [x] 5.2 `teachesIn(db, username, cohort, curriculumId)` from `course_lesson`, and the gate for a class's layer: admin, or sees the class and teaches the subject there
- [x] 5.3 The curriculum's pages (`exam/client/subject.js`, `exam/client/curriculum.js`, `exam/client/competences.js`): frame controls only with the flag, and the line that says who changes the frame
- [x] 5.4 Tests: a teacher fills a block and ticks, and is refused each frame write; an admin is not; a teacher entered in the class without a lesson in the subject is refused the class's layer

## 6. Prerequisites

- [x] 6.1 `block_need`: set and remove, no self, no circle (the answer names the circle), removed with a block; admin alone
- [x] 6.2 Derive per layer which blocks stand before what they need and which in the same semester, from `placesOf`; tests for the school, a class that repairs and a class that causes it

## 7. What is held and assessed

- [x] 7.1 Held per block by a date over the cohort's courses of all years, with `course_done_earlier`; "offen" from the end of the block's semester in the class's school year
- [x] 7.2 Assessed per block by a date from columns with `held_on` up to it, without struck competences
- [x] 7.3 Tests with a closed and an open school year of one class

## 8. The board

- [x] 8.1 Load the `impeccable` skill and read `AI/ui-review/klassen-lehrplan-mock.html`; note what the mock leaves open (adding a need, the link to the grade's page, the phone)
- [x] 8.2 Routes `/exam/programmes/:id` and `/exam/classes/:id/curriculum` with one data endpoint (programme, subjects, blocks with both places, needs, competences of a chosen subject, held and assessed by date, what the session may change)
- [x] 8.3 `exam/client/class-curriculum.js`: the grid with sticky head and subject column, tiles in the course colours, cells not taught, bricks, the switch between programmes, school and classes
- [x] 8.4 Departures: the brick's words, the marker in the school's place, the curved arrow in the overlay, "back to the school's standard"
- [x] 8.5 Moving: dragging through `grid-drag.js`, `Alt` and arrows through `brick-keys.js`, announcement, Undo, focus kept
- [x] 8.6 The key date: column heads with school years, date field, slider, "Heute", the line, the two fillings and their words; disabled on the school's standard
- [x] 8.7 The sheet with nothing chosen, a block chosen, a subject chosen; state in the address; highlighting from the sheet
- [x] 8.8 Needs on the board: the sign on the brick, the lines for a chosen block, adding and removing a need as admin
- [x] 8.9 The row of competences and the editing in the row and in the sheet, for the school and for a class, with the marks and the return to the school's wording
- [x] 8.10 Links: from a class's page, from the list of curricula and from a curriculum's first page; from the lesson log's panel
- [x] 8.11 The colour family of a curriculum by its name (`reader-course-colours`), with its test
- [x] 8.12 `i18n/*.json`: the board's texts in German and English; "Kernkompetenz" for a competence on every page in German
- [x] 8.13 In the browser: drag, keyboard, Undo, editing a competence, the key date in both fillings, light and dark, 390 pixels wide, as admin and as a teacher with and without the subject; fix what the mock's untested parts get wrong

## 9. MCP

- [x] 9.1 `list_programmes`, `get_programme`, `set_programme`, `delete_programme`
- [x] 9.2 `get_class_curriculum`, `set_class_block`, `set_class_competences`, `set_block_needs`
- [x] 9.3 `set_curriculum` with the full name and the frame check for a teacher; `set_competences`, `set_legal_competences`, `delete_curriculum` for an admin; remove `set_course_blocks`; `get_lesson_log` names the blocks the class moved in
- [x] 9.4 Tool descriptions and the server's instructions: which writes are an admin's, whose layer a write changes, semesters never as `4.1`; tests for each refusal

## 12. The curriculum's pages and the lesson plan's page as the board (before 10.2)

- [x] 12.1 The first page: band, grid with `4 WS`/`4 SS` heads of equal width, the sheet with a chosen legal competence or what the school departs in; `family` in `getCurriculum`
- [x] 12.2 The page of a grade: the semesters side by side, a brick's mark with its ticks, the boxes and the grade's competences in the sheet; no tick columns
- [x] 12.3 A lesson plan's page: band, the grid in its own frame, the curriculum in a sheet at the right; `family` in `getForecast`
- [x] 12.4 Popovers stay inside the grid or the sheet; an empty note opens only with the focus in its field; a mark names at most four labels
- [x] 12.5 Specs (`curriculum`, `curriculum-grades`, `lesson-forecast`), `docs-exam-module.md`, the help texts and the browser checks of these pages

## 10. Documents and checks

- [x] 10.1 `docs-exam-module.md` and `docs-mcp.md`: programmes, the board, the three layers, the frame rule, the removed taking in
- [ ] 10.2 Run the whole test suite and `openspec validate class-curriculum --strict`

## 11. Deployment and the regulations

- [ ] 11.1 Deploy to htl.dev after a backup; check that the classes that had taken `Kubernetes` in show it as a departure, in the lesson log and on the board
- [ ] 11.2 With Gerald: the school types the school runs, their class codes and the annex of each; create the four programmes
- [ ] 11.3 `Informatik`: read the regulation in the RIS, enter the table of lessons, and for every compulsory subject its curriculum and legal competences with sentence, subject matter, grade, semester and source; leave what `WMC` and `POSE` hold but for what the regulation corrects
- [ ] 11.4 Gerald checks three subjects of `Informatik` against the regulation; correct what he finds
- [ ] 11.5 `Medientechnik`, `Elektronik`, `Medizintechnik` in the same way, sharing a curriculum only where the text is the same; Gerald checks a sample of each
