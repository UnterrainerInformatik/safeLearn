## Why

The federal curriculum (Lehrplan der Höheren Lehranstalt für Informatik, Anlage 1.10, BGBl. II Nr. 383/2021) states per subject and semester what students must be able to do, and a grade has to rest on an assessment of each of these competences. SafeLearn's curricula hold topics and graded work but know nothing of competences, so nobody can tell whether a student was ever assessed in one of them. This change records the competences per curriculum, assigns them to the material and graded work, and warns per student where an assessment is still missing. It is the ground for grading by competence later.

## What Changes

- A curriculum holds **competences**: each with a short name, a description (the Lehrplan's wording, shown on mouse-over and on focus), and the semester it belongs to or the whole year. They are listed, added, renamed, reordered and removed on the curriculum's page.
- The curriculum's page shows the **assignment as a matrix, always beside the bricks**: one narrow tick column per competence beside every page item (PRES, TECH, HAND, EXE, HW, STST, MTST, PROJ, …), several ticks per item allowed. A tick belongs to the curriculum and the page, like a planned item's settings.
- An **online test** carries the competences of the presentations and technology sheets of its units, shown as derived ticks; a teacher can tick more.
- A **gradebook column** assesses the competences of the page it was planned from or handed out with; any column can carry ticks of its own in its dialog. An **exam** names the competences it assesses in its dialog, and a single student's result can name its own.
- The gradebook **warns per student**: a student who has no result in any column that assesses a competence, while classmates have one, is marked in the sheet, and the student's record lists these competences with the columns that assess them. Competences that no column of the course assesses yet are told once for the course, not per student.
- A **third kind of exam**: oral exam required by the teacher (`Mündliche Prüfung (von der Lehrkraft verlangt)`), beside the determination exam and the exam on request.
- **MCP**: reading a curriculum answers its competences and ticks; two tools write the competences and the ticks; the gradebook tools read and write a column's and a result's competences and answer what each student is missing.
- The Lehrplan's text does not ship with SafeLearn. It is kept as a reference file with the instance's skills, and an assistant enters the competences of a curriculum over MCP.

Not part of this change: grading by competence (a grade per competence, a proposal computed from them), anything a student sees of competences, and competences on the lesson plan's and the lesson log's pages.

## Capabilities

### New Capabilities

- `competences`: the competences of a curriculum, their assignment to its pages and online tests, what a gradebook column and a result assess, and which competences a student has not been assessed in.

### Modified Capabilities

- `curriculum`: the curriculum's page lists and edits the competences and shows the tick columns beside the bricks.
- `gradebook`: an exam column can be of a third kind, an oral exam required by the teacher.
- `gradebook-sheet`: the Exams group offers the third kind; a column's dialog and an exam cell's popover hold competences; the sheet marks students with a missing assessment and the student's record lists them.
- `mcp-planning-tools`: reading a curriculum answers competences and ticks; tools write the competences and the ticks.
- `mcp-gradebook-tools`: the column and result tools take competences and the third exam kind; reading the gradebook answers what is assessed and what is missing.

## Impact

- **Database**: one migration with the tables for competences, ticks per page and per online test, a column's and a result's own competences, and the rebuilt `assessment` check for the new exam kind.
- **Server**: `exam/curriculum.js`, `exam/planned-setup.js`, `exam/gradebook.js`, `exam/grading.js` (exam kinds), `exam/references.js` (a moved page keeps its ticks), `exam/routes-plan.js`, `exam/routes-gradebook.js`, a new `exam/competences.js`.
- **Client**: `exam/client/curriculum.js`, `exam/client/gradebook.js`, `css/exam.css`, `i18n/en.json`, `i18n/de.json`.
- **MCP**: `exam/mcp-tools/planning.js`, `exam/mcp-tools/gradebook.js`, the server's instructions, `docs-mcp.md`.
- **Skills and docs**: the core skills that write curricula mention competences; `docs-exam-module.md`, `AI/architecture.md`.
- **Instance (secureLectures, after the deploy)**: the Lehrplan extract of POSE and WMC as a reference file in the Nextcloud skills folder, and the competences of the existing curricula entered over MCP.
- **Tests**: unit tests for the rules, MCP tests, browser checks of the curriculum's page and the sheet in Chromium, measured in Firefox as well.
