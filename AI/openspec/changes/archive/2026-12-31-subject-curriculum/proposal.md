Source: AI/open-proposals.md, entry **Ein Lehrplan pro Fach über alle Schulstufen** (its step 1; steps 2 and 3 stay there)

## Why

A curriculum is one year with two semesters and knows no grade, so it cannot tell the law from the school: Kubernetes is required in grade 5 and taught in grade 4, and today that is said by a mark every grade 5 course sets again each year. Nobody but Gerald and Claude has entered data yet, so the model can change now without care for what teachers already know (Gerald, 2026-12-30).

## What Changes

- **BREAKING** A curriculum covers one subject over all its grades. `WMC 4` and `WMC 5` become one curriculum `WMC`; existing blocks, items, competences, ticks, lesson plans and lesson logs are carried over.
- The curriculum's first page is new and plans the whole subject on one axis of grades and semesters, in this order:
  1. The legal competences of the whole subject are entered, each with the grade and semester the regulation names.
  2. Each legal competence is divided into competences, as today.
  3. Legal competences and competences are assigned to the grade and semester the school teaches them in. A legal competence's assignment holds for its competences unless one is assigned elsewhere; without an assignment the regulation's grade holds.
  4. The blocks are placed on grades and semesters and ordered there, by title alone.
- From there the page changes to one grade: the blocks are filled with pages and ticked with competences as today, and the lesson plans and lesson logs work on that grade.
- The first page tells per grade what is taught in the grade the law names, earlier or later, which legal competence has no competence and which competence no block carries yet.
- A competence taught in another grade than the regulation names is told as brought forward or moved back, derived from the two grades. Nothing is ticked for it.
- The label of a competence starts with the grade of its legal competence (`5.1.3`), so numbers do not move when another grade is added.
- A class's grade is the leading digit of its name (`5ahif` is 5). A course works on the grade of its class: its lesson log, its lesson plans and its gradebook are limited to it.
- **The exception stays possible in both directions, per course.** A course marks parts as done earlier (`course-done-earlier`, unchanged), and a course can plan blocks of another grade, as the grade 5 classes do with Kubernetes this year. Competences that such blocks carry count for that course.
- A lesson plan belongs to a curriculum and a grade.
- Who may change a curriculum stays as it is: every teacher. A role for the people responsible for a subject is left for later (Gerald, 2026-12-30).

Not in this change: counting what a student was assessed in during an earlier year, and showing several subjects side by side with prerequisites between blocks.

## Capabilities

### New Capabilities

- `curriculum-grades`: grades in a curriculum, the curriculum's first page over all grades, the page of one grade, the grade of a class and a course, what a course owes, and blocks of another grade in a course.

### Modified Capabilities

- `competences`: legal competences carry the regulation's grade; legal competences and competences are assigned to the grade the school teaches them in; numbers and labels start with the grade; the limit of 24 holds per grade; what is told as not assessed follows what the course owes.
- `lesson-forecast`: a lesson plan belongs to a grade; a course chooses among those of its grade.
- `mcp-planning-tools`: reads and writes carry grades and assignments; a tool takes a block in for a course.

## Impact

`exam/migrations/066-curriculum-grades.sql`, which also merges the curricula named alike but for a trailing grade (`WMC 4`, `WMC 5`). `exam/curriculum.js`, `exam/competences.js`, `exam/forecast.js`, `exam/plan.js`, `exam/planned.js`, `exam/planned-setup.js`, `exam/gradebook.js`, `exam/classes.js`, `exam/routes-plan.js`, `exam/mcp-tools/planning.js`, `exam/client/{curriculum,competences,plan,gradebook}.js`, a new client for the first page, `css/exam.css`, `i18n/*.json`, `docs-exam-module.md`, `docs-mcp.md`, tests. The UI work is done with the `impeccable` skill.
