## ADDED Requirements

### Requirement: A competence is assigned to the grade the school teaches it in

A legal competence SHALL be assignable to a grade and a semester the school teaches it in, apart from those the regulation names; unassigned, the regulation's SHALL hold. A competence SHALL be assignable to a grade of its own; unassigned, it SHALL be taught in the grade its legal competence is taught in. Its semester SHALL be the one it holds. A competence without a legal competence SHALL always carry a grade, and one without SHALL be refused.

A competence SHALL be told as **brought forward** when it is taught in an earlier grade than the regulation names for its legal competence, and as **moved back** when in a later one. This SHALL be derived when a page or a tool shows it and SHALL be stored nowhere. Assigning a competence or a legal competence to another grade SHALL change no tick, no label and no number.

#### Scenario: A whole legal competence

- **WHEN** legal competence `5.2`, required in grade 5, is assigned to grade 4
- **THEN** each of its competences without a grade of its own is taught in grade 4 and told as brought forward

#### Scenario: One competence alone

- **WHEN** `5.1` stays in grade 5 and its competence `5.1.3` is assigned to grade 4
- **THEN** `5.1.3` is taught in grade 4 and brought forward, and `5.1.1` and `5.1.2` are taught in grade 5

#### Scenario: Back to the regulation

- **WHEN** the assignment of `5.1.3` is removed
- **THEN** it is taught in grade 5, is told as neither, and carries the ticks it had

#### Scenario: Without a legal competence and without a grade

- **WHEN** a competence is written without a legal competence and without a grade
- **THEN** it is refused

## MODIFIED Requirements

### Requirement: A curriculum holds competences

A curriculum SHALL hold competences, at most 24 in each grade (`curriculum-grades`). A competence SHALL have a name of 1 to 80 characters, unique among the curriculum's competences whatever its capitalization; a description of at most 1000 characters, which MAY be empty; the semester it belongs to: the first, the second, or the whole year; and the legal competence of the same curriculum it belongs to, or none. A name that is empty, only whitespace, too long or taken, a description that is too long, a legal competence that does not exist or belongs to another curriculum, and a twenty-fifth competence of a grade SHALL be refused. A competence's semester SHALL be independent of its legal competence's semester.

The competences SHALL be ordered by their legal competence, in the legal competences' order, those without a legal competence last, and within one legal competence in an order of their own. A competence SHALL be shown with its label: the number of its legal competence, which starts with the grade the regulation names (see "A curriculum holds legal competences"), a full stop and its place among that legal competence's competences, starting at 1. A competence without a legal competence SHALL be labelled by its own grade, `.–.` and its place among the competences of that grade that have none. A label SHALL NOT change when a competence is taught in another grade than the regulation names. The label SHALL be computed in one place and SHALL be stored nowhere; every page and every tool SHALL show that label and SHALL compute none of its own.

Giving a competence another legal competence, or none, SHALL leave every tick that names it as it is: on pages, on online tests, on gradebook columns and on results.

Competences SHALL belong to their curriculum alone: two curricula SHALL share none, and closing a school year, deleting a class or deleting a course SHALL leave them as they are. Deleting a curriculum SHALL delete its competences. Every teacher SHALL be able to read and to change the competences of every curriculum. A student SHALL be told nothing of competences or of legal competences: not on a page, not in the data of a page, and not through the reader.

Removing a competence SHALL remove every tick that names it: on pages, on online tests, on gradebook columns and on results.

#### Scenario: The competences of WMC 4

- **WHEN** `WMC` holds, as the first two legal competences of grade 4, `Verteilte Systeme entwickeln und testen` and `Sichere mobile Applikationen`, and a teacher gives the first the competences `Backend und REST entwickeln`, `Datenanbindung mit JPA`, `Deployment mit Docker und Kubernetes` and `Testen und Analysieren` and the second the competence `Authentifizierung mit OIDC`
- **THEN** the curriculum holds the five, labelled `4.1.1`, `4.1.2`, `4.1.3`, `4.1.4` and `4.2.1`

#### Scenario: A first-year competence

- **WHEN** a teacher gives `POSE 1` the competence `Einfache Programme entwickeln` for the whole year
- **THEN** it is stored for the whole year and belongs to neither semester alone

#### Scenario: A name that is taken

- **WHEN** a teacher adds `datenanbindung mit jpa` to `WMC 4`, which holds `Datenanbindung mit JPA`
- **THEN** it is refused and no competence is added

#### Scenario: Two curricula

- **WHEN** `WMC` and `POSE` each hold a competence named `Verteilte Systeme`
- **THEN** both are stored, and a change of one changes nothing in the other

#### Scenario: A student asks

- **WHEN** a student of a course that uses `WMC 4` reads the course's lesson log, their own results and the reader's sidebar
- **THEN** none of them names a competence or a legal competence

#### Scenario: Moved to another legal competence

- **WHEN** `Testen und Analysieren`, labelled `4.1.4` and ticked on six pages and one column, is given the second legal competence
- **THEN** it is labelled `4.2.2`, and it carries the same seven ticks

#### Scenario: A legal competence of another curriculum

- **WHEN** a competence of `WMC` is given a legal competence of `POSE`
- **THEN** it is refused, and the competence stays where it was

#### Scenario: A school-autonomous subject

- **WHEN** `DDP 3`, which holds no legal competence, is given the competences `Daten modellieren` and `Dashboards bauen` for grade 3
- **THEN** both are stored without a legal competence and are labelled `3.–.1` and `3.–.2`

#### Scenario: One without a legal competence beside others

- **WHEN** a teacher adds `Teamarbeit` to `WMC` for grade 4 without a legal competence
- **THEN** it stands after every competence that has one and is labelled `4.–.1`

#### Scenario: A different semester

- **WHEN** a legal competence belongs to the first semester and a teacher sets one of its competences to the second
- **THEN** both are stored as set

#### Scenario: Taught a grade earlier

- **WHEN** `Deployment mit Docker und Kubernetes`, labelled `5.1.3`, is assigned to grade 4
- **THEN** it is still labelled `5.1.3`

#### Scenario: Twenty-four in one grade

- **WHEN** `WMC` holds 24 competences of grade 4 and 10 of grade 5, and a teacher adds one more to each grade
- **THEN** the one of grade 4 is refused and the one of grade 5 is stored

### Requirement: A curriculum holds legal competences

A curriculum SHALL hold legal competences in an order, at most 24 in each grade. A legal competence SHALL have a name of 1 to 80 characters, unique among the curriculum's legal competences whatever its capitalization; a description of at most 1000 characters, meant for the regulation's sentence word for word; a subject matter of at most 1000 characters; a source of at most 300 characters; and the grade and the semester the regulation names for it (`curriculum-grades`): a grade, and the first semester, the second, or the whole year. Description, subject matter and source MAY be empty. A name that is empty, only whitespace, too long or taken, a text that is too long, a missing grade and a twenty-fifth legal competence of a grade SHALL be refused. A legal competence SHALL be shown with its number: its grade, a full stop and its place among the legal competences of that grade, starting at 1. Adding, removing or moving a legal competence of one grade SHALL change no number of another grade.

A legal competence SHALL be a reference only: no page, online test, gradebook column or result SHALL be ticked for it. Legal competences SHALL belong to their curriculum alone, SHALL go with it when it is deleted, and SHALL be readable and changeable by every teacher, as competences are.

Removing a legal competence SHALL remove no competence and no tick: its competences SHALL stay, without a legal competence. Putting a removed legal competence back SHALL give it its place and SHALL link again each of its former competences that still exists and has no legal competence.

#### Scenario: The regulation's sentence

- **WHEN** a teacher gives `WMC` the legal competence `Verteilte Systeme entwickeln und testen` for grade 4 and the first semester, with the regulation's sentence, its Lehrstoff and the source `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester`
- **THEN** it is stored with all of them and numbered `4.1`

#### Scenario: Removing a legal competence

- **WHEN** a teacher removes legal competence `4.1` of `WMC`, which has four competences ticked on thirty pages
- **THEN** the four competences and their thirty ticks are still there, the four are without a legal competence, the former `4.2` is numbered `4.1`, and `5.1` is still `5.1`

#### Scenario: Put back

- **WHEN** the teacher undoes that removal
- **THEN** the legal competence is numbered `4.1` again and its four competences are labelled `4.1.1` to `4.1.4`

#### Scenario: One was linked elsewhere meanwhile

- **WHEN** one of the four was given another legal competence before the removal is undone
- **THEN** it stays with that one, and the other three are linked again

#### Scenario: Nothing to tick

- **WHEN** a tick is written that names a legal competence instead of a competence
- **THEN** it is refused

### Requirement: A student's missing assessments are told to teachers

A student SHALL count as assessed in a competence when they have a result in a column of the course, in its school year, that assesses the competence for them. Any stored result SHALL count, whatever its value, its column's weight and its release; for an online test, a submitted attempt SHALL count. A field without a result SHALL NOT count.

A competence SHALL count as assessed in the course when a column that is not an exam assesses it and holds a result of at least one student. A student SHALL be missing a competence when it is assessed in the course and the student is not assessed in it. A competence the course owes (`curriculum-grades`, "A course works on the grade of its class") that is not assessed in the course SHALL be told for the course as a whole and SHALL NOT count as missing for any student. A competence the course does not owe SHALL NOT be told as not assessed; once a column of the course assesses it, the rules above SHALL hold for it as for any other.

Which competences a student is missing SHALL be computed when a page shows it and SHALL be stored nowhere. It SHALL be told to the teachers who may see the course's gradebook, and to nobody else. For a course of a closed school year, for a course without a curriculum and for a curriculum without competences nothing SHALL be told.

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
