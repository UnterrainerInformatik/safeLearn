## 1. Schema and merge

- [x] 1.1 Write `exam/migrations/066-curriculum-grades.sql`: `curriculum_block.grade`, `legal_competence.grade`, `taught_grade`, `taught_semester`, `competence.grade`, `forecast.grade`, table `course_block` with the closed-year triggers and the clearing trigger of `course_done_earlier`
- [x] 1.2 In the same migration fill the grades (trailing digit of the name, else the classes of the using courses, else 1) and merge curricula that differ only in the trailing digit, as design decision 9 says
- [x] 1.3 Test the migration on fixtures: two curricula with a shared competence name, a shared page in `planned_setup`, forecasts and courses; a single `POSE 3`; a name that is taken
- [x] 1.4 Run the migration on a copy of the htl.dev database and compare items, competences, ticks, forecast entries and plan entries before and after

## 2. Curriculum and competences

- [x] 2.1 `exam/curriculum.js`: blocks read, written, ordered and moved by grade and semester; a block without a grade refused
- [x] 2.2 `exam/competences.js`: the regulation's grade, the assignments, the grade a competence is taught in, the shift, numbers and labels by grade, the limit of 24 per grade, a grade required without a legal competence
- [x] 2.3 `exam/classes.js`: the grade of a class from its name; `exam/curriculum.js`: `courseScope` and the blocks a course takes in (`course_block`) with Undo
- [x] 2.4 `exam/competences.js`: `owed` for a course; `exam/gradebook.js` tells not assessed, missing and coverage from it
- [x] 2.5 Tests for 2.1 to 2.4, among them the scenarios of `curriculum-grades` and `competences`

## 3. Lesson plans and lesson logs

- [x] 3.1 `exam/forecast.js`: a lesson plan's grade on create, copy and change; a course chooses among those of its grade
- [x] 3.2 `exam/plan.js`, `exam/planned.js`, `exam/planned-setup.js`: panel, "not planned yet", graded work and test slides through `courseScope`
- [x] 3.3 Routes in `exam/routes-plan.js` for the first page's data, the grade's page, the assignments and taking a block in
- [x] 3.4 Tests: a course of grade 4 and of grade 5 on one curriculum, a class without a digit, Kubernetes taken in and given back, a lesson plan of another grade refused

## 4. Pages (with the `impeccable` skill)

- [x] 4.1 The curriculum's first page (`exam/client/subject.js`): grades and semesters as columns, legal competences, competences, assignment, blocks as bricks; drag and keyboard with announcements; empty state
- [x] 4.2 What the first page tells per grade: brought forward, moved back, no competence, nothing carries it, carried by another grade only
- [x] 4.3 The grade's page: today's curriculum page limited to a grade, its heading, the way to the other grades and to the first page, columns of competences of other grades marked in words
- [x] 4.4 Lesson log and lesson plan panels: the other grades opened on demand, taking a block in and giving it back; the course page names the grade it works on
- [x] 4.5 The list of curricula names each curriculum's grades; the lists of lesson plans name each plan's grade
- [x] 4.6 `i18n/*.json` in German and English; phone width and both colour modes; browser checks of 4.1 to 4.5

## 5. MCP

- [x] 5.1 `exam/mcp-tools/planning.js`: grades in `get_curriculum` (and its `grade` filter), `set_curriculum`, `set_legal_competences`, `set_competences`, `list_curricula`, `set_lesson_plan`, `list_lesson_plans`, `get_course`, `get_lesson_log`
- [x] 5.2 New tool `set_course_blocks`; the server's instructions and the tool lists name it
- [x] 5.3 Tests for the scenarios of "Grades over MCP"

## 6. Docs and rollout

- [x] 6.1 `docs-exam-module.md` and `docs-mcp.md`: one curriculum per subject, the two pages, the grades, taking in
- [x] 6.2 `AI/open-proposals.md`: the entry keeps only what this change leaves out (results of earlier years, several subjects side by side)
- [ ] 6.3 Deploy to htl.dev after a backup; check the merged curricula; assign the Kubernetes competences and the block to grade 4 and take the block in for the grade 5 courses, with Gerald
