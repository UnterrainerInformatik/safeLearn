## MODIFIED Requirements

### Requirement: The column tools create, change and read an exam column

The tool that creates a column SHALL also create an exam column of any kind, a determination exam, an exam on request or an oral exam required by the teacher, in a course of any category weights: the rule that refuses a kind whose category weighs 0 % SHALL NOT apply, since an exam belongs to no category. The call SHALL take, beside the kind, the date and an optional name, an optional mode (counts with or replaces) and an optional list of covered categories. Without them the column SHALL start as the sheet's does: covering every category and counting with. An exam column SHALL refuse a maximum. A list without any category, an unknown category or an unknown mode SHALL be refused with `400` naming the field, and nothing SHALL be created. The tool that changes a column's settings SHALL change an exam's mode and covered categories with the same rules; a column of any other kind SHALL refuse a mode or covered categories with `400`. The tools that check and enter results SHALL take, for a result in an exam column, an optional mode and an optional list of covered categories of that student's own, with the same refusals, and a way to take them away again; a result in a column of any other kind SHALL refuse them. The plan of a check SHALL show a result's own mode and categories before and after. Reading the gradebook SHALL answer, for an exam column, its kind, mode and covered categories, and for each of its results the mode and categories of its own where it has them, and an exam's results SHALL be checked and entered as grades from 1 to 5 like a presentation's.

#### Scenario: A determination exam by default

- **WHEN** the LLM creates a column of the kind determination exam with a date and the name `Feststellungsprüfung Huber`, in a course whose presentations weigh 0 %
- **THEN** the column is created, counts with, covers every category, and stands in the sheet's Exams group

#### Scenario: An oral exam that counts with the tests

- **WHEN** the LLM creates an exam on request covering manual tests alone
- **THEN** the gradebook answers the column with the mode counts with and that one category

#### Scenario: No category

- **WHEN** the LLM creates an exam column with an empty list of categories
- **THEN** the call is refused with `400` naming the categories, and no column is created

#### Scenario: A mode for a homework

- **WHEN** the LLM changes a homework column and names a mode
- **THEN** the call is refused with `400` naming the mode, and the column stays as it was

#### Scenario: Different categories per student

- **WHEN** the LLM enters, in one exam column, the grade 3 for student A covering manual tests and short tests and the grade 4 for student B covering short tests, participation and homework
- **THEN** the plan shows both with their categories, and after entering, each student's proposal follows the exam in those categories alone

#### Scenario: Entering an exam's grade

- **WHEN** the LLM checks and then enters the grade 3 for one student in an exam column
- **THEN** the plan shows that student's result before and after, and after entering, the student's proposal follows the exam

#### Scenario: An oral exam required by the teacher

- **WHEN** the LLM creates a column of the kind oral exam required by the teacher with a date
- **THEN** the column is created, counts with, covers every category, and reading the gradebook answers that kind

## ADDED Requirements

### Requirement: The gradebook tools read and write competences

Reading the gradebook of a course whose curriculum holds competences SHALL answer the curriculum's competences with id, number, name, description and semester; for each column the competences it assesses, told apart into those it takes from the curriculum and its own; for each result in an exam column the competences of its own where it has them; for each student the competences they are missing; and the competences not assessed in the course yet (`competences`). Reading the gradebook without its students SHALL answer all of these but the students' and the results'. For a closed school year the missing competences SHALL NOT be answered.

The tools that create a column and that change a column's settings SHALL take an optional list of competences, by id, as the column's own ticks; the list SHALL replace the column's own ticks as a whole, and an empty list SHALL clear them. The tools that check and enter results SHALL take, for a result in an exam column, an optional list of competences of that student's own and a way to take them away again; the plan of a check SHALL show them before and after. An id that is no competence of the course's curriculum, a list for a project's `+`/`−` column, and a result's list in a column that is no exam SHALL be refused with `400` naming the field, and nothing SHALL be stored.

#### Scenario: Who is missing what

- **WHEN** the LLM reads the gradebook of `WMC` of `4AHIF`, in which student C has no result in the only test that assesses the competences 1 and 2
- **THEN** the answer names 1 and 2 as missing for C, nothing for the others, and the competences not assessed in the course yet

#### Scenario: An oral exam with competences

- **WHEN** the LLM creates an oral exam required by the teacher with the competences 1 and 2 and, after the teacher agreed, enters the grade 3 for C
- **THEN** reading the gradebook answers the column with both competences as its own, and C is missing nothing

#### Scenario: A competence of another curriculum

- **WHEN** the LLM changes a column and names the id of a competence of `WMC 5` in a course that uses `WMC 4`
- **THEN** the call is refused with `400` naming the competences, and the column stays as it was
