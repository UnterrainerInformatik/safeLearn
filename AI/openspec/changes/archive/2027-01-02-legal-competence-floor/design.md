## Context

See `proposal.md` for the motivation and Gerald's decisions of 2027-01-02. What exists:

- Legal competences hang on the curriculum; competences on a line (`line` row, migration 068), each with its legal competence; a block covers competences per line (`line_block_competence`); a line uses a block or not (`placesOf(...).used`, `subject-blocks`).
- A teachers' line has a name and owners; a class's own copy is a `line` row without a name that carries the class over its years. `effectiveLine` answers what holds for a class in a subject today; `followersOf` answers the classes of a teachers' line, the default line included.
- `subjectOf` in `exam/curriculum.js` already derives, per grade and legal competence of one line: `none` (no competence), `uncarried` (competences no block covers), `missing` (competences only unused blocks cover, `missingOf`). The first page prints them per grade. `carriersOf` answers the used blocks per competence.
- The board (`exam/class-board.js`, `subjectOf` there) builds a subject for the school, a line or a class; its sheet lists the subject's legal competences.
- Pages of a programme are registered in `exam/routes-board.js` with `teacherPage`; the bar's Planning list is `planningEntries` in `exam/bar.js`.

## Goals / Non-Goals

**Goals:**

- One derivation of the floor that the page, the two counters and the MCP tool all read, so that they cannot disagree.
- No stored state and no migration.
- The page is read-only and cheap enough to compute at every request.

**Non-Goals:**

- No forecast, nothing about held or assessed, no notification, no refusal (see proposal, "Not in this change").
- No rebuild of the first page's statements per grade; they stay and keep their wording.

## Decisions

### 1. One module `exam/floor.js` with three readers

- `floorOfLine(db, curriculumId, lineId)` → `{ withoutCompetence: [legal], notCarried: [{ legal, competences: [{ id, label, name, blocks }] }] }`, built from `legalCompetencesOf`, `competencesOf`, `carriersOf` and `missingOf`. A legal competence is not carried when it has competences and none of them is in `carriersOf`; each competence then carries the unused blocks `missingOf` names, or none ("covered by no block yet").
- `floorOfCurriculum(db, curriculumId, who)` → the teachers' lines (with `followersOf`, the default flag, `followed`) and the copies of classes, each with `floorOfLine`.
- `floorOfProgramme(db, programmeId, who)` → the subjects in the programme's order, each with `floorOfCurriculum`, the flag "outside the table of lessons" per legal competence (from the programme's weekly lessons per grade), and the summary.

`subjectOf` of the first page and of the board call `floorOfLine` for their counts instead of counting `told` again. Alternative considered: derive the counts in the client from `told` (first page) — rejected, because the board has no `told` and three derivations would drift.

### 2. "Not carried" is defined over competences, not over the existing per-competence statements

`uncarried` and `missing` stay statements about a competence. The floor's second finding is a statement about the legal competence: all of its competences are uncarried or missing. A legal competence with one carried and three missing competences is met; the three are still told where `subject-blocks` tells them. This keeps the floor at "at least one", as decided, and keeps the page short.

### 3. Which classes count as planned for themselves

A class's copy is listed when it is the line that holds today (`effectiveLine`) for a class over its years that has a class in the current school year and belongs to the programme (`classesOfProgramme`). Ended stretches (`line-takeover`) are history and are not checked; a class that has left the school is not listed. The copy is shown only to a session that sees the class (`seesClass`), as every read of a class's copy is; the teachers' lines are every teacher's to read (`curriculum-lines`).

"Followed by no class" for a teachers' line means `followersOf` is empty, whatever the session sees: whether a line is a draft must not depend on who looks. The classes named beside a followed line are filtered by what the session sees.

### 4. The page

Address `/exam/programmes/<id>/coverage`, data at the matching JSON route beside the board's, both behind `teacherPage`/the board's gate. Rendered by a new client module `exam/client/floor.js` in the teacher shell with `current: "coverage"` for the bar. It is a list, not a grid: one section per subject with the subject's tile as on the board, inside it one entry per line or class, inside that two short lists. Entries with nothing below the floor are one line. The lines no class follows sit in a closed `<details>` per subject, whose summary carries their count and says how many are below the floor, so that drafts do not drown what is taught.

Links: a line → `/exam/curricula/<id>?line=<lineId>`; a class → `/exam/classes/<classId>/curriculum` with the subject chosen; a legal competence → the same address with that legal competence opened in the sheet, as those pages' addresses carry choices today (task 1.2 checks the parameter names).

The English word for the page is "Coverage" because Gerald chose "Abdeckung"; in specs and code the thing is the **floor**, because `competences` already uses "coverage of a legal competence" for what was assessed in a course. The page's first sentence says which of the two it is.

UI work with the skill `impeccable`, keeping the look of the board and the curriculum's pages (`gaps.md`: "liked as it is").

### 5. The counters

The first page's band gets one line after the line chooser: "1 gesetzliche Kompetenz ohne Kernkompetenz · 1 ohne genutzten Block", each part left out at zero, linking to Coverage of each programme that holds the curriculum (`programmesHolding`; usually one). The board's subject sheet gets the same line above the legal competences, for a line's subject and for a class; its link goes to the board's programme. Both are plain text with a link, announced as text.

### 6. The bar

`planningEntries` gets a fifth entry `coverage` with the programme the board entry resolves (the chosen class's programme, else the first), left out without a programme. `pages: ["coverage"]` marks it.

### 7. MCP

`check_competence_floor({ programmeId } | { curriculumId })` in `exam/mcp-tools/programmes.js`, answering `floorOfProgramme` or `floorOfCurriculum` as they are, with the caller's scope for classes. Listed among the tools that only read in the server's instructions and on the `/ai` page. The name follows `check_references`, `check_questions`, `check_results`: a read that tells what is not in order.

## Risks / Trade-offs

- [A programme with 14 subjects, several lines each, computed per request] → `floorOfLine` is four indexed reads per line; task 2.4 measures the page's data for the largest programme of the test fixture and of a copy of htl.dev's numbers, and caches nothing unless that is slow.
- [A curriculum that no programme holds is on no page] → its first page still shows the counter, and the tool takes a curriculum. Such a curriculum is taught in no class of a programme.
- [A curriculum held by two programmes is listed on both pages] → intended: the AV of either sees it.
- [Fresh lines raise many findings] → they sit in the closed group "followed by no class" and are counted apart.
- [On htl.dev the page may show many findings at once on the day of the deploy] → that is the state of the lines, told for the first time; the rollout task reads it over MCP and reports the numbers to Gerald.
- ["Coverage" is read as "what was assessed"] → the page's first sentence and the tool's description say what is checked and what is not.

## Migration Plan

No data step. Deploy as usual; rollback is the previous image, nothing to undo.
