## MODIFIED Requirements

### Requirement: The gradebook tools read and write competences

Reading the gradebook of a course SHALL answer the competences of the line its class follows in the course's curriculum, or of the class's own planning (`curriculum-lines`), with id, number, name, description and semester as that line holds them; for each column the competences it assesses, told apart into those it takes from the line's ticks and its own; for each result in an exam column the competences of its own where it has them; for each student the competences they are missing; and the competences not assessed in the course yet (`competences`). Reading the gradebook without its students SHALL answer all of these but the students' and the results'. For a closed school year the missing competences SHALL NOT be answered.

The tools that create a column and that change a column's settings SHALL take an optional list of competences, by id, as the column's own ticks; the list SHALL replace the column's own ticks as a whole, and an empty list SHALL clear them. The tools that check and enter results SHALL take, for a result in an exam column, an optional list of competences of that student's own and a way to take them away again; the plan of a check SHALL show them before and after. An id that is no competence of the line the course's class follows, a list for a project's `+`/`−` column, and a result's list in a column that is no exam SHALL be refused with `400` naming the field, and nothing SHALL be stored. A course whose class follows no line SHALL answer no competences, and nobody SHALL be missing any.

#### Scenario: Who is missing what

- **WHEN** the LLM reads the gradebook of `WMC` of `4AHIF`, in which student C has no result in the only test that assesses the competences 1 and 2
- **THEN** the answer names 1 and 2 as missing for C, nothing for the others, and the competences not assessed in the course yet

#### Scenario: An oral exam with competences

- **WHEN** the LLM creates an oral exam required by the teacher with the competences 1 and 2 and, after the teacher agreed, enters the grade 3 for C
- **THEN** reading the gradebook answers the column with both competences as its own, and C is missing nothing

#### Scenario: A competence of another line

- **WHEN** the LLM changes a column of `WMC` of `4AHIF`, which follows `Standard`, and names the id of a competence only the line `Gunter` holds
- **THEN** the call is refused with `400` naming the competences, and the column stays as it was

#### Scenario: A competence of another curriculum

- **WHEN** the LLM changes a column and names the id of a competence of `WMC 5` in a course that uses `WMC 4`
- **THEN** the call is refused with `400` naming the competences, and the column stays as it was
