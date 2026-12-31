## Context

See proposal.md - Why. After `subject-curriculum` a curriculum is one subject over its grades: `curriculum_block.grade` and `semester` say where the school teaches a block, `legal_competence` carries the regulation's grade and the school's assignment, `competence` an assignment of its own. A class's exception lives in `course_block (course_id, block_id)`, per course and school year. A class is a row per school year with a name (`5chif`); nothing links `4chif 2025/26` to `5chif 2026/27`, and the grade is read from the name (`gradeOfClass`). A course has no owner; `course_lesson` names the teachers of its timetable. `requireAdmin` exists in `exam/gate.js`. Gradebook columns (`assessment`) carry `held_on`, and a school year its three dates (`starts_on`, `summer_starts_on`, `ends_on`).

htl.dev holds two curricula (`WMC` with 7 legal competences and 27 competences, `POSE` with grade 3 alone), seven classes, all `hif`, one open school year and no closed one. Only Gerald and Claude have entered data.

The mock (`AI/ui-review/klassen-lehrplan-mock.html`) fixes the look and the interaction of the board; its dragging, keyboard and editing were written and never clicked through, and everything but `WMC` in it is invented.

## Goals / Non-Goals

**Goals:**
- One reading of "where does this class teach this block" that the board, the lesson log, the gradebook and MCP share.
- A class's layer costs nothing at the change of the school year and nothing where the class follows the school.
- The board is built on the code the planning pages have (`grid-drag.js`, `brick-keys.js`, the bricks of `planning-bricks`), not beside it.

**Non-Goals:**
- No class-owned blocks, items, ticks on pages or lesson plans: a class moves blocks and words competences, nothing more.
- No per-student carry-over of assessments from earlier years.
- No editing of legal competences, of block titles or of the table of lessons on the board.
- No cache of what is held or assessed.

## Decisions

**1. A programme is a record; a class's programme is read from its name.** `programme (id, name, code, source)` and `programme_subject (programme_id, curriculum_id, position, lessons_1 … lessons_5)`. A class belongs to the programme whose code is its name without the leading digit and one letter, in one function beside `gradeOfClass`. Alternative: a column `class.programme_id`. Rejected for the reason `subject-curriculum` gave for the grade: a second truth beside the name that `rename_class` and `create_next_class` would have to keep in step. A curriculum can stand in several programmes, so general subjects are entered once where the regulation's text is the same.

**2. A class over its years is a derived key, not a chain.** `cohortOf(class, year)` returns `{ letters: 'chif', entry: 2022 }`: the name without the digit, and the school year's start year less the grade plus one. The class layer is keyed by these two values, so `create_next_class` needs no change and a class created next September finds its layer. Alternative: `class.previous_class_id`, set by the year change. Rejected: the chain breaks when a class is created by hand, and the layer would have to be found by walking it. Trade-off: a class that is renamed (`chif` to `dhif`) leaves its layer behind; the board of the new name starts as the school's.

**3. The class layer is three small tables, all outside the school year.**
- `class_block (letters, entry, block_id, grade, semester, by, at)`: a block's place for a class. A row that equals the block's own place is never written, and moving the school's block onto a class's place deletes the row.
- `class_competence (letters, entry, competence_id, name, description, struck, by, at)`: changed or struck.
- A class's own competence is a row of `competence` with `class_letters` and `class_entry` set; the school's have both NULL. Ticks on columns and results then work with the tables they have; `competence_page` refuses a class's competence by trigger. Every read of a curriculum's competences takes the class it reads for, so no caller can forget the filter: `competencesOf(db, curriculumId, cohort = null)`.
- `block_need (block_id, needs_block_id)`, school only.

No closed-year triggers on these: they belong to no year. Alternative: copy a curriculum per class. Rejected (Gerald did not object to storing the departure): 21 classes times 15 subjects of copies that each drift from the school.

**4. One function says where a class teaches each block.** `exam/class-curriculum.js` gets `placesOf(db, curriculumId, cohort)`: block id to grade and semester, the class's row else the block's own. `courseScope` and `owed` call it instead of reading `course_block`; the board, `get_class_curriculum` and `get_lesson_log` call the same. `owed` becomes: taught in the grade by the school's assignment, less struck, less those whose carrying blocks all stand in another grade for the class, plus those ticked on blocks the class brought into the grade, plus the class's own of the grade.

**5. `course_block` is moved over and dropped in the migration.** For each row: the cohort of the course's class gets `class_block (block, grade of the course, semester 1)` unless it has one for that block. Then the table, its triggers, the panel's control and `set_course_blocks` go. Keeping both would give two answers to "does `5CHIF` teach Kubernetes".

**6. The frame is guarded at the routes and in the MCP gate, by what a write changes.** Block and competence routes get `requireAdmin`. `set_curriculum` from a teacher is compared with the stored curriculum before anything is written: blocks matched by id, and a difference in name, full name, or a block's title, grade, semester or order is refused with its parts; item changes pass. The pages get one flag `frame: true|false` in their data and render the frame's controls from it. The requirements `curriculum` "Curricula are listed and edited on pages of their own" and "The curriculum's page lists and edits its competences" keep their wording "a teacher"; they are read under the frame rule of the first requirement, and their text is brought in line when this change's specs are synced.

**7. Who teaches a subject in a class is read from the timetable.** `teachesIn(db, username, cohort, curriculumId)`: a `course_lesson` row for the user in a course with that `curriculum_id` in the class of the current school year that has this cohort. No timetable entered means nobody but an admin changes the layer; the sheet says so and names the timetable as the reason.

**8. Held and assessed are two queries per board, at the request.** Held: `plan` entries of the cohort's courses with a held lesson dated up to the key date, joined to `curriculum_item` and grouped by block, plus `course_done_earlier`. Assessed: the existing "assessed in the course" reading with `assessment.held_on <= date`, over the cohort's courses of all years. The key date is a query parameter; the slider debounces. A board of 15 subjects and about 300 blocks stays one round trip. Closed years are read like the open one; the rule "a closed year tells nothing about competences" stays for the gradebook pages.

**9. Labels do not renumber for a class.** The mock renumbers a legal competence's competences when a class strikes one. Here a struck competence keeps its number and a class's own are numbered after the school's, so `5.2.5` means the same competence in the gradebook of every class. The mock is corrected in this point.

**10. A competence has no place of its own on the board.** Its place in the row of competences is derived from the block that carries it, as the mock does; the assignment to a grade (`competences`) stays the school's statement of where it is owed. Dragging a competence would be a second way to say what moving its block says.

**11. The page.** Routes `/exam/programmes/:id` (school) and `/exam/classes/:id/curriculum` (class), one client `exam/client/class-curriculum.js` built from the mock: a CSS grid with sticky head and subject column, bricks as buttons, an SVG overlay for the key date line, the arrows of departures and the lines of needs, laid out after each render and on resize. State (class, chosen block or subject, open legal competence, filling) lives in the address, as the mock's hash does. Moves go through `grid-drag.js` and `brick-keys.js`. The colour of a row comes from the course colours' assignment by the curriculum's name; bricks use the tint the mock mixes. The work is done with the `impeccable` skill; the mock's untested parts (dragging, keyboard, editing) are tested in the browser, not taken on trust.

**12. The regulations are data, entered over MCP, not shipped in the image.** Per programme: the consolidated regulation in the RIS is read (web fetch), the table of lessons becomes `set_programme`, each compulsory subject a curriculum with `set_legal_competences`. One legal competence per area ("Bereich") of each competence module, named by the area, as `WMC` is entered today; grades 1 and 2 where the regulation names years get the whole year. Order of work: `Informatik` first and whole, shown to Gerald, then the other three. A seed file in the repository would be a second source beside the instance and would be stale at the next amendment.

**13. The curriculum's pages and the lesson plan's page are built as the board is.** A band, a grid that scrolls in a frame of its own under its heads, and a sheet at the side: the first page of a curriculum (`exam/client/subject.js`), the page of a grade (`exam/client/curriculum.js`) and a lesson plan's page (`ForecastView` in `exam/client/plan.js`) use the board's `.sl-exam-board-*` frame and the subject's colour (`subjectFamilies`, which `getCurriculum` and `getForecast` now answer as `family`). Long lists leave the page and open on demand: a legal competence with its competences in the first page's sheet, by its card in the grid; a brick's tick boxes in the grade's sheet, by the mark on the brick that names what is ticked (`CompetenceTicks` in its chip mode, `view.sheetTicks`). The tick columns beside the bricks, their head and their coloured lanes are gone from the page; the colour of a legal competence stays as the swatch at its name over the boxes. The lesson log keeps its layout. A popover is kept inside the grid or sheet it opens in (`popover()` in `frame.js` takes `.sl-exam-board-scroll` and `.sl-exam-board-sheet` as its frame), and a block clips nothing, so its menu opens over its edge. Alternative: keep the list and the columns and restyle them. Rejected: with 20 competences the list pushed the semesters two screens down, and the columns took the width the second semester now has.

## Risks / Trade-offs

- [The programme and the class over the years hang on the spelling of a class's name] → both are computed in one place, the class page names the programme and the entry year it reads, and a class without a programme only loses the board.
- [A teacher loses the right to restructure their own curriculum from one day to the next] → today only Gerald, who is admin, has entered curricula; the pages say who changes the frame.
- [A block moved by a class into a grade whose lesson plans do not hold it] → as with taking in today: the panel counts it as not planned, the plan of the school's grade still holds its entries.
- [Entering four regulations by reading the RIS can go wrong unnoticed] → the source is written on each legal competence, each programme is entered whole and then checked by Gerald against the regulation in a sample of three subjects before the next one starts; the nightly backup is the way back.
- [Programmes without classes on htl.dev (all but `hif`) are entered and never shown for a class] → they show as the school's standard, which is what an admin plans on.
- [Thirteen and more rows in six colour families] → the tile carries the name; neighbours of one family are accepted (Gerald's entry names this).
- [The board's overlay of arrows drifts when the grid reflows] → it is laid out from the bricks' measured boxes after every render, on resize and after fonts load; the departure is also written on the brick.

## Migration Plan

1. Archive `subject-curriculum`, so `curriculum-grades` is a main spec.
2. `067-class-curriculum.sql`: the new tables and columns, `course_block` moved over and dropped, in one transaction. Run on a copy of the htl.dev database first.
3. Deploy to htl.dev after a backup. Check: `5ahif`, `5bhif` and `5chif` still list Kubernetes if they had taken it in, now as a departure.
4. Enter the programme `Informatik` and its subjects; Gerald checks; then the other three.
5. Rollback: restore the backup and deploy the previous image.

## Open Questions

- The codes and names of the four programmes as the school writes its classes (assumed `hif`, `hitm`, `hel`, `hbg`), and the annex of each: read from the RIS and confirmed by Gerald when the data is entered (task 9.1).
- The German words of the board beyond those the mock fixes; settled with the UI work.
