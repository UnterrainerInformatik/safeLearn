## ADDED Requirements

### Requirement: Grades over MCP

The planning tools SHALL carry what `curriculum-grades` adds, with the rights the pages give:

- `get_curriculum` SHALL return each block's `grade`; each legal competence's `grade` and `semester` as the regulation names them, its `number` (such as `4.1`) and `taughtGrade` and `taughtSemester`, null while it is not assigned elsewhere; each competence's `label` (such as `5.1.3`), its own `grade` or null, the grade it is taught in as `taughtGrade`, and `shift`: `forward`, `back` or null; and each lesson plan's `grade`. With `grade` it SHALL return the blocks, lesson plans and competences of that grade alone, as the grade's page shows them.
- `set_curriculum` SHALL take a `grade` for each block and SHALL refuse a block without one.
- `set_legal_competences` SHALL take `grade`, `taughtGrade` and `taughtSemester`, and `set_competences` SHALL take `grade`; each SHALL refuse what the pages refuse.
- `list_curricula` SHALL name the grades each curriculum holds blocks or legal competences in.
- `set_lesson_plan` SHALL take the `grade` of a new lesson plan, and `list_lesson_plans` SHALL return it.
- `get_course` SHALL return the course's `grade`, or null, and `get_lesson_log` the blocks the course takes in. `set_course_blocks` SHALL take a block of another grade in for a course or give it back, and SHALL return what the course takes in.

Every answer that names a competence SHALL name it by its label, as the pages do.

#### Scenario: Reading one grade

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with `grade` 4
- **THEN** it returns the blocks and lesson plans of grade 4 and the competences taught in grade 4, among them `5.1.3` with `taughtGrade` 4 and `shift` `forward`

#### Scenario: The regulation, entered in one call

- **WHEN** a client calls `set_legal_competences` for `POSE` with twelve legal competences over the grades 1 to 5
- **THEN** each is stored under its grade and numbered within it

#### Scenario: A block without a grade

- **WHEN** a client calls `set_curriculum` with a block that has no `grade`
- **THEN** the call is refused and nothing is written

#### Scenario: Taking a block in

- **WHEN** a teacher's client calls `set_course_blocks` for `WMC` of `5AHIF` with the block `Kubernetes` of grade 4
- **THEN** the course takes it in, and `get_lesson_log` names it

#### Scenario: A course the teacher does not see

- **WHEN** a teacher who is not entered in `5BHIF` calls `set_course_blocks` for its course
- **THEN** the course is answered as not found
