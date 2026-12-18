Source: AI/open-proposals.md — **Lehrplan und Stundentabelle im Server** (category "Planung")

## Why

What a class does in which lesson is kept by hand today, in Markdown: a curriculum file per subject and grade (a list of links to the material, in teaching order) and a table per class and semester with one row per week and one column per weekly lesson. The table repeats what the server already knows — the weeks and their dates, holidays and free days, tests, homework and its accept links — and every lesson that falls out means cutting and pasting cells for the rest of the semester, the more so the further ahead the plan was written. With `course-timetable` and `school-calendar` the server knows every dated lesson of a course and whether it takes place; this change puts the curriculum and the plan on top of them, so that planning a semester is a row of clicks and moving it is one drag.

## What Changes

- **Curricula.** A curriculum is a record of its own with a name ("WMC 4"), outside any school year and class: blocks ("JPA") of the first or second semester, each an ordered list of items. An item is a page of the corpus with an optional note, a line of text, or a divider between topic areas. The kind of a page (PRES, TECH, EXE, HW …) is read from its name (`material-names`). A page of its own lists the curricula and edits one: add a block, add an item from the corpus picker or by typing, drag to reorder, remove with Undo. An item whose page no longer exists is shown as dead. Every teacher reads and changes every curriculum.
- **A course uses a curriculum**, chosen on the course's page; several courses can use the same one.
- **The lesson plan of a course**: a grid with one row per week of the school year and one column per weekly lesson of the course (`course-timetable`: weekday and period, with its display name and its teachers). A cell holds the entries of that dated lesson: pages of the corpus with an optional note ("up to Inheritance"), or text. Weeks, dates, time off and cancelled lessons come from the calendar, tests from the sittings, homework from the gradebook's columns — none of it is typed. An Info column holds what was derived for the week and free notes.
- **Filling by choosing.** The course's curriculum stands beside the grid, with what is already planned ticked. Click a cell, click an item: it is entered, and the cursor moves to the next empty lesson, so the next click fills that one. A note is typed in the cell.
- **Moving.** An entry is dragged to another cell. A lesson's whole content is dragged to another lesson and what lies between moves up; a week likewise. "Push from here" and "Pull back from here" shift everything from a lesson on by one lesson, in that column only or across all columns. Cancelled lessons are skipped, lessons already held stay. Content that sits on a lesson the calendar has cancelled since is flagged and moved on with one click. Every move is one saved step with Undo.
- **Held and unfinished.** A lesson is marked as held; an entry that was not finished gets a continuation in the next lesson with one click. The current week and the next lesson are highlighted.
- **The students' view.** Each student sees the plan of each of their courses, future included, on a page of its own, linked from `/exam/my`: the same grid, read-only, every page linked that the student may read, tests and homework named. **BREAKING** (spec): `course-timetable` and `school-calendar` say today that students are shown neither lessons nor time off; in the plan they see the lessons of their course and the name of the time off that cancels one. Below the plan the page shows the course's info page: a corpus page the teacher chooses, served under its own permissions.
- **"What do I teach next?"** The course's page shows each teacher their next lesson with its entries and links.
- **References.** The paths stored in curricula, plans and as info page are listed on the references page when they no longer resolve, and are corrected there like a handout's path.
- **MCP:** tools that list, read, write and delete curricula, read and write a course's plan, and shift it; `update_course` takes the curriculum and the info page.
- Without `SCHOOL_PERIODS`, or for a course without lessons, there is no plan; curricula work without either.

Interfaces, by the project's rule (UI for what happens without a conversation, MCP for what a teacher does with an LLM anyway): the curriculum editor and the whole plan are UI, with MCP beside them. Reading the existing Markdown curricula and class tables into the server is MCP only — it is done once per instance, with an LLM, and the server gets no importer.

Not part of this change: the forecast, its ghost entries, the start page's tile and the warning about an unprepared lesson (the next backlog entry); a stored preference of a teacher for theory or practice (decided 2026-12-18: shifting within a column keeps the division, dragging corrects it); the plan as the students' start page (decided 2026-12-18: a page per course first); one page with all of a student's courses; moving a single day of several lessons as a unit; alternating weeks; key dates of the school such as the end of grade entry as records (a week's note holds them as text); removing the Markdown tables from an instance's corpus, which follows the transfer in that instance.

## Capabilities

### New Capabilities

- `curriculum`: curricula as records outside the school year, their blocks and items, the page that lists and edits them, and the course's choice of one.
- `lesson-plan`: the plan of a course over its dated lessons — entries, filling from the curriculum, moving and shifting, held lessons and continuations, the teacher's grid, the students' page with the info page, and the teacher's next lesson.
- `mcp-planning-tools`: curricula and lesson plans over MCP.

### Modified Capabilities

- `course-timetable`: "A teacher enters the lessons they teach in a course" — students are shown the lessons of their own course in its plan.
- `school-calendar`: "Time off is held for the school, a class or a course" — a student is shown, in the plan of their course, that a lesson is cancelled and the name of the time off; the calendar pages stay closed to them.
- `corpus-references`: the stored paths the references page lists and corrects include a curriculum's items, a plan's entries and a course's info page.

## Impact

- `exam/migrations/045-curriculum-and-plan.sql`: `curriculum`, `curriculum_block`, `curriculum_item`; `plan_entry`, `plan_held`; `course.curriculum_id`, `course.info_page`; closed-year triggers for the plan tables.
- `exam/curriculum.js` (new): reading and writing curricula. `exam/plan.js` (new): the plan's read model (weeks, columns, dated lessons with entries, derived tests and homework), the entry writes, the shift and move arithmetic as pure functions, held and continue, the next lesson.
- `exam/routes-plan.js` (new), `exam/index.js`: the pages `/exam/curricula`, `/exam/curricula/:id`, `/exam/courses/:id/plan`, `/exam/my/courses/:id/plan` and their API. `exam/undo.js`: taking back a change of a plan and of a curriculum.
- `exam/classes.js`: a course carries its curriculum and info page; `getCourse` answers them and the teacher's next lesson. `exam/routes-attempts.js`: `/exam/my` links the plans.
- `exam/references.js`, `admin/` references page, `exam/mcp-tools/references.js`: three more places a path is stored.
- `exam/client/curriculum.js`, `exam/client/plan.js` (new); `exam/client/classes.js` (the course page's curriculum choice, info page, next lesson and link to the plan); `exam/client/handout-picker.js` reused as the page picker; `exam/client/tree-drag.js` or a sibling for dragging in the grid.
- `exam/mcp-tools/planning.js` (new), `exam/mcp-tools/school-year.js` (`update_course`), the server instructions in `exam/mcp-tools/index.js`.
- `css/exam.css`: the grid, the curriculum panel, the students' page; light and dark. `i18n/en.json`, `i18n/de.json`: new keys (BabelEdit format).
- `test/`: unit checks for the arithmetic and the storage, rights and the closed year, the MCP checks, browser checks of the editor, the grid and the students' page, the layout measured in Firefox as well.
- `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- No new dependency and no new deployment variable.
- Downstream (secureLectures, after deployment, not a task of this change): transfer the three curricula and the classes' running tables over MCP, then retire the Markdown files and repoint links to them.
