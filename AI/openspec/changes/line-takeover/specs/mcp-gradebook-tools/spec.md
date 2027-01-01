## ADDED Requirements

### Requirement: Reading the gradebook answers what is assessed earlier

Reading the gradebook of a course SHALL answer, beside the competences not assessed in the course yet, those told as assessed earlier for the course (`competences`, "A student's missing assessments are told to teachers"), each with the school year and the class it was assessed in. Read with its students, it SHALL answer for each student the competences they are assessed in earlier and not in the course, each with the school year and the class of the result, and SHALL answer no value, no points and no note of such a result. What each student is missing and the coverage of the legal competences (`competences`) SHALL count what is assessed earlier, and the coverage SHALL name the competences that count by an earlier school year.

Read without its students, the answer SHALL hold the course's part alone. For a closed school year none of this SHALL be answered.

#### Scenario: Last year's competence

- **WHEN** a teacher's client reads the gradebook of `WMC` of `5CHIF`, and `4.2.5` was assessed in `4CHIF` in `2026/27` for every student but E, who joined later
- **THEN** the answer tells `4.2.5` as assessed earlier in `2026/27` by `4CHIF`, names it for each student but E as assessed earlier, and names it as missing for E

#### Scenario: A student who repeats

- **WHEN** the client reads the gradebook of `4BHIF` with its students, and F was assessed in `4.1.4` in `4CHIF` of `2026/27`
- **THEN** F carries `4.1.4` as assessed earlier in `2026/27` in `4CHIF`, without a value

#### Scenario: Without students

- **WHEN** the client reads the gradebook of `5CHIF` without its students
- **THEN** the answer tells `4.2.5` as assessed earlier for the course, and nothing per student
