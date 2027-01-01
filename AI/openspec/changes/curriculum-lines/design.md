## Context

See proposal.md for the motivation. What shapes the approach:

- Today `competence` rows belong to a curriculum (the school). A class's layer is three things: `class_block` (a place of its own), `class_competence` (another wording, or struck) and `competence.class_letters`/`class_entry` (a class's own competence). All are keyed by the class over its years, `(letters, entry)` (`cohortOf`).
- "What a block carries" is derived in `carriersOf` from `competence_page` and `competence_setup`. The board, `owed` and the assessed filling read it.
- Gradebook ticks (`assessment_competence`, `test_competence`, `result_competence`) name `competence.id`, also in closed school years, whose rows triggers protect.
- Live data is small: `WMC` 27 competences and 19 blocks, `POSE` 15 and 5, one class with two moved blocks, no changed, struck or own competence seen.
- Gerald's decisions of 2027-01-01 (`AI/use-cases/gaps.md` and this session) fix the behaviour; this document fixes how it is stored.

## Goals / Non-Goals

**Goals:**

- One mechanism for "a teacher's line" and "a class's own planning": both are lines.
- Gradebook ticks survive a copy, cutting loose, going back and a change of line without being rewritten.
- `owed`, the board's fillings and the curriculum's pages keep their results for today's data after the migration.

**Non-Goals:**

- Blocks outside the school's standard, and a line that leaves a block out (`subject-blocks`, backlog).
- A date on a class's line, and comparing two lines for a class (`line-takeover`, backlog).
- Checking that every legal competence has a competence in a line.
- Changing lesson plans (`lesson-forecast`): they stay per curriculum and grade.

## Decisions

### 1. A class's copy is a line

A `line` row is either a teachers' line (it has a name and owners) or a class's line (it carries `class_letters`, `class_entry`, `copied_from` and `cut_at`, and no owners). Everything a line holds hangs on `line.id`, so reading "what holds for this class in this subject" is one lookup of the effective line and then the same queries for everybody.

- `class_line (letters, entry, curriculum_id, line_id)`: the line a class follows, or its own. No row: the class follows the curriculum's default line (`curriculum.default_line_id`); no default line: the school's places and no competences.
- Cutting loose = copy the effective line into a class's line and point `class_line` at it, in the transaction of the first change. Going back = point `class_line` at a teachers' line and delete the class's line.

Alternative considered: keep `class_block`/`class_competence` as departures on top of a line. Rejected: Gerald decided that a replanned class holds a copy and follows no more, and two mechanisms would have to be read together everywhere (`placesOf`, `competencesOf`, `owed`).

### 2. A competence's identity is separate from a line's wording of it

`competence` keeps `id` and `curriculum_id` alone. What a line says about a competence is `line_competence (line_id, competence_id, position, name, description, semester, grade, legal_id, written_*)`, unique per `(line_id, competence_id)` and per `(line_id, name)`. A copy of a line copies its `line_competence` rows with the same `competence_id`.

So gradebook ticks keep pointing at the same id before and after a copy, and "the same competence in two lines" needs no origin pointer: it is the same id. A competence created in a line gets a new id; a line has no way to take a single competence of another line (only the copy does).

- A tick of a column counts for a course when the competence is in the course's class's line. A tick for a competence the line no longer holds stays stored and counts again when the class follows a line that holds it.
- Removing a competence from a line deletes its `line_competence` row, its links and its page ticks in that line. When no line holds the id any more, the `competence` row goes, and with it the gradebook ticks (as removing a competence does today). The answer says how many ticks went.
- Labels are per line: the number of the legal competence and the place among that line's competences of it. A class's copy that removes `5.2.4` relabels `5.2.5`. This gives up "no label of the class differs from the school's": a class that plans for itself has its own list.

Alternative considered: copy competences to new rows with an `origin_id` and rewrite the gradebook ticks at each copy. Rejected: it rewrites rows of closed years and makes going back lossy.

### 3. Links and ticks are per line

- `line_block_competence (line_id, block_id, competence_id)`: a block covers a competence. Both must belong to the line's curriculum, and the competence to the line.
- `competence_page` and `competence_setup` get `line_id` in their key. A tick is accepted only when a block that holds the page (or the online test) in the curriculum covers the competence in that line. Removing a link removes the ticks of that competence on the block's pages and tests unless another block that holds the page still covers it.
- `carriersOf` is replaced by a read of `line_block_competence`. `ticksOf` and the derived competences of an online test take the line.

### 4. Places: a line stores departures from the school

`line_block (line_id, block_id, grade, semester, by, at)` replaces `class_block` one to one: a row that equals the school's place is never stored, and the trigger that removes a departure when the school moves onto it is kept. A class's line copies the rows of the line it is cut from. `placesOf(db, curriculumId, line)` takes a line instead of a cohort.

### 5. What a course owes

Unchanged in shape, read from the class's effective line: the competences the line teaches in the course's grade (own grade, else that of the legal competence), without those covered only by blocks the line places in another grade, plus those covered by a block the line places in the grade and the school in another. "Struck" no longer exists: a class's line does not hold what the class does not teach.

### 6. Rights in one function

`mayChangeLine(db, session, line)`: an admin; for a teachers' line one of its owners; for a class's line whoever may change the subject in that class today (`teachesIn`, as now). The same gate is used for a class that still follows: a write on the board of a class is checked against the class (`teachesIn`), then cuts loose. Page and test ticks follow this gate (today every teacher ticks).

A migrated line has no owner and is the admin's until owners are entered; a line may be left without owners only by an admin.

### 7. The board shows a line as "the school, with this subject in the line"

A line belongs to one subject; the board shows a programme. The view of a line shows every subject of the programme: the line's subject in the line's places with its arrows and its competences, every other subject as the school has it and not changeable. No key date, as for the school. The address carries `line=<id>`.

### 8. The curriculum's pages get a line chooser

The first page and the page of a grade show competences, links and ticks of one line: the class's line when opened from a course, else the default line, else the first by name; a chooser changes it and the address carries it. Blocks and legal competences stay the school's and are shown whatever line is chosen. The look of these pages is kept (Gerald, 2027-01-01); UI work with the skill `impeccable`.

### 9. MCP

Lines are addressed by `lineId`; a class's planning by `classId` and `curriculumId`, which resolves to the class's line and cuts loose on a write. `set_class_competences` goes; `set_competences`, `set_competence_ticks` and the new `set_block_competences` and `set_line_block` take either address. `set_class_block` stays as the class form of `set_line_block`. `rename_curriculum` changes name and full name alone.

## Risks / Trade-offs

- [The migration rebuilds `competence`, `competence_page` and `competence_setup`] → run it on a copy of htl.dev first; the migration reports the counts (lines created, links derived, ticks kept, classes cut loose), and a test compares `owed` and the board's carried competences before and after on the copy.
- [A block whose online test derives a competence from a page of another block loses that competence on the board] → the migration reports the online tests in curricula with competences (htl.dev: none); the teacher adds the link.
- [Cutting loose by the first change may surprise] → the change is announced with the line's name and Undo; Undo of that first change restores following.
- [Going back drops a class's own competences and, when no other line holds them, their gradebook ticks] → the confirmation names the competences and the number of ticks.
- [Labels differ between lines] → every page names the line it shows; the gradebook of a course shows its class's labels.
- [Ticks now need the right to change the line] → a teacher who is not an owner is told who is, and can copy the line.

## Migration Plan

1. One SQL migration (next number after 067), `foreign_keys: off`, with a `report` line. Per curriculum with competences: create the line `Standard` without owners, set it as default, move the competence columns into `line_competence`, derive `line_block_competence` from today's ticks on the block's pages and from the own ticks of its online tests, add `line_id` to the ticks. The derived competences of an online test are not stored and are left out: they come from ticked pages, which give their own block the link, and no instance holds an online test in a curriculum with competences today (htl.dev: none).
2. Per class over the years with `class_block`, `class_competence` or own competences in a curriculum: create a class's line as a copy of the default line, apply the departures (places; wording; struck = not in the copy; own = in the copy alone), point `class_line` at it.
3. Drop `class_block`, `class_competence`, `competence.class_letters`/`class_entry` and their triggers.
4. Rollback: restore the database backup the deploy takes (`exam-backups/`); the migration is not reversible in place.

Deploy order as always: safeLearn first, then merge into secureLectures.

## Open Questions

- The German word on the pages: "Vorlage" (Gerald's) for a teachers' line and "eigene Planung" for a class's. Can be changed in the language files at any time.
