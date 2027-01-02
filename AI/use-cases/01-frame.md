# Frame: regulation, school, subject

## UC-F1: A new regulation arrives

**Actor:** AV. **Trigger:** a new curriculum by law for a programme.

**Wants:** load the new GKs and spread the existing KKs over them as well as it goes, without losing what hangs on the KKs (ticks on pages, assessments).

**Today**
- GKs are entered by an admin: on the curriculum's first page, or over MCP (`set_legal_competences`) by an LLM that reads the regulation in the RIS. There is no upload of a file.
- A KK can be given another GK, or none; every tick and every assessment stays. Removing a GK leaves its KKs without a GK; they stand in a group "without legal competence".
- The first page shows GKs and their KKs in one row under the grade and semester the regulation names.
- **When the work is done is told for the floor** (`legal-competence-floor`, 2027-01-02): the page Coverage of the programme ("Abdeckung", `/exam/programmes/<id>/coverage`) lists per subject, for every line and every class planned for itself, the GKs without a KK and the GKs none of whose KKs a used block covers; the band of the first page counts both for the line shown, and an assistant asks `check_competence_floor`. Nothing is refused below the floor.
- **Old and new side by side** (`two-regulations`, 2027-01-02): an admin starts a regulation from a starting year on, on the page "Verordnungen" of a programme (`/exam/programmes/<id>/regulations`) or over MCP (`start_regulation`), for the table of lessons and any number of subjects in one step. It begins as a copy of the newest GKs, which are then changed; the preview names the classes and the other programmes it concerns. A class is told the GKs and the lessons of the year it started in. An amendment that holds for all at once is entered in place, as before.
- **A line of the old regulation is copied into the new one**: each KK comes under the counterpart of its GK, and those whose GK is gone are named and stand without one.

**Missing**
- **No step "spread the old KKs"** beyond the copy of a line: KKs whose GK has no counterpart are moved KK by KK. Nothing lists the KKs that lost their GK together with the new GKs to drop them on. "No GK without KK" is told since `legal-competence-floor`; "no KK without GK" is not a finding there and is told only as the group "without legal competence" on the first page.
- Rights: none missing, the AV is an admin.

## UC-F2: The school arranges the GKs, also against other subjects

**Actor:** AV.

**Wants:** see all GKs of a programme, and move what the school teaches to another semester where another subject needs it first or the regulation's place does not fit.

**Today**
- The board of a programme shows every subject over ten semesters, as blocks. An admin moves blocks; a block names the blocks it needs, also of other subjects, and the board tells every block that stands before or beside what it needs.
- The curriculum's first page has a row for the grade and semester the school teaches each GK and each KK in, and tells where the school departs from the regulation.
- The sheet of a subject on the board lists its GKs with regulation, school and class side by side.
- With two regulations or two tables of lessons the board of the school's standard is read for one range of starting years ("Klassen mit Start"); the blocks are the same in all.

**Missing**
- **The board moves blocks, not GKs.** The GKs of all subjects side by side on one time axis exist only through the blocks that carry them. A GK no block carries yet is invisible on the board's grid, which is the state of every subject right after UC-F1. It is listed on the page Coverage and counted in the subject's sheet (`legal-competence-floor`), in words, not on the grid.
- Moving a GK for the school is done on the first page of one subject, so the "interplay with other subjects" happens on another page than the one that shows the other subjects.

## UC-F3: The subject's plan

**Actor:** FV of a subject.

**Wants:** a template of KKs for the GKs of the subject, and a plan of which semester of which grade each is taught in. Teachers start from it.

**Today**
- The FV's plan is a line ("Vorlage", `curriculum-lines`): KKs per GK with grade and semester, which KKs each block covers, and where the line teaches a block when that is not where the school does. Every teacher creates a line and owns it; an admin makes one the subject's default line, which every class follows that chose none.
- A KK is added in the line: on the curriculum's first page with the line chosen in the band, or on the board with the line chosen in the selector (open a block or a GK in the sheet, field "Neue Kernkompetenz").
- The school's standard - the blocks and their places - stays the admin's.
- Whether the FV's line meets the floor (each GK with a KK, and a used block covering one of them) is told while it is built: the band of the first page and the subject's sheet on the line's board count what is below it, and Coverage lists it (`legal-competence-floor`). A fresh line nobody follows stands there in a folded group, so a draft does not read as a finding about what is taught.
- The FV adds a block for everybody as an **offered block** ("Angebot", `subject-blocks`): on the curriculum's first page in the row "Angebote", on the page of a grade below a semester's blocks, or in a subject's tray on the board ("Block anbieten"). It stands in no standard, is meant for a grade and a semester, and is filled like any block. Every teacher adds, renames, moves and removes one; a taken one is not removed. An admin takes an offer into the standard and a block out of it, after being told which lines and classes stop teaching it.

**Missing**
- **FV is no role.** Every teacher may do the FV's work; which line is the default is the admin's to say. FV as a role of its own comes later.
- ~~The FV cannot add a block~~ Done with `subject-blocks` (2027-01-01): see above. Still the admin's alone: what belongs to the school's standard.
