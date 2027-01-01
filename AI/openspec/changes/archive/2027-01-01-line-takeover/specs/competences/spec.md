## MODIFIED Requirements

### Requirement: A student's missing assessments are told to teachers

A student SHALL count as assessed in a competence when they have a result in a column that assesses the competence for them: a column of the course, in its school year, or a column of a course of an earlier school year that uses the same curriculum. The second SHALL be told as **assessed earlier**. The student SHALL be the same person by their username, whatever class the earlier course belonged to: a student who repeats a grade SHALL bring their assessments along, and a student who joined the class later SHALL have none from before. What an earlier column assesses SHALL be read by the line that course's class followed then (`line-takeover`, "A course and a column read the line of their time"), and it SHALL count for the competence itself, whatever a later line calls it. Any stored result SHALL count, whatever its value, its column's weight and its release; for an online test, a submitted attempt SHALL count. A field without a result SHALL NOT count.

A competence SHALL count as assessed in the course when a column that is not an exam assesses it and holds a result of at least one student. A student SHALL be missing a competence when it is assessed in the course and the student is not assessed in it. A competence the course owes (`curriculum-grades`, "A course works on the grade of its class") that is not assessed in the course SHALL be told for the course as a whole and SHALL NOT count as missing for any student, but for one the class assessed earlier: a competence that a column, not an exam, of a course of the same class over its years (`study-programmes`) assessed with a result in an earlier school year SHALL be told as assessed earlier instead of not assessed, and a student of the course who is not assessed in it SHALL be missing it. A competence the course does not owe SHALL NOT be told as not assessed; once a column of the course assesses it, the rules above SHALL hold for it as for any other.

Which competences a student is missing SHALL be computed when a page shows it and SHALL be stored nowhere. It SHALL be told to the teachers who may see the course's gradebook, and to nobody else. For a course of a closed school year, for a course without a curriculum and for a curriculum without competences nothing SHALL be told; the results of a closed school year SHALL count as earlier ones all the same.

Where a student is assessed earlier and not in the course, the gradebook SHALL say so with the school year and the name of the class the result was made in, and SHALL tell no value, no points and no note of that result.

#### Scenario: Absent at the test

- **WHEN** the test `1st test` assesses the competences 1 and 2, twenty students have a result in it and student C has none, and no other column of the course assesses 1 or 2
- **THEN** C is missing the competences 1 and 2, and nobody else is missing any

#### Scenario: A negative result

- **WHEN** student D has 3 of 24 points in `1st test`
- **THEN** D is assessed in the competences 1 and 2

#### Scenario: Made up by an oral exam

- **WHEN** a teacher adds an oral exam required by the teacher, ticks the competences 1 and 2 on it and grades C in it
- **THEN** C is missing nothing

#### Scenario: Not held yet

- **WHEN** competence 4 is ticked on a project that no class has started, and on nothing else
- **THEN** competence 4 is told as not assessed in the course yet, and no student is missing it

#### Scenario: An exam opens nothing

- **WHEN** competence 3 is assessed by no column but the exam of student B
- **THEN** B is assessed in 3, competence 3 is told as not assessed in the course yet, and no classmate is missing it

#### Scenario: An unreleased column

- **WHEN** a short test that assesses competence 2 holds results and is not released yet
- **THEN** its results count as assessments of competence 2

#### Scenario: A closed year

- **WHEN** a teacher opens the gradebook of a course of a closed school year
- **THEN** it tells nothing about competences

#### Scenario: A competence of another grade

- **WHEN** `4.1.1` is assigned to grade 4 and no column of `WMC` of `5AHIF` assesses it
- **THEN** the gradebook of `5AHIF` does not tell `4.1.1` as not assessed, and no student is missing it

#### Scenario: Assessed last year

- **WHEN** `4.2.5` was assessed in `WMC` of `4CHIF` in `2026/27` with a result of every student, the line of `5CHIF` teaches it in grade 5, and no column of `WMC` of `5CHIF` assesses it
- **THEN** the gradebook of `5CHIF` tells `4.2.5` as assessed earlier, in `2026/27` by `4CHIF`, and no student is missing it

#### Scenario: Joined later

- **WHEN** student E joined `5CHIF` in `2027/28` and has no result from before
- **THEN** E is missing `4.2.5`, and nobody else is

#### Scenario: A student who repeats

- **WHEN** student F repeats grade 4 in `4BHIF` of `2027/28`, was assessed in `4.1.4` in `4CHIF` of `2026/27`, and is absent at the test of `4BHIF` that assesses `4.1.4`
- **THEN** F is not missing `4.1.4`, and the gradebook says that F was assessed in it in `2026/27` in `4CHIF`

#### Scenario: One student's earlier result opens nothing

- **WHEN** F alone of `4BHIF` has an earlier result in `4.2.1`, and no column of `4BHIF` assesses it
- **THEN** `4.2.1` is told as not assessed in the course yet, and no student is missing it

#### Scenario: No value of the earlier result

- **WHEN** a teacher of `5CHIF` who did not teach `4CHIF` reads that F was assessed earlier in `4.1.4`
- **THEN** the school year and the class are told, and neither the points nor the grade of that result

### Requirement: The coverage of a legal competence is derived

For a course whose curriculum holds legal competences, and for each of its students, the coverage of each legal competence SHALL be told as one of four states: **all** of its competences assessed, **some** of them, **none** of them, or **no competence** when it has none. For the course a competence SHALL count when it is assessed in the course or told as assessed earlier for it, for a student when the student is assessed in it, in the course or earlier (see "A student's missing assessments are told to teachers"); the coverage SHALL say which of its competences count by an earlier school year. The coverage SHALL be computed when a page or a tool shows it, SHALL be stored nowhere, and SHALL carry no grade and no percentage. It SHALL be told to the teachers who may see the course's gradebook and to nobody else, and not for a course of a closed school year.

What a student is missing SHALL stay per competence: the coverage SHALL add no warning of its own.

#### Scenario: Some

- **WHEN** legal competence 1 has four competences, and columns with results assess `1.1` and `1.2` alone
- **THEN** the course's coverage of legal competence 1 is some, with `1.3` and `1.4` open

#### Scenario: One student

- **WHEN** all four are assessed in the course and student C has no result in the only column that assesses `1.4`
- **THEN** the course's coverage is all, C's is some, and C is missing `1.4` and nothing else

#### Scenario: A gap

- **WHEN** legal competence 3 has no competence
- **THEN** its coverage is no competence, for the course and for every student

#### Scenario: A closed year

- **WHEN** a teacher reads the gradebook of a course of a closed school year
- **THEN** no coverage is told

#### Scenario: Counted from last year

- **WHEN** legal competence `4.2` has the competences `4.2.4` and `4.2.5`, `5CHIF` assesses `4.2.4` this year, and `4.2.5` was assessed in `4CHIF` last year with a result of every student but E, who joined later
- **THEN** the course's coverage of `4.2` is all and says that `4.2.5` counts by `2026/27`, and E's coverage is some
