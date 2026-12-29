## MODIFIED Requirements

### Requirement: A curriculum holds competences

A curriculum SHALL hold competences, at most 24. A competence SHALL have a name of 1 to 80 characters, unique among the curriculum's competences whatever its capitalization; a description of at most 1000 characters, which MAY be empty; the semester it belongs to: the first, the second, or the whole year; and the legal competence of the same curriculum it belongs to, or none. A name that is empty, only whitespace, too long or taken, a description that is too long, a legal competence that does not exist or belongs to another curriculum, and a twenty-fifth competence SHALL be refused. A competence's semester SHALL be independent of its legal competence's semester.

The competences SHALL be ordered by their legal competence, in the legal competences' order, those without a legal competence last, and within one legal competence in an order of their own. A competence SHALL be shown with its label: the number of its legal competence, a full stop and its place among that legal competence's competences, both starting at 1. A competence without a legal competence SHALL be labelled by its place alone in a curriculum that holds no legal competence, and by `–.` and its place in a curriculum that holds some. The label SHALL be computed in one place and SHALL be stored nowhere; every page and every tool SHALL show that label and SHALL compute none of its own.

Giving a competence another legal competence, or none, SHALL leave every tick that names it as it is: on pages, on online tests, on gradebook columns and on results.

Competences SHALL belong to their curriculum alone: two curricula SHALL share none, and closing a school year, deleting a class or deleting a course SHALL leave them as they are. Deleting a curriculum SHALL delete its competences. Every teacher SHALL be able to read and to change the competences of every curriculum. A student SHALL be told nothing of competences or of legal competences: not on a page, not in the data of a page, and not through the reader.

Removing a competence SHALL remove every tick that names it: on pages, on online tests, on gradebook columns and on results.

#### Scenario: The competences of WMC 4

- **WHEN** `WMC 4` holds the legal competences `Verteilte Systeme entwickeln und testen` and `Sichere mobile Applikationen`, and a teacher gives the first the competences `Backend und REST entwickeln`, `Datenanbindung mit JPA`, `Deployment mit Docker und Kubernetes` and `Testen und Analysieren` and the second the competence `Authentifizierung mit OIDC`
- **THEN** the curriculum holds the five, labelled `1.1`, `1.2`, `1.3`, `1.4` and `2.1`

#### Scenario: A first-year competence

- **WHEN** a teacher gives `POSE 1` the competence `Einfache Programme entwickeln` for the whole year
- **THEN** it is stored for the whole year and belongs to neither semester alone

#### Scenario: A name that is taken

- **WHEN** a teacher adds `datenanbindung mit jpa` to `WMC 4`, which holds `Datenanbindung mit JPA`
- **THEN** it is refused and no competence is added

#### Scenario: Two curricula

- **WHEN** `WMC 4` and `WMC 5` each hold a competence named `Verteilte Systeme`
- **THEN** both are stored, and a change of one changes nothing in the other

#### Scenario: A student asks

- **WHEN** a student of a course that uses `WMC 4` reads the course's lesson log, their own results and the reader's sidebar
- **THEN** none of them names a competence or a legal competence

#### Scenario: Moved to another legal competence

- **WHEN** `Testen und Analysieren`, labelled `1.4` and ticked on six pages and one column, is given the second legal competence
- **THEN** it is labelled `2.2`, and it carries the same seven ticks

#### Scenario: A legal competence of another curriculum

- **WHEN** a competence of `WMC 4` is given a legal competence of `WMC 5`
- **THEN** it is refused, and the competence stays where it was

#### Scenario: A school-autonomous subject

- **WHEN** `DDP 3`, which holds no legal competence, is given the competences `Daten modellieren` and `Dashboards bauen`
- **THEN** both are stored without a legal competence and are labelled `1` and `2`

#### Scenario: One without a legal competence beside others

- **WHEN** a teacher adds `Teamarbeit` to `WMC 4` without a legal competence
- **THEN** it stands after every competence that has one and is labelled `–.1`

#### Scenario: A different semester

- **WHEN** a legal competence belongs to the first semester and a teacher sets one of its competences to the second
- **THEN** both are stored as set

## ADDED Requirements

### Requirement: A curriculum holds legal competences

A curriculum SHALL hold legal competences in an order, at most 24. A legal competence SHALL have a name of 1 to 80 characters, unique among the curriculum's legal competences whatever its capitalization; a description of at most 1000 characters, meant for the regulation's sentence word for word; a subject matter of at most 1000 characters; a source of at most 300 characters; and a semester: the first, the second, or the whole year. Description, subject matter and source MAY be empty. A name that is empty, only whitespace, too long or taken, a text that is too long and a twenty-fifth legal competence SHALL be refused. A legal competence SHALL be shown with its number, which is its place in the order, starting at 1.

A legal competence SHALL be a reference only: no page, online test, gradebook column or result SHALL be ticked for it. Legal competences SHALL belong to their curriculum alone, SHALL go with it when it is deleted, and SHALL be readable and changeable by every teacher, as competences are.

Removing a legal competence SHALL remove no competence and no tick: its competences SHALL stay, without a legal competence. Putting a removed legal competence back SHALL give it its place and SHALL link again each of its former competences that still exists and has no legal competence.

#### Scenario: The regulation's sentence

- **WHEN** a teacher gives `WMC 4` the legal competence `Verteilte Systeme entwickeln und testen` for the first semester, with the regulation's sentence, its Lehrstoff and the source `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester`
- **THEN** it is stored with all four and numbered 1

#### Scenario: Removing a legal competence

- **WHEN** a teacher removes legal competence 1 of `WMC 4`, which has four competences ticked on thirty pages
- **THEN** the four competences and their thirty ticks are still there, the four are without a legal competence, and the former legal competence 2 is numbered 1

#### Scenario: Put back

- **WHEN** the teacher undoes that removal
- **THEN** the legal competence is numbered 1 again and its four competences are labelled `1.1` to `1.4`

#### Scenario: One was linked elsewhere meanwhile

- **WHEN** one of the four was given another legal competence before the removal is undone
- **THEN** it stays with that one, and the other three are linked again

#### Scenario: Nothing to tick

- **WHEN** a tick is written that names a legal competence instead of a competence
- **THEN** it is refused

### Requirement: The coverage of a legal competence is derived

For a course whose curriculum holds legal competences, and for each of its students, the coverage of each legal competence SHALL be told as one of four states: **all** of its competences assessed, **some** of them, **none** of them, or **no competence** when it has none. For the course a competence SHALL count when it is assessed in the course, for a student when the student is assessed in it (see "A student's missing assessments are told to teachers"). The coverage SHALL be computed when a page or a tool shows it, SHALL be stored nowhere, and SHALL carry no grade and no percentage. It SHALL be told to the teachers who may see the course's gradebook and to nobody else, and not for a course of a closed school year.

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
