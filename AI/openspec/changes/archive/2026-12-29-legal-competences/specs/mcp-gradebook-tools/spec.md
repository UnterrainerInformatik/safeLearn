## ADDED Requirements

### Requirement: Reading the gradebook answers the coverage of legal competences

Reading the gradebook of a course whose curriculum holds legal competences SHALL answer them with id, number, name, description, subject matter, source and semester; each competence with the id of its legal competence, or null, and its label; and for each legal competence the course's coverage (`competences`): its state, `all`, `some`, `none` or `empty`, and the ids of its competences that are assessed in the course and of those that are not. Read with its students, it SHALL answer the same per student, counting the competences that student is assessed in. It SHALL answer no grade and no percentage for a legal competence. What each student is missing SHALL stay a list of competences. For a closed school year no coverage SHALL be answered.

The tools that write a column's or a result's competences SHALL refuse the id of a legal competence as they refuse any id that is no competence of the course's curriculum.

#### Scenario: Coverage of the course

- **WHEN** the LLM reads the gradebook of `WMC` of `4AHIF`, in which columns with results assess `1.1` and `1.2` of the four competences of legal competence 1
- **THEN** the answer tells `some` for legal competence 1, with the ids of `1.1` and `1.2` as assessed and of `1.3` and `1.4` as open

#### Scenario: Coverage of one student

- **WHEN** student C has no result in the only column that assesses `1.2`
- **THEN** C's coverage of legal competence 1 names `1.1` as assessed, and C's missing competences name `1.2`

#### Scenario: Without students

- **WHEN** the LLM reads the gradebook without its students
- **THEN** the course's coverage is answered and no student's
