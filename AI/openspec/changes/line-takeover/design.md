## Context

See proposal.md for the motivation. What shapes the approach:

- `class_line (letters, entry, curriculum_id) → line_id` holds one row per class over its years and curriculum; no row means the curriculum's default line. `effectiveLine(db, cohort, curriculumId)` in `exam/lines.js` is the one function that answers a class's line, and it takes no day. Its readers are `lineIdOfCourse` (`competences.js`: what a course owes, what a column assesses, the ticks a write may name), `course-scope.js` (the blocks a course is shown), `curriculum.js` and `class-board.js`.
- A class's own copy is a row of `line` without a name, with `class_letters`, `class_entry` and `cut_at`. The unique index `line_class` allows one copy per class and curriculum. `followLine` overwrites the row of `class_line` and deletes the copy; `withLineChange` cuts a class loose before its first own write and snapshots for Undo.
- A copy of a line holds the same competences under the same ids (`line_competence.competence_id`), so a tick of a gradebook column counts in every line that holds its competence. Two lines that are no copies of each other meet only in the legal competences (`line_competence.legal_id`).
- The facts have days of their own: `plan_entry.date` with `held_by`, a column's date, a sitting's `opens_at`. `heldUntil` and `assessedUntil` (`class-board.js`, `competences.js`) already read them over all courses of a class over its years, closed years included.
- A result belongs to a student by `username` (`manual_entry.username`, an attempt's user). `getCourse` accepts `course.lineId` as an override of the line a course reads, which `lineIdOfCourse` honours.
- A class over its years is read from names and school years (`study-programmes`); `yearsOfCohort` and `afterSemester` in `class-board.js` answer which semester a day falls in for a class, also for a school year the instance does not hold.

## Goals / Non-Goals

**Goals:**

- One new fact: the day a class's choice of a line holds from. Everything else is derived from it.
- No stored data changes at deploy, and nothing reads differently until a class changes its line from a day on. The one exception is wanted: results of earlier years start to count.
- The past of a class is closed by data, not by a rule every reader must remember: an ended stretch holds a copy nobody writes.
- One function for the comparison, used before the change (a candidate line), after it, on the page and over MCP.

**Non-Goals:**

- A change dated in the future (decision 3).
- Finer than a day, and a history of single blocks or competences: the unit that has a time is the line of the class.
- Deriving "done earlier" in a course from what an earlier year held. The comparison names the blocks; the course marks them with the function it has.
- Merging two lines' competences into one state per legal competence. The comparison shows both sides; the gradebook keeps reading the line that holds today.

## Decisions

**1. `class_line` gets `from_date` in its key; the empty text means "from the start".**
Migration `070` rebuilds `class_line` with `from_date TEXT NOT NULL DEFAULT ''` and the primary key `(letters, entry, curriculum_id, from_date)`. Every row of today gets `''`. A stretch runs from its `from_date` to the day before the next row's; the last one is open. A class with no row at all follows the default line for all time, as today.
`effectiveLine(db, cohort, curriculumId, date = today)` takes the row with the greatest `from_date <= date`. ISO days sort as text, and `''` sorts before every day.
Alternative considered: `until` beside `from`. Two columns that must agree, and a gap or an overlap becomes possible.

**2. Ending a stretch closes it as a copy of the class.**
When a change from day D is written, the stretch that ends is made independent of everything that can still change:
- It followed a teachers' line, chosen or the default: a copy of that line as it stands is made (`copyHeld`), owned by the class, with `copied_from`, `copied_from_name`, `cut_at` and the new column `line.closed_at`, and the ended row points to it. A class without any row gets its first row (`from_date ''`) for this.
- It was the class's own copy: the copy stays and gets `closed_at`.
- It followed no line (a curriculum without lines): an empty copy, so the board still knows there was a stretch.
`closed_at` is what refuses writes: `withLineChange` and every write that takes a line id refuse a line with `closed_at`, naming the day. The unique index `line_class` goes and becomes a plain index; "the class's copy" is from now on found through `class_line` for today, never by class and curriculum alone. Every place that uses the old lookup is changed (task 1.2 lists them).
The competences of a closed copy are the same competences as the line's (same ids), so ticks keep counting, and `lossOf`'s "no other line holds it" sees closed copies as holders: a competence that only an earlier stretch of the class held is not lost by a later way back.
Alternative considered: keep pointing at the teachers' line and store nothing. Then an owner who moves a block of grade 4 next year changes the past of every class that once followed the line, which is the fault this change is for. Alternative considered: version every line. Far more than one class's past needs.

**3. The day lies between the start of the stretch that holds today and today, and in no closed school year.**
Refused: a day after today, a day on or before the `from_date` of the stretch that holds today (a class changes at most once a day, and never behind an earlier change), and a day in a closed school year of the class. Within that, any day, also one before lessons already held: facts do not move, the day only says which line the plan is read by.
A future day is left out: the stretch until then would have to keep following the live line and be closed on the day by a job or lazily by the first read, and the copy of decision 2 would have a second way to come about. "From grade 5 on" is entered in September with the first day of the school year.

**4. Choosing a line has two forms, and the old one keeps its meaning.**
- Without a day: the line replaces what holds today, for the whole stretch that holds today. This is `followLine` as it is, limited to the last row of `class_line`: it asks for confirmation when that stretch is the class's copy and names what goes. Earlier stretches are not touched.
- With a day: `changeLineFrom(db, cohort, curriculumId, lineId, date, by)`: close the ending stretch (decision 2), insert the new row. Nothing is lost, so nothing is confirmed. The answer carries the comparison's counts.
The page proposes the second form with today as the day once the class has held or assessed anything in the subject during today's stretch, else the first.
`cutLoose` is unchanged in meaning: it replaces the line of today's stretch with a copy.

**5. Correcting the last change.**
- `moveLineChange`: set the last row's `from_date` to another day within the limits of decision 3 (reckoned against the row before it). Nothing else changes; the closed copy stays as it stood when the change was made, and its `closed_at` stays the day it was made.
- `takeBackLineChange`: delete the last row. The stretch before it holds again to today. If its closed copy was made by decision 2 from a teachers' line that still exists, and nothing else refers to the copy, the copy is deleted and the row points to that line again: the class follows it as before. Else the copy is reopened (`closed_at` null) and the class is planned for itself on it. If the class has cut itself loose since the change, its copy of the last stretch goes with the row; then the call needs `confirm` and names what goes, as the way back does (`lossOf`).
Undo right after a change with a day is `withLineChange`'s snapshot, which now carries `class_line` rows with their `from_date` and the closed copy.

**6. A course reads the line of its school year.**
`lineIdOfCourse(db, course)` passes a day: for a course whose school year has ended, the last day of that year; else today. Everything that goes through it follows: what the course owes, the blocks it is shown, what its columns assess, which ids a tick may name. A change within a school year therefore holds for the whole course of that year: the course owes what the new line teaches in its grade.
Ticks of the course's columns for competences only the earlier line held stay stored and do not count in the course, which is the rule `curriculum-lines` already has; the comparison (decision 8) reads them by their stretch.
Alternative considered: a course split at the day, owing the first semester by one line and the second by the other. The gradebook, the panel and the lesson plans all work on a course and a grade; a split course would need a day in each of them.

**7. The board draws a semester by the line that held on its last day.**
`boardOf` for a class resolves, per subject, the stretches of the class and assigns each semester column a line: the one that held on the column's last day, and today's line for the running and the later semesters. `subjectOf` is called once per distinct line and the columns are stitched:
- a column of an earlier line shows that line's blocks there, with held and assessed by that line's links, and says which line;
- a block today's line places in a column drawn by an earlier line is not drawn there. If the class has not held all of it, it goes into `open` (the blocks open from a takeover), which the subject's row head counts and the sheet lists. Placing such a block into a semester from the change on is an ordinary own change of the class and cuts it loose;
- in the semester the change falls in, the blocks of the earlier line that stood there and of which something was held before the day are drawn too, marked as of the earlier line, unless today's line has them there itself;
- a block can so stand twice, in the past where it was held and later where today's line has it; the later brick's filling says held, since held counts whatever the place.
Moving, taking or leaving a block in a column of an earlier line is refused (the write would go into a closed copy), and so is moving a block of today's line into such a column.
The row of competences and the legal competences in the sheet follow the same assignment.

**8. The comparison is one pure read: `compareLine(db, cohort, curriculumId, { lineId, date })`.**
A new module `exam/takeover.js`. `lineId` and `date` default to the class's last change; with a candidate line and a day it answers what the change would give. It reads the stretches before `date` and the target line, and answers:
- `legal`: per legal competence of the curriculum, `had` (the competences the earlier stretches held under it, each with whether a column of the class's courses dated before the day and within that stretch assessed it, read with that stretch's line through `course.lineId`) and `expects` (the target's competences under it, each `assessed` (the same competence id is assessed before the day), `ahead` (a block that covers it in the target stands in a semester not over on the day, or none covers it and its taught grade is not over) or `open`), and `covered`: whether anything under it was assessed before the day.
- `blocks.open`: blocks the target uses in a semester over on the day (`afterSemester`), not wholly held, with the numbers.
- `blocks.held`: blocks the target uses in a semester not over on the day that the class has wholly held.
- `blocks.dropped`: blocks of which the class held something that the target does not use.
Competences without a legal competence are listed under a group of their own. Nothing is stored. `boardOf`'s `open` of decision 7 is `blocks.open` of the last change.

**9. Assessed earlier is a second lookup beside the course's own.**
In `competences.js`, beside what the course's columns assess:
- `earlierOfStudents(db, course)`: for the usernames of the course's students, the competences assessed for them by results in courses of the same curriculum in school years that started earlier, whatever class; each earlier course is read with its own line (decision 6), a competence is matched by its id, and the answer keeps the school year and the class's name of the latest such result. One query per earlier course of the curriculum that holds a result of one of these students, not per student.
- `earlierOfClass(db, course)`: the competences a column of an earlier-year course of the same class over its years assessed with a result.
The rules of `competences` are then: a student is assessed when the course's own columns or `earlierOfStudents` say so; a competence the course owes, not assessed in the course and in `earlierOfClass`, is told as assessed earlier, and a student without a result of their own is missing it. The coverage per legal competence is built on these and needs no rule of its own.
No value of an earlier result leaves the function: the gradebook of another teacher's year is not opened by this, only the fact, the year and the class.
Alternative considered: by the class over its years alone. Gerald chose the username: a student who repeats brings their assessments along.

**10. MCP: the day is a parameter, the corrections are tools of their own.**
`set_class_line` gets `from`. `compare_class_line` (read) wraps decision 8. `move_class_line_change` and `take_back_class_line_change` wrap decision 5; the second is listed among the tools that cannot be undone. `get_class_curriculum` carries per subject `history` (each stretch with `from`, `until`, the line's name or "own", `copiedFrom`, `closed`), per block `ofLine` where an earlier line drew it, and `open`. `get_gradebook` carries `assessedEarlier` for the course and per student.

## Risks / Trade-offs

- [A course of the year of a change reads the new line alone, so competences only the old line held stop counting in that gradebook] → the comparison lists them as had, with whether they were assessed; the sheet says so where the change is confirmed.
- [A block appears twice on the board, and a block of today's line may appear in no column] → the later brick says held; what appears nowhere is in `open`, counted at the row head. The browser checks cover both.
- [Closed copies pile up: one per change] → a copy is some dozen rows; changes are rare (a takeover, a substitute).
- [Dropping the unique index `line_class` breaks a lookup that relied on it] → task 1.2 reads every query on `line.class_letters` before the migration is written; the migration test runs the `curriculum-lines` and `subject-blocks` suites on an updated database.
- [Results of earlier years read for every gradebook page cost time] → one query per earlier course, limited to the course's students; measured on a copy of the htl.dev database in task 5.5.
- [A username that was given to another person would carry assessments over] → the realm never reuses usernames today; noted in `architecture.md` as an assumption.
- [`moveLineChange` moves the day while the closed copy stays as made] → the copy is "the line as the class had it", whatever the day; the page says "Stand vom" with the day the copy was made.

## Migration Plan

Migration `070`, in one transaction: rebuild `class_line` with `from_date` (every row `''`), recreate its triggers and index, drop the unique index `line_class` and create the plain one, add `line.closed_at`. Its report line counts the choices carried over. No data step, nothing to do on an instance. Rollback is the database backup taken before the deploy, as for every migration; the old code cannot read the new key.

## Measured (task 5.5, 2027-01-01)

On a local copy of the htl.dev database (schema 69, migrated by `070` without a finding: 1 choice of a line carried over, 1 school year, 7 courses with a curriculum, 31 columns), three reads per course:

- As it is, no earlier year: the gradebook's overview 21 ms median, 54 ms at most; missing and coverage alone 13 ms median, 25 ms at most.
- With a next school year simulated on the copy (the classes of grades 1 to 4 moved up with their rosters, 4 courses, each with one earlier course of the same class; 2 competences told as assessed earlier for a course, 40 pairs of student and competence): the overview 48 ms median, 78 ms at most; missing and coverage 39 ms median, 51 ms at most.

One earlier year costs about 25 ms per read at this size. Nothing is cached; with five years of a class the read stays well under a second.

## Open Questions

- ~~The German word for an ended stretch on the page.~~ Settled in the UI pass: the working text stays, "bis 12.09.2027: Standard, Stand vom 13.09.2027" - "Stand vom" is what a teacher says of a copy of a plan, and it needs no new word for the stretch itself.
