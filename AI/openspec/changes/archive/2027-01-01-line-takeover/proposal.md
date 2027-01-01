Source: AI/open-proposals.md, entries **Nach den Vorlagen: eigene Blöcke und Linienwechsel** (its part **`line-takeover`: Linienwechsel mit Datum**; the part "Später, ohne Zuschnitt" stays there) and **Lehrplan über alle Schulstufen: was noch offen ist** (its part **Kompetenzen über die Jahre**, which was all that was left of it)

Use cases: `AI/use-cases/` UC-O1 to UC-O3, UC-M4; gaps 5 and 6 and the decisions in `AI/use-cases/gaps.md` (at a takeover, what a class has covered is told per legal competence; a student who repeats is an ordinary student of the grade). Gerald's answers of 2027-01-01: a class gets a history of its lines with a day ("line A until, line B from"); an assessment of an earlier school year counts for the student by username, whatever class it was made in, so a student who repeats brings their assessments along and a student who joins later has none.

## Why

A class holds one line per subject for all its years, and nothing that reads it knows a day. A new teacher who lets `5CHIF` follow their own line changes the picture of grade 4 with it: the blocks of grade 4 stand where the new line has them, and what was assessed under the old line's competences reads as not assessed. Worse, the old order is gone: the choice is overwritten, and a class that was planned for itself loses its copy with the competences and gradebook ticks only it held. So the one thing a takeover needs, the comparison of what the class had with what the new line expects, has nothing to compare. And what a student was assessed in last year does not count this year, although it is the same student and the same competence.

## What Changes

- **A class's line holds from a day.** Choosing a line for a class says from when: for the whole stretch that holds today (as until now), or from a day on. From a day on, the earlier line stays for the time before it, and nothing is lost: no lesson, no column, no tick, and no copy of the class.
- **What ended stays as it was.** The stretch that ends keeps the line as it stood on that day, as a copy of the class that nobody changes any more. Later changes of the teachers' line, of the default line, or the deletion of that line do not reach it.
- **Everything reads the line of its day.** A course of an earlier school year reads the line that held at the end of that year: its blocks, what it owed, what its columns assessed. The board of a class shows each semester by the line that held in it and marks the day of each change.
- **The comparison of the takeover**, before the change and after it: per legal competence what the class had and what the line expects, and per block what is open (the line teaches it before the day, and the class has not held it), what is held already (the line teaches it later), and what the class had that the line does not teach. Computed, stored nowhere.
- **The last change can be corrected**: its day moved, or the change taken back.
- **Assessments count over the years, per student.** A student is assessed in a competence also by a result of an earlier school year, in any course of the same curriculum, by their username. A competence the class assessed in an earlier year is told as assessed earlier instead of not assessed, and only the students without a result of their own are missing it. The gradebook says in which school year and class, and no value.
- **The board** shows the history of lines in the sheet of a subject, the change of line with its day and the comparison before it is confirmed, the blocks open from a takeover, and keeps earlier semesters from being replanned.
- **MCP**: `set_class_line` takes the day; new tools compare a class with a line, move the day of the last change and take it back; the reads of the class curriculum carry the history and what is open; reading the gradebook says what is assessed earlier.

Not in this change: a change of line dated in the future; marking what was held in an earlier year as done earlier in a course by itself (the comparison names those blocks, the course marks them as today); a lesson plan for a class's remaining matter (UC-O4); prerequisites checked against what was held; the forecast of coverage and the AV's list (UC-M5); another subject covering a legal competence; two regulations side by side; telling a student their own progress.

## Capabilities

### New Capabilities

- `line-takeover`: the history of a class's lines by day, what stays of a stretch that ended, which line a course and a column read, the correction of the last change, and the comparison of what a class had with what a line expects.

### Modified Capabilities

- `curriculum-lines`: the choice of a line holds from a day or for the stretch that holds today, instead of for all the class's school years; choosing another line from a day on removes nothing.
- `competences`: a student counts as assessed by results of earlier school years too, a competence the class assessed in an earlier year is told as assessed earlier, and the coverage of a legal competence follows both.
- `class-curriculum`: the board of a class shows each semester by the line that held in it, marks the changes of line, lists what is open from a takeover, and the sheet of a subject holds the history, the change with its day and the comparison.
- `mcp-planning-tools`: the day on `set_class_line`, the tools to compare, to move the day and to take a change back, and the history in the reads.
- `mcp-gradebook-tools`: reading the gradebook answers what is assessed earlier, for the course and per student.

## Impact

- **Database**: migration `070`: `class_line` gets the day a choice holds from, in its key; a class can hold more than one copy of a line in a curriculum (one per stretch), and a copy says when it was closed. No stored data changes: every choice of today holds from the start.
- **Server**: `exam/lines.js` (the line by day, the change with a day, closing a stretch, correction, Undo, the way back limited to today's stretch), a new module for the comparison, `exam/course-scope.js`, `exam/competences.js` (the line of a course's year, results of earlier years), `exam/class-board.js` (columns by stretch, what is open), `exam/class-curriculum.js` (no write into an earlier stretch), `exam/undo.js`, `exam/routes-board.js`, the gradebook's routes, `exam/mcp-tools/lines.js`, `programmes.js` and the gradebook tools.
- **Client**: `exam/client/class-curriculum.js` (history, the change with its day, comparison, marks, the open list), the gradebook's pages (assessed earlier), translations in both language files.
- **Docs**: `AI/use-cases/` (UC-O1 to UC-O3, UC-M4, `gaps.md` 5 and 6 and the open question on the takeover), `AI/architecture.md`, `AI/open-proposals.md`.
- **Instances**: no step at deploy. On htl.dev nothing changes until a class changes its line from a day on; the gradebooks of the open year start telling what was assessed in `2025/26`.
