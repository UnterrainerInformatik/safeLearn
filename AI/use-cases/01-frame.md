# Frame: regulation, school, subject

## UC-F1: A new regulation arrives

**Actor:** AV. **Trigger:** a new curriculum by law for a programme.

**Wants:** load the new GKs and spread the existing KKs over them as well as it goes, without losing what hangs on the KKs (ticks on pages, assessments).

**Today**
- GKs are entered by an admin: on the curriculum's first page, or over MCP (`set_legal_competences`) by an LLM that reads the regulation in the RIS. There is no upload of a file.
- A KK can be given another GK, or none; every tick and every assessment stays. Removing a GK leaves its KKs without a GK; they stand in a group "without legal competence".
- The first page shows GKs and their KKs in one row under the grade and semester the regulation names.

**Missing**
- **No second regulation beside the first.** A curriculum holds one set of GKs. A new regulation usually applies to the classes that start with it, while older classes finish under the old one. Today replacing the GKs changes them for every class at once.
- **No step "spread the old KKs".** Moving goes KK by KK. Nothing lists the KKs that lost their GK together with the new GKs to drop them on, and nothing says when the work is done (no KK without GK, no GK without KK).
- Rights: none missing, the AV is an admin.

## UC-F2: The school arranges the GKs, also against other subjects

**Actor:** AV.

**Wants:** see all GKs of a programme, and move what the school teaches to another semester where another subject needs it first or the regulation's place does not fit.

**Today**
- The board of a programme shows every subject over ten semesters, as blocks. An admin moves blocks; a block names the blocks it needs, also of other subjects, and the board tells every block that stands before or beside what it needs.
- The curriculum's first page has a row for the grade and semester the school teaches each GK and each KK in, and tells where the school departs from the regulation.
- The sheet of a subject on the board lists its GKs with regulation, school and class side by side.

**Missing**
- **The board moves blocks, not GKs.** The GKs of all subjects side by side on one time axis exist only through the blocks that carry them. A GK no block carries yet is invisible on the board's grid, which is the state of every subject right after UC-F1.
- Moving a GK for the school is done on the first page of one subject, so the "interplay with other subjects" happens on another page than the one that shows the other subjects.

## UC-F3: The subject's plan

**Actor:** FV of a subject.

**Wants:** a template of KKs for the GKs of the subject, and a plan of which semester of which grade each is taught in. Teachers start from it.

**Today**
- This is the school's standard: KKs per GK with grade and semester, blocks with grade and semester. Changed by an admin alone, on the board and on the curriculum's pages.
- A KK is added on the board: choose the subject, open a GK in the sheet (its row or its pencil), field "Neue Kernkompetenz".

**Missing**
- **The FV's work is the admin's today.** Decided (2027-01-01): for now every teacher may do it; FV as a role of its own comes later. The code still refuses a teacher every change of the school's standard.
- **One plan per subject.** Two lines in one subject (Gerald and Franz, and a colleague with another order) need the template layer of the backlog ("Vorlagen: eine Ebene zwischen Schule und Klasse").
- Open: is the FV's plan the school's standard itself, or the first template above it? See `gaps.md`.
