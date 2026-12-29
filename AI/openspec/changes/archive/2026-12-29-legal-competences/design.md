## Context

`curriculum-competences` (design D1 to D8) is applied and runs on htl.dev: table `competence` per curriculum, ticks by path (`competence_page`), on online tests (`competence_setup`), on columns (`assessment_competence`, `test_competence`) and on results (`result_competence`); `assessedBy` and `missingFrom` in `exam/competences.js` compute the warning; removal is undone through `keptCompetence` in `exam/undo.js`. The 13 competences entered on htl.dev are the Lehrplan's sentences.

Decided by Gerald (2026-12-29), not open here:

- a competence without a legal competence is allowed (school-autonomous subjects);
- removing a legal competence never removes competences or ticks;
- the gradebook's warning stays per competence;
- the limit stays at 24 competences per curriculum, and legal competences are limited to 24 as well;
- the German words are "Gesetzes-Kompetenz" and "Kompetenz".

## Goals / Non-Goals

**Goals:**

- Add the legal level without touching one existing id or tick.
- One label per competence, computed once, the same on every page and in every tool.
- A curriculum without legal competences looks and behaves as it does today.

**Non-Goals:**

- Ticks on legal competences, a grade or a percentage on either level.
- Sharing legal competences between curricula, or a catalogue of the Lehrplan in the core.
- Suggesting competences in the core: no LLM there.

## Decisions

### L1 `competence` stays, `legal_competence` is new

```
legal_competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id → curriculum ON DELETE CASCADE,
  position, name COLLATE NOCASE (1-80), description (≤ 1000), subject_matter (≤ 1000),
  source (≤ 300), semester (1, 2 or NULL), written_at, written_by, written_via,
  UNIQUE (curriculum_id, name))
competence.legal_id → legal_competence ON DELETE SET NULL, NULL allowed
```

`AUTOINCREMENT` for the reason of D1: Undo restores a row under its id. Description, Lehrstoff and source may be empty, like a competence's description; the migrated rows come without Lehrstoff and source. The 300 characters of `source` are my choice (the example is 58 long).

That both belong to one curriculum is checked in `exam/competences.js` and, as a backstop against any other writer, by two triggers on `competence` (insert, update of `legal_id`) that abort when the curricula differ. `ON DELETE SET NULL` is what makes "removing never removes" hold even when a curriculum's legal competence goes by another path.

*Alternative:* rename `competence` to `sub_competence` and give the new level the old name. Rejected: five tables, some twenty triggers and every query reference the name, and nothing is gained but a word.

### L2 The order is derived, positions stay one list

`competence.position` stays one sequence per curriculum. `competencesOf` orders by the legal competence's position, `NULL` last, then by `competence.position`, and `writeOrder` rewrites positions in that order after every change, so the stored sequence and the shown one never drift. A move names the target group and the place in it: `PUT /competences/:id/move { legalId, position }`; changing `legalId` alone appends to the new group. Moving a legal competence moves its group.

*Alternative:* a position per group. Rejected: `set_competences` sends one flat list "in the order sent", and a single sequence keeps that call and Undo's "back at its place" simple.

### L3 One label, from `competencesOf`

Every competence answered by `competencesOf` carries `number` (its place in the shown order, from 1, as today) and `label`:

- with a legal competence: `<number of the legal competence>.<place in its group>`, as `1.1`, `1.2`, `2.1`;
- without one, in a curriculum that holds no legal competence: the place alone, `1`, `2`, exactly as today;
- without one, in a curriculum that holds legal competences: `–.1`, `–.2`, named "without legal competence, 1" for assistive technology.

The client, the gradebook's payload and the MCP views take `label` from there and build none. A legal competence's own number is its place, from 1.

### L4 Removing and Undo

`removeLegalCompetence` deletes the row; the foreign key unlinks its competences, and the answer names them. `keptLegalCompetence` in `exam/undo.js` keeps the row and the ids of its competences; restore puts the row back under its id at its place and links those of the kept competences that still exist and still have no legal competence. It refuses, like every Undo here, when the name was taken meanwhile. The Undo of a removed competence (`keptCompetence`) also keeps its `legal_id`.

### L5 Coverage is one pure function

`coverageOf({ legalCompetences, competences, assessed })` in `exam/competences.js` answers per legal competence `{ state, assessed: [id], open: [id] }` with `state` one of `all`, `some`, `none`, or `empty` for a legal competence without competences. No count is turned into a share. It is called twice with different `assessed` sets:

- for the course: the competences assessed in the course (the complement of `missingFrom`'s `notAssessed`);
- for a student: the competences the student has a result for, as `missingFrom` already collects them (it returns that set as well from now on).

Nothing is stored; a closed year, a course without a curriculum and a curriculum without legal competences answer no coverage.

### L6 The migration turns every competence into a pair

`063-legal-competences.sql`: create the table and the column, then

```
INSERT INTO legal_competence (curriculum_id, position, name, description, semester, written_*)
  SELECT curriculum_id, position, name, description, semester, written_* FROM competence;
UPDATE competence SET legal_id = (SELECT id FROM legal_competence l
  WHERE l.curriculum_id = competence.curriculum_id AND l.name = competence.name);
```

Names are unique per curriculum on both sides, so the match is exact. No `competence` row changes but in `legal_id`. This runs on every instance, not only htl.dev: any curriculum that has competences today gets them doubled as legal competences. That fits htl.dev, where they are the Lehrplan's sentences; on the demo instance a teacher who entered own competences would have to remove the legal twins. I take that as acceptable since the feature is one day old.

### L7 The curriculum's page (UI brief, built with /impeccable on Fable)

Mode Operate, inside `DESIGN.md`; the patterns of D6 stay (ruled list, quiet add-row, popover at the row, fields save as they change, 32 px controls, one accent).

- **Job.** Read the Lehrplan's sentence, see the competences the teacher broke it into, add one, move one to another sentence, and spot a sentence nothing answers to.
- **Legal competence** as a calm group row: number · name · semester, its count of competences at the end. Sentence, Lehrstoff and source in the row's popover on hover, focus and tap; the same popover edits them. Name in place, as a competence's.
- **Competences** under it, indented by the number's width, labelled `1.1`; one add-row at the foot of each group and one at the list's foot for a legal competence.
- **Gap.** A legal competence without competences shows a sign and the words "no competence yet" in its row; the folded section's heading counts the gaps.
- **Without legal competence.** A last group with that heading, shown only while it has members. A curriculum without legal competences shows the flat list of today, without a group row.
- **Reordering.** Competences by dragging and by keyboard; at a group's edge the keyboard moves into the neighbouring group and announces group and place. Legal competences move with their group.
- **Tick columns.** Groups by legal competence with a hairline between groups (replacing the hairline between semesters); head with the labels. Width budget: `12.2` must fit 32 px in the head's type size, measured in Chromium and Firefox with 4, 12 and 24 columns at 1280 px; the computed switch to the count chip stays, and the chip's checklist is grouped.
- **Gradebook.** Column dialog and exam popover: the boxes under a small heading per legal competence. Mark's hover and the student's record: competences under their legal competence; the record shows the coverage word at each legal competence.
- **Must not happen:** a tick box on a legal competence, coloured groups, a second accent, a Save button, nested cards, the legal text shown in full in the list.

### L8 MCP

- `get_curriculum`: `legalCompetences` in order (`id`, `number`, `name`, `description`, `subjectMatter`, `source`, `semester`); each competence gains `legalId` and `label`; `number` stays a number.
- `set_legal_competences`: the whole list, like `set_competences`; an id keeps its competences, a left-out one is removed and its competences are unlinked. The answer names each removed one with the competences it let go. All or nothing.
- `set_competences`: an entry takes `legalId`. Left out: stays as it is, `null` for a new entry. `null`: unlinked. The answer comes in the shown order, which can differ from the order sent when groups were interleaved.
- `list_curricula`: `legalCompetences` as a count. `get_gradebook`: `legalCompetences` and `legalCoverage` for the course, and per student when students are read.
- Instructions: `set_legal_competences` among the tools that change data; it is not listed as irreversible, since it destroys no tick.

## Risks / Trade-offs

- [The backfill doubles competences that are not legal ones on another instance] → only curricula filled within the last day are affected; removing a legal competence costs nothing (L4).
- [After the migration a legal competence and its only competence carry the same name and text] → intended starting point; Gerald splits them.
- [Labels like `12.2` are wider than today's numbers in a 32 px column] → measured in both browsers before the layout is fixed (L7); the fallback threshold is computed from the measured width.
- [A flat `set_competences` call that interleaves groups answers another order than it sent] → said in the tool's description; `label` and `legalId` in the answer make it plain.
- [An older image against the migrated database] → it ignores the new table and column; competences it creates have no legal competence, which is a valid state.
- [`curriculum-competences` is not archived, and this change's deltas modify its requirements] → archive it first; this change's archive then finds them in the main specs.

## Migration Plan

1. Archive `curriculum-competences` (Gerald, fresh session).
2. Apply this change; migration `063` runs at the server's start.
3. Deploy only after Gerald agrees, then merge into secureLectures as usual and tell him.
4. Gerald splits the competences of POSE 3, WMC 4 and WMC 5 and completes Lehrstoff, source and semesters. The instance's Lehrplan skill is updated in the Nextcloud skills folder.

Rollback: the previous image runs against the migrated database (see risks).

## Open Questions

- The label of a competence without a legal competence beside labelled ones: `–.1` proposed (L3). Alternatives: `0.1`, or a letter such as `S.1` for "schulautonom".
- `source` at 300 characters: enough?
