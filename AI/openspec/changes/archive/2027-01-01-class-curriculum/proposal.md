Source: AI/open-proposals.md, entry **Lehrplan einer Klasse über alle Fächer, und der echte Kompetenzraster aus dem Gesetz** (it also replaces the part **Fächerkoordination** of the entry "Lehrplan über alle Schulstufen: was noch offen ist"; the part **Kompetenzen über die Jahre** stays there)

Mock: `AI/ui-review/klassen-lehrplan-mock.html`

Builds on `subject-curriculum`, which is implemented and not archived yet: it is archived first, because this change modifies its capability `curriculum-grades`.

## Why

A curriculum plans one subject over its grades, but nobody sees a class: what its subjects teach side by side in one semester, what one subject needs from another before it can start, and where a class left the school's plan (the `5CHIF` teaches Kubernetes in grade 5, the school in grade 4). The exception is stored per course and per school year today, so it is entered again every year and is invisible outside the lesson log. And only `WMC` and one grade of `POSE` hold the competences the regulations name; every other subject has none, so there is no grid to plan on.

## What Changes

- **A school type has a board of its own.** A study programme (Schulart: Informatik, Medientechnik, Elektronik, Medizintechnik) holds its subjects in the order of the regulation's table of lessons, each with the grades it is taught in. A class belongs to the programme its name ends in (`5chif` is `hif`). The page switches between the programmes.
- **A new page: the curriculum of a class over all its subjects.** Subjects are rows with a coloured tile, the ten semesters of the five grades are columns (`4 WS`, `4 SS`, never `4.1`), blocks are bricks. The same page shows the school's standard of a programme, or one class.
- **Three layers: regulation, school, class.** The school's standard is the curriculum as it is today. A class departs from it and stores only the departure: a block in another grade or semester, a competence with another wording, struck, or one of its own. Where a class has nothing of its own it follows the school. A block a class moved shows a curved arrow from the school's place to the class's, always, and says so in words.
- **A class is followed over its school years.** `4CHIF 2025/26` and `5CHIF 2026/27` are one class; its departures hold for all its years and need not be entered again.
- **A key date.** For a class the columns are its school years; a line through the grid marks a date, and the bricks' filling tells what was held, or what was assessed, by that date.
- **Prerequisites between blocks.** A block names the blocks it needs, also of other subjects (`JPA Basics` of `POSE` needs `SQL: Joins` of `DBI`). The page tells every block that stands before, or in the same semester as, what it needs, for the school and for each class.
- **Competences are entered on this page** and are called *Kernkompetenz* in German from now on, for what was "Kompetenz" and "Unter-Kompetenz". Choosing a subject lists its legal competences with their competences in the sheet at the side and opens a row of competences below the subject's row; choosing a block lists its own. Pointing at a legal competence or a competence in the sheet highlights the bricks that carry it.
- **BREAKING: the frame of a curriculum belongs to the admin.** Creating, renaming and deleting a curriculum, its blocks (adding, renaming, removing, placing, ordering), its legal competences, its competences and their assignment to a grade, and the prerequisites are changed by an admin alone, on the pages and over MCP. Every teacher still fills blocks with pages, ticks competences on pages and online tests, and keeps the lesson plans (Gerald, 2026-12-31).
- **A teacher changes their subject in their class.** A teacher sees the school's standard and every class they are entered in, and changes the class's layer of a subject when the timetable of that subject's course in that class names them (Gerald, 2026-12-31). An admin changes everything.
- **BREAKING: "taking in a block" per course goes.** A course works on the blocks its class places in its grade. What courses have taken in becomes a departure of their class; the control in the lesson log and the tool `set_course_blocks` are removed.
- **The gradebook follows the class.** A course owes the competences of the blocks its class teaches in its grade, not those its class struck, and the class's own.
- **The regulations are entered.** For the four programmes of the HTL Leonding, every compulsory subject of the table of lessons gets its curriculum with the legal competences of the regulation, word for word, with grade, semester, subject matter and source (Gerald, 2026-12-31: all departments, all subjects). This is work on htl.dev over MCP, done with Gerald; no school competences are invented with it.

Not in this change: counting what a student was assessed in during an earlier year for that student's gradebook; a class's own blocks; a role for the people responsible for a subject.

## Capabilities

### New Capabilities

- `study-programmes`: a school type with its table of lessons, the programme of a class, a class over its school years, and the entered regulations.
- `class-curriculum`: the page over all subjects of a programme or a class; the three layers and a class's departures; the key date and what is held and assessed; prerequisites between blocks; competences on the page; who may change what.

### Modified Capabilities

- `curriculum`: the frame of a curriculum is changed by an admin alone; its pages are built as the board is: the competences open in a sheet on the first page, and on the page of a grade a brick names its ticks and its boxes stand in the sheet.
- `curriculum-grades`: a course works on the blocks its class places in its grade; the first page's frame is the admin's; taking in a block per course is removed.
- `competences`: the school's competences and the legal competences are the admin's; a class has a layer of its own (changed, struck, own); what a course owes follows the class.
- `mcp-planning-tools`: tools for programmes, the class curriculum, a class's layer and prerequisites; the frame's tools are the admin's; `set_course_blocks` is removed.
- `reader-course-colours`: a curriculum has the colour family of the subject of its name.
- `exam-navigation`: the bar's Planning list leads to the board.
- `lesson-forecast`: a lesson plan's page is built as the board is: a band, the grid in a frame of its own, the curriculum in a sheet at its right.

## Impact

`exam/migrations/067-class-curriculum.sql` (programmes, table of lessons, class layer, prerequisites, `course_block` moved over and dropped). New `exam/programmes.js`, `exam/class-curriculum.js`, `exam/routes-class-curriculum.js`, `exam/client/class-curriculum.js`, `exam/mcp-tools/class-curriculum.js`. Changed: `exam/classes.js` (programme and cohort of a class), `exam/course-scope.js`, `exam/competences.js` (`owed`, the class layer), `exam/curriculum.js`, `exam/gate.js`, `exam/routes-plan.js`, `exam/plan.js` and `exam/client/plan.js` (taking in removed), `exam/client/subject.js` and `exam/client/curriculum.js` (frame read-only without admin), `exam/mcp-tools/planning.js`, the course colours, `css/exam.css`, `i18n/*.json` ("Kernkompetenz"), `docs-exam-module.md`, `docs-mcp.md`, tests. The UI work is done with the `impeccable` skill, starting from the mock. Data: about four programmes and their subjects on htl.dev, read from the RIS.
