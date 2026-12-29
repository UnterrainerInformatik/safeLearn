## Context

See `proposal.md` for the motivation. What shapes the approach:

- **The source.** POSE (Programmieren und Software Engineering) and WMC (Webprogrammierung und Mobile Computing) are subjects of the federal Lehrplan der Höheren Lehranstalt für Informatik, Anlage 1.10 of BGBl. II Nr. 262/2015 in the version of BGBl. II Nr. 383/2021, in force for all five years since 2025-09-01; the amendment 2/2023 did not touch it. HTL Leonding changes only hours per week. The verbatim text of both subjects is kept in `reference/anlage-1.10-pose-wmc.txt` (extracted from the RIS consolidated version on 2026-12-29 and compared with the authentic gazette PDF).
- **Its shape.** Year → semester (Kompetenzmodul) → two to four sentences "Die Schülerinnen und Schüler können …" plus Lehrstoff. There are no competence areas in between. A curriculum of one subject and year therefore holds 2 to 8 competences, each belonging to a semester; the first year's belong to the whole year.
- **The curriculum's model.** Blocks belong to a semester; items are pages stored by path, texts, online tests and dividers. What a planned item brings along (`planned_setup`) is keyed by curriculum and path, "the same wherever the same page stands". A course's column is tied to its planned item by `course_planned`, a homework and a project to their handouts by path.
- **Exams.** Since `grade-mean-categories` an exam column has a kind (`determinationexam`, `requestexam`), a mode and covered categories, and a single result can carry its own (`assessment_cover`, `result_cover`). The kinds sit in a `CHECK` of `assessment`.
- **Decided with Gerald (2026-12-29):** any stored result counts as an assessment; the Lehrplan's text stays out of the core and comes in over MCP from a reference file of the instance's skills; the matrix stands always beside the bricks; a competence has a description shown on mouse-over.

## Goals / Non-Goals

**Goals:**

- One place per curriculum for the competences and their assignment, cheap to fill by an assistant and quick to correct by hand.
- A warning that is true and quiet: it names a student only when the class was assessed and the student was not.
- No stored state for the warning: it follows every tick and every result.

**Non-Goals:**

- A grade or a percentage per competence, and any change to how a proposal is computed.
- A catalogue of official curricula in the core, and sharing competences between curricula.
- Showing competences on the lesson plan's page, the lesson log or to students.
- History of ticks: a closed year tells nothing about competences, since the curriculum lives on outside the year.

## Decisions

### D1 Competences belong to one curriculum

Table `competence (id AUTOINCREMENT, curriculum_id → curriculum ON DELETE CASCADE, position, name COLLATE NOCASE, description, semester CHECK IN (1, 2) OR NULL)`, `UNIQUE (curriculum_id, name)`. `NULL` is the whole year. The number shown is the position plus one and is not stored. `AUTOINCREMENT` as on `curriculum_item`, so an id is never reused and Undo can restore a row under its id.

*Alternative:* a catalogue per subject shared by the curricula of all its years. Rejected: a curriculum is already "subject and year", the Lehrplan's competences are per semester, and a shared record would make a rename in one curriculum change another.

A name beside the description, because the Lehrplan's sentences are up to 190 characters long and a narrow column head, a dialog's box and a hover need a short handle. The assistant proposes the short name; the description holds the sentence verbatim, with the Lehrstoff if wanted.

### D2 A tick is keyed by curriculum and path

`competence_page (competence_id → competence ON DELETE CASCADE, curriculum_id, path, PRIMARY KEY (competence_id, path))`, index on `(curriculum_id, path)`. Like `planned_setup`, not by item id: the same page in two blocks is one thing to assess, and `set_curriculum`, which replaces all items, must not lose the ticks. Consequence: ticks of a page survive the removal of its last item and return with it. That is wanted (spec, "Removed and added again"); `exam/references.js` renames the path with every other stored path, and "Choose another page" copies them to the new path when that has none.

Online tests have no path: `competence_setup (competence_id, setup_id → planned_setup ON DELETE CASCADE)` holds their own ticks.

### D3 An online test's competences are computed, not stored

`exam/planned-setup.js` already maps a presentation's path to its pool category (year, topic folder, unit number) to propose units. The same function, read the other way: for each `PRES` or `TECH` page of the curriculum with ticks (Gerald, 2026-12-29: a unit's folder holds presentations and technology sheets, and both carry competences; the proposal of units stays with the presentations), its category; an online test takes the ticks of every such page whose category equals one of its units or has one as an ancestor. Computed on read for the whole curriculum in one pass (a curriculum has at most a few hundred items). A hand-assembled online test of a course uses the categories of its questions instead of units.

*Alternative:* copy the ticks when the units are chosen. Rejected: Gerald's point is that a tick on the presentation is enough; a copy goes stale with the next tick.

### D4 What a column assesses is resolved in one module

New `exam/competences.js`, without DOM and without routes:

- `competencesOf(curriculumId)`; `ticksOf(curriculumId)` → by path and by setup, derived included;
- `assessedBy(courseId)` → per column `{ inherited, own }`, resolving in this order: `course_planned` row (path or setup), handouts (`homework_handout`, the project's and the test's handout paths), a hand-assembled online test's question categories; plus `assessment_competence (assessment_id → assessment ON DELETE CASCADE, competence_id → competence ON DELETE CASCADE)`. Only competences of the course's current curriculum are answered, so a column's own ticks of a former curriculum stay stored and silent, as covered categories the course does not use do. An online test's column is not a row of `assessment`: its own ticks stand in `test_competence (test_id → test ON DELETE CASCADE, competence_id …)`. Such a column has no dialog, its header being a link to the test, so they are set by `PUT /tests/:id/competences` and over MCP only;
- `result_competence (result_id → manual_entry ON DELETE CASCADE, competence_id …)` with a flag on the result that it has its own (an own empty list must be told from "follows the column"): `manual_entry.own_competences INTEGER NOT NULL DEFAULT 0`;
- `missingIn(courseId)` → `{ notAssessed: [competence], students: { [id]: [competence] } }` by the rule of the spec: opened by a non-exam column with at least one result, closed for a student by a result in any assessing column. Results come from the sources `exam/gradebook.js` reads for the sheet (manual entries, submitted attempts, paper results), through one helper there that answers "has a result" per column and student, so both stay in step.

The sheet's payload, the student record and `get_gradebook` call `missingIn`; nothing is stored. Closed-year triggers on the new tables follow `assessment_cover` (061).

### D5 The third exam kind

Kind `teacherexam`, English "oral exam required by the teacher", German `Mündlich (vom Lehrer verlangt)` as Gerald named it; it behaves exactly like `requestexam`. `examKinds` in `exam/grading.js` gains it; every `IN ('determinationexam', 'requestexam')` in code and SQL goes through that list or is extended. The `CHECK` of `assessment.kind` and the paired `CHECK` on `exam_mode` need the rebuild of 061 once more (new table, rows copied with ids, legacy rename, triggers recreated). The migration copies 061's statements and widens both checks; the migration test of 061 is the template for its test.

*Alternative:* a flag "oral" on `requestexam`. Rejected: the kind is fixed at creation and shown in the sheet and the record, and the three are three legal cases (LBVO).

### D6 The curriculum's page (UI brief, shaped with /impeccable)

Mode Operate, inside the established world of `DESIGN.md` ("Tabellenbuch": tables ruled by lines, one accent, colour never the only sign, fields save as they change, controls 32 px). Nothing new in look; the work is fitting a matrix into a page of bricks.

- **Job.** At a desk, after the assistant has filled competences and ticks: scan a semester and see which pages carry which competence, correct a tick, and spot a competence no graded work reaches. Typical 4 to 8 competences and 40 to 120 items; maximum 24 competences.
- **Competences section** before the semesters: a ruled list, number · name · semester, foldable, with the quiet add-row of a block's foot. Description edited in a popover at the row (the note popover of the sheet is the pattern), not in a dialog and not on another page.
- **Tick columns** as a fixed-width grid track at the right edge of the bricks' column, 32 px per competence, a hairline between the semester groups. One head row with the numbers, sticky under the top bar like the planning grid's head. The head is the only place that repeats; blocks do not repeat it.
- **Hierarchy.** A ticked box is the figure, an empty one recedes to a hairline square, so a column reads as a pattern down the page ("Don't weight every cell the same"). The block head's counts make a folded curriculum a summary matrix: blocks × competences.
- **Derived ticks** of an online test: the same place, a different shape (a filled dot in a dashed square) and `aria-disabled`, with the words "from the presentations and tech sheets of its units".
- **Hover and focus** on a number or a name: one popover component with name, semester, description; `aria-describedby`; Escape closes; a tap toggles it on touch. The head's number of a competence without graded work carries the warning mark of a dead item (a sign plus words).
- **Keyboard.** Bricks stay one stop each; the tick boxes are one further stop for the page with a roving focus, arrows as in the gradebook's sheet (`exam/client/brick-keys.js` and the sheet's arrow handling are the models).
- **Dragging.** The tick track is excluded from the brick's pick-up area; while a brick is carried its ticks travel with it.
- **Narrow.** Below the width at which bricks plus the track no longer fit (measured, not guessed: track = 32 px × competences), the track is replaced by a count chip per brick that opens a checklist popover. Teachers do not plan on a phone (`PRODUCT.md`), so this is a fallback that must not scroll sideways, not a second design.
- **Must not happen:** coloured competence chips, a second accent, a separate matrix page, a Save button, the track pushing a brick's title below 12 characters at 1280 px with 8 competences. If 24 competences do not fit beside the bricks at 1280 px, the page switches to the chip fallback; that threshold is computed from the measured widths.

*Alternative considered:* a switchable view or a page of its own (recommended at first for calm). Gerald chose the ticks always beside the bricks: one page, no mode. The cost, a busier page and less room for titles, is bounded by the narrow track and the fallback.

### D7 The sheet and the record

The mark sits in the name cell, which is already sticky ("The sheet keeps the student and the grade in view"), as a small sign with the count; its hover is the sheet's existing details-on-hover. The course's line "n competences not assessed yet" is a quiet line under the actions with a disclosure, not a banner: early in a year most competences are not assessed and that is normal. The column dialog's group reuses the exam dialog's category boxes; the exam cell's popover gains a second group of boxes and the existing "as the column" control resets both.

The client recomputes marks from the payload after each save by asking the server for the course's `missing` (one small request, debounced), not by duplicating the rule in the browser.

### D8 MCP

`get_curriculum` and `list_curricula` gain fields; `set_competences` (whole list, ids keep ticks) and `set_competence_ticks` (partial, per page or online test) are new and listed among the tools that change data, with `set_competences` named in the instructions as removing what is left out. `set_curriculum` is untouched on purpose: every existing caller keeps working and cannot wipe competences by leaving them out. The gradebook tools take `competences` beside `mode` and `categories`.

The Lehrplan's text is not a core skill. After the deploy, `reference/anlage-1.10-pose-wmc.txt` goes into the instance's Nextcloud skills folder with a short skill text that says how a curriculum's competences are taken from it (which semesters belong to which year, verbatim descriptions, short names proposed and confirmed by the teacher). The core skill that writes curricula only learns that competences exist and which tools write them.

## Risks / Trade-offs

- [Ticks added after results exist change who counts as assessed, backwards] → wanted (spec, "A tick added later"), and the reason nothing is stored; `docs-exam-module.md` says so.
- [A curriculum shared by three parallel classes: one teacher's tick changes the others' warnings] → the same holds for every item of a curriculum today; the planning change marks already record who changed it.
- [The online test derivation depends on the pool's category layout matching year, topic and unit number] → a test whose units match no presentation derives nothing; the teacher ticks it directly, and the curriculum's head marks a competence no graded work reaches.
- [A wide curriculum (many competences) crowds the bricks] → cap of 24, 32 px track, computed fallback to chips (D6).
- [Rebuilding `assessment` a second time, with some fifty triggers reading it] → the statements of 061 are reused verbatim, the runner checks every foreign key before the commit, and the migration test proves every column, result and note keeps its id.
- [`missingIn` on every sheet load] → one query per source for the course, joined in memory; a course has at most a few dozen columns and students. Measured in a unit test with a seeded course before the sheet uses it.
- [Hover-only description would exclude keyboard and touch] → focus and tap are part of the requirement and of the browser checks.

## Migration Plan

1. Migration `062-competences`: the five new tables, the flag on `manual_entry`, the rebuilt `assessment` with `teacherexam`. Only adds; every existing row reads as before, and no curriculum has competences until someone enters them, so nothing changes on any page.
2. Deploy safeLearn, merge into secureLectures as usual.
3. On the instance, after Gerald agreed: place the reference file and the skill text in the Nextcloud skills folder, then enter the competences of the existing curricula over MCP and propose ticks for their pages.

Rollback: the previous image runs against the migrated database as long as no `teacherexam` column exists (the old code does not know the kind); the new tables are ignored by it.

## Open Questions

- The exact German wording of the sheet's mark and the record's sentence ("Der Person fehlt eine Beurteilung folgender Kompetenzen: …") is settled while writing the i18n keys.
- Whether DDP's school-autonomous subjects ever get competence texts of their own is the school's matter; the model does not care where a competence's text comes from.
