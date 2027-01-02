## Context

Motivation and decisions: `proposal.md`. What exists and shapes the approach:

- A class over its years is `{ letters, entry }` (`cohortOf`, `exam/classes.js`); `entry` is the starting year. Nothing else is needed to find a regulation.
- `legal_competence` (063, 066) hangs on the curriculum with `UNIQUE (curriculum_id, name)`. Every reader goes through `legalCompetencesOf(db, curriculumId)` in `exam/competences.js`; writers are there too.
- `line_competence` (068) already holds `legal_id`, wording, grade and links **per line**, and `copyHeld` in `exam/lines.js` copies a line with the same competence ids. A line per regulation therefore needs no new link table.
- The default line is `curriculum.default_line_id`, read through `defaultLineId`. `class_line` holds a class's stretches (070).
- `programme_subject` (067) holds the table of lessons. It is read by `getProgramme`, `lessonsIn` and `taughtIn`, and by `programmesHolding` in `exam/curriculum.js`. No page writes it; `set_programme` and its route do.

## Goals / Non-Goals

**Goals:**

- One place that answers "which regulation, which table for this starting year".
- With one regulation and one table every answer stays as it is, checked against answers taken before the change.

**Non-Goals:**

- No regulation as a record above subjects and programmes: the two starting years are independent (Gerald, 2027-01-02), and subjects are shared by programmes.
- No editor for weekly lessons on a page; they are written over MCP as today.

## Decisions

### 1. Tables (migration 073)

- `curriculum_regulation`: `id`, `curriculum_id`, `from_year` (null for the first), `default_line_id`, who wrote it and when. Unique per curriculum and year, and one row without a year per curriculum (partial unique index).
- `legal_competence`: rebuilt with `regulation_id`, unique `(regulation_id, name)`, and `origin_id`. `curriculum_id` stays, checked by a trigger against the regulation's, so the queries by curriculum that mean all regulations stay simple.
- `line.regulation_id`, filled for teachers' lines and classes' copies alike.
- `programme_table`: `id`, `programme_id`, `from_year`, `source`; `programme_subject` is rebuilt with `table_id` in the place of `programme_id`. `programme.source` moves to the table.
- Triggers: a line's regulation is of its curriculum; `line_competence.legal_id` is of the line's regulation (in the place of "same curriculum"); a default line belongs to its regulation and has a name.

`curriculum.default_line_id` moves to the regulation and its trigger goes. SQLite may refuse to drop a column with a foreign key; then the column stays, is emptied and is read by nobody (task 1.2 settles it). Ids and the `sqlite_sequence` start of `legal_competence` are kept, the migration runs with foreign keys off as 068 did, and a report line says how many regulations and tables were made.

Creating a curriculum or a programme creates its first regulation or table in the same transaction.

*Alternative:* the model of `gaps.md`, one line that says per regulation which legal competence a competence belongs to. Dropped by Gerald's decision: a block has one place per line, so a topic that moves to another grade needs a second line anyway.

### 2. `origin_id`: which legal competences are the same

A copied legal competence carries the `origin_id` of the one it was copied from, or that one's id when it has none. Two are counterparts when `COALESCE(origin_id, id)` agree. It is a plain number without a foreign key, so it outlives the deletion of the original and works over three regulations and in both directions. It is used by copying a line into another regulation and by the comparisons (decision 6).

*Alternative:* matching by name. Rejected: a new regulation rewords, and two different ones can be named alike.

### 3. `exam/regulations.js`: one reading

- `regulationsOf(db, curriculumId)` and `tablesOf(db, programmeId)`: in order, each with `from` and `until`.
- `regulationFor(db, curriculumId, entry)` and `tableFor(db, programmeId, entry)`: the latest whose `from_year` is null or not after `entry`.
- `entryOfClass`: the cohort's `entry`, else the start of the class's school year.
- `rangesOf(db, programmeId)`: the breakpoints of a programme's tables and its subjects' regulations as ranges, for the board.
- `planStart`, `start`, `setFromYear`, `remove`: the step with its preview, the correction and the deletion. Preview and write share one plan function, so what is confirmed is what is done.

`legalCompetencesOf` takes the regulation's id instead of the curriculum's. Renaming its parameter and letting it refuse an id that is no regulation makes a caller that was forgotten fail in the tests instead of answering a mixture. `competencesOf` takes the regulation from its line.

### 4. The line decides, the starting year only where there is none

For a class with a line every reader takes the line's regulation; only a class without a line falls back to `regulationFor`. So labels, floor, forecast and gradebook of a class always agree with its competences, also for a class that chose its line before the regulation was started. Such a class is told so (`follows.otherRegulation`), and nothing is moved for it.

`effectiveLine` uses the default line of `regulationFor(entry)` where a class chose none. `followersOf` lists the default line's followers by the same rule. `followLine` and `changeLineFrom` refuse a line of another regulation than the class's; taking a change back and Undo restore what was, whatever its regulation, because they restore a state that existed. `createLine` with `copyOf` and another regulation runs `copyHeld` with `legal_id` mapped through `origin_id`; a row without a counterpart gets null and the grade it was taught in, as the trigger `legal_competence_gone_grade` does. `COALESCE(h.grade, taught_grade, grade)` of a mapped row may change with the new regulation, which is meant. `refuseOverLimit` runs after the mapping.

### 5. Programmes

`getProgramme(db, id, scope, { entry })` answers the subjects of the table for `entry`; without one the union over the tables, the newest first, for the checks "is a subject of the programme". `boardOf` passes the class's entry, or the start of the range chosen. `lessonsIn` and `taughtIn` take the same: for a class its table, for a line every table that overlaps its regulation's years, so a block can be placed where any class that follows the line has lessons.

Coverage works on the union. `outside` is asked per line: whether none of the tables that overlap its regulation's years names lessons in the grade.

### 6. Comparisons

`assessedOverStretches` reads each stretch by its own line and so by its own regulation. `compareLine` and `forecastOfClass` then translate each `legalId` into the regulation of the line told, through a map built once from `origin_id`; without a counterpart it is null. Assessments of a student from earlier years go by the competence's id and need nothing.

### 7. Pages

- **Regulations** (`/exam/programmes/:id/regulations`, `exam/client/regulations.js`): one row for the table of lessons and one per subject, one column per starting year, so a missing year is an empty cell with words in it. Starting is a dialog: year, table, subjects; then the preview; then the confirmation. On a phone each subject is a block of its own.
- **Curriculum's pages**: the regulation stands beside the line chooser in the band, only with two or more. A line in the address fixes the regulation; `?regulation=` is needed only for one without a line.
- **Board**: a select "Klassen mit Start" beside the programme and the layer, hidden while there is one range; `?from=` in the address. None on a class's board: its starting year is named in the heading.
- The look of the board and the curriculum's pages stays; the work runs with the skill `impeccable`.

### 8. MCP

Three tools in `exam/mcp-tools/programmes.js` for curricula and programmes together, because a package is one step. Existing tools take an optional `regulationId` or `tableId`, required only once there are several: an assistant that does not know of a second regulation is refused instead of writing into the wrong one.

## Risks / Trade-offs

- [During the overlap a change meant for everybody is made in two lines] → Gerald's choice (2027-01-02); nothing here keeps lines in step.
- [A forgotten reader mixes two regulations] → decision 3, and a fixture with two regulations run through every reader (task 2.5).
- [An assistant reuses an id for another legal competence, and the comparison matches the wrong two] → the description of `set_legal_competences` says when an id is kept.
- [A regulation started after its first classes: those without a choice follow no line until there is a default line] → the preview names them, the class's pages say why, and copying the old default line is one step.
- [A subject replaced by one of its own in a new table, such as `D_IF` for `D`, starts without lines] → said to Gerald with the question; lines are not copied across subjects.
- [Undo records of legal competences and programmes taken before the deploy] → Undo lives in memory and ends with the restart; check in task 1.2.
- [The rebuild of two tables] → rehearsed on a copy of the htl.dev database, counts before and after compared.

## Migration Plan

1. Rehearse 073 on a copy of the instance's database: same counts, `foreign_key_check` clean, and the answers of board, Coverage, curriculum and gradebook equal to those taken before.
2. Deploy; the migration runs at start. No step by hand.
3. Rollback: the previous image with the backup the exam module takes before it migrates (`backupBeforeMigration`, `exam/db.js`). Nothing else depends on the new tables until an admin starts a regulation.
