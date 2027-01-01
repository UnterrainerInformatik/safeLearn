## ADDED Requirements

### Requirement: A class has a layer of competences of its own

A class over its school years (`study-programmes`) SHALL be able to hold, for a curriculum of its programme, a layer over the school's competences:

- **changed**: for a competence of the school a name, and optionally a description, of its own, within the limits of a competence's name and description. The class's pages and tools SHALL show the class's wording and SHALL be able to tell the school's.
- **struck**: a competence of the school that the class does not teach.
- **own**: a competence that only the class has, with a name, a description, a semester, a grade, and a legal competence of the curriculum or none, as a competence of the school has them.

A name of the layer SHALL be unique, whatever its capitalization, among the names the class sees in that curriculum: the school's, as the class words them, and its own. With its own, a class SHALL have at most 24 competences in a grade. A competence the class changed or struck SHALL keep its label; a struck one SHALL keep its place in the numbering, so that no label of the class differs from the school's. A class's own competence SHALL be labelled after the school's competences of its legal competence, in the order of the class's own.

The layer SHALL change nothing for the school and for any other class, SHALL hold in each of the class's school years, and SHALL be stored as what departs alone: taking a change or a strike back SHALL leave nothing stored, and a class SHALL follow every later change of a school's competence it has not changed. Removing a competence of the school SHALL remove what classes hold for it; removing a legal competence SHALL leave a class's own competences of it without a legal competence, as it leaves the school's.

A changed and a struck competence SHALL keep every tick. A class's own competence SHALL be ticked on gradebook columns and on results of that class's courses alone, and on no page and no online test; it SHALL be shown to nobody outside the class's pages and tools. A struck competence SHALL be owed by no course of the class (`curriculum-grades`): it SHALL NOT be told as not assessed, no student of the class SHALL be missing it, and the coverage of its legal competence SHALL be told for the class without it. A class's own competence SHALL be owed by the class's course of the grade it is taught in.

Who may change a class's layer is said in `class-curriculum`, "Who may change what".

#### Scenario: Another wording

- **WHEN** `5CHIF` changes `5.2.3 Message Queues und MQTT` to `Message Queues, MQTT und Kafka`
- **THEN** the gradebook of `WMC` of `5CHIF` names `5.2.3` by the new wording, the gradebook of `5BHIF` by the school's, and the ticks of `5.2.3` are as they were

#### Scenario: Struck

- **WHEN** `5CHIF` strikes `5.2.4`, which is ticked on the pages of `Parallel Algorithms`, and no column of `5CHIF` assesses it
- **THEN** the gradebook of `5CHIF` does not tell `5.2.4` as not assessed, the coverage of `5.2` counts three competences for `5CHIF`, `5.2.5` is still labelled `5.2.5`, and `5BHIF` owes `5.2.4`

#### Scenario: Taken up again

- **WHEN** the strike is taken back
- **THEN** `5CHIF` owes `5.2.4` again, and nothing is stored for it

#### Scenario: The class's own

- **WHEN** `5CHIF` adds `Kafka Streams einsetzen` to `5.2`, which has five competences of the school
- **THEN** it is labelled `5.2.6` for `5CHIF`, a column of `WMC` of `5CHIF` can be ticked for it, no page can, and `5BHIF` is told nothing of it

#### Scenario: The school changes the wording

- **WHEN** an admin renames `5.2.1` for the school, which `5CHIF` has not changed, and `5.2.3`, which it has
- **THEN** `5CHIF` shows the new name of `5.2.1` and keeps its own wording of `5.2.3`

#### Scenario: A name that is taken

- **WHEN** `5CHIF` adds a competence named like one of the school's in `WMC`
- **THEN** it is refused

## MODIFIED Requirements

### Requirement: A curriculum holds competences

A curriculum SHALL hold competences, at most 24 in each grade (`curriculum-grades`). A competence SHALL have a name of 1 to 80 characters, unique among the curriculum's competences whatever its capitalization; a description of at most 1000 characters, which MAY be empty; the semester it belongs to: the first, the second, or the whole year; and the legal competence of the same curriculum it belongs to, or none. A name that is empty, only whitespace, too long or taken, a description that is too long, a legal competence that does not exist or belongs to another curriculum, and a twenty-fifth competence of a grade SHALL be refused. A competence's semester SHALL be independent of its legal competence's semester.

The competences SHALL be ordered by their legal competence, in the legal competences' order, those without a legal competence last, and within one legal competence in an order of their own. A competence SHALL be shown with its label: the number of its legal competence, which starts with the grade the regulation names (see "A curriculum holds legal competences"), a full stop and its place among that legal competence's competences, starting at 1. A competence without a legal competence SHALL be labelled by its own grade, `.–.` and its place among the competences of that grade that have none. A label SHALL NOT change when a competence is taught in another grade than the regulation names. The label SHALL be computed in one place and SHALL be stored nowhere; every page and every tool SHALL show that label and SHALL compute none of its own.

Giving a competence another legal competence, or none, SHALL leave every tick that names it as it is: on pages, on online tests, on gradebook columns and on results.

Competences SHALL belong to their curriculum alone: two curricula SHALL share none, and closing a school year, deleting a class or deleting a course SHALL leave them as they are. Deleting a curriculum SHALL delete its competences. Every teacher SHALL be able to read the competences of every curriculum. These competences are the school's: only a session acting as an admin SHALL be able to add, change, reorder and remove them and to assign them to a grade; any other such write SHALL be refused and SHALL change nothing. Every teacher SHALL be able to tick them (see "Competences are assigned to the pages of a curriculum"). What a class changes for itself is said in "A class has a layer of competences of its own". In German a competence SHALL be called "Kernkompetenz" on every page and in every tool's description. A student SHALL be told nothing of competences or of legal competences: not on a page, not in the data of a page, and not through the reader.

Removing a competence SHALL remove every tick that names it: on pages, on online tests, on gradebook columns and on results.

#### Scenario: The competences of WMC 4

- **WHEN** `WMC` holds, as the first two legal competences of grade 4, `Verteilte Systeme entwickeln und testen` and `Sichere mobile Applikationen`, and an admin gives the first the competences `Backend und REST entwickeln`, `Datenanbindung mit JPA`, `Deployment mit Docker und Kubernetes` and `Testen und Analysieren` and the second the competence `Authentifizierung mit OIDC`
- **THEN** the curriculum holds the five, labelled `4.1.1`, `4.1.2`, `4.1.3`, `4.1.4` and `4.2.1`

#### Scenario: A first-year competence

- **WHEN** an admin gives `POSE 1` the competence `Einfache Programme entwickeln` for the whole year
- **THEN** it is stored for the whole year and belongs to neither semester alone

#### Scenario: A name that is taken

- **WHEN** an admin adds `datenanbindung mit jpa` to `WMC 4`, which holds `Datenanbindung mit JPA`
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

- **WHEN** an admin adds `Teamarbeit` to `WMC` for grade 4 without a legal competence
- **THEN** it stands after every competence that has one and is labelled `4.–.1`

#### Scenario: A different semester

- **WHEN** a legal competence belongs to the first semester and an admin sets one of its competences to the second
- **THEN** both are stored as set

#### Scenario: Taught a grade earlier

- **WHEN** `Deployment mit Docker und Kubernetes`, labelled `5.1.3`, is assigned to grade 4
- **THEN** it is still labelled `5.1.3`

#### Scenario: Twenty-four in one grade

- **WHEN** `WMC` holds 24 competences of grade 4 and 10 of grade 5, and an admin adds one more to each grade
- **THEN** the one of grade 4 is refused and the one of grade 5 is stored

#### Scenario: A teacher changes a school's competence

- **WHEN** a teacher who is not an admin renames or removes a competence of `WMC` for the school
- **THEN** it is refused, and the competence and its ticks are as they were

### Requirement: A curriculum holds legal competences

A curriculum SHALL hold legal competences in an order, at most 24 in each grade. A legal competence SHALL have a name of 1 to 80 characters, unique among the curriculum's legal competences whatever its capitalization; a description of at most 1000 characters, meant for the regulation's sentence word for word; a subject matter of at most 1000 characters; a source of at most 300 characters; and the grade and the semester the regulation names for it (`curriculum-grades`): a grade, and the first semester, the second, or the whole year. Description, subject matter and source MAY be empty. A name that is empty, only whitespace, too long or taken, a text that is too long, a missing grade and a twenty-fifth legal competence of a grade SHALL be refused. A legal competence SHALL be shown with its number: its grade, a full stop and its place among the legal competences of that grade, starting at 1. Adding, removing or moving a legal competence of one grade SHALL change no number of another grade.

A legal competence SHALL be a reference only: no page, online test, gradebook column or result SHALL be ticked for it. Legal competences SHALL belong to their curriculum alone, SHALL go with it when it is deleted, SHALL be readable by every teacher, and SHALL be added, changed, reordered, removed and assigned to a grade by a session acting as an admin alone; any other such write SHALL be refused and SHALL change nothing.

Removing a legal competence SHALL remove no competence and no tick: its competences SHALL stay, without a legal competence. Putting a removed legal competence back SHALL give it its place and SHALL link again each of its former competences that still exists and has no legal competence.

#### Scenario: The regulation's sentence

- **WHEN** an admin gives `WMC` the legal competence `Verteilte Systeme entwickeln und testen` for grade 4 and the first semester, with the regulation's sentence, its Lehrstoff and the source `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester`
- **THEN** it is stored with all of them and numbered `4.1`

#### Scenario: Removing a legal competence

- **WHEN** an admin removes legal competence `4.1` of `WMC`, which has four competences ticked on thirty pages
- **THEN** the four competences and their thirty ticks are still there, the four are without a legal competence, the former `4.2` is numbered `4.1`, and `5.1` is still `5.1`

#### Scenario: Put back

- **WHEN** the admin undoes that removal
- **THEN** the legal competence is numbered `4.1` again and its four competences are labelled `4.1.1` to `4.1.4`

#### Scenario: One was linked elsewhere meanwhile

- **WHEN** one of the four was given another legal competence before the removal is undone
- **THEN** it stays with that one, and the other three are linked again

#### Scenario: Nothing to tick

- **WHEN** a tick is written that names a legal competence instead of a competence
- **THEN** it is refused

#### Scenario: A teacher changes a legal competence

- **WHEN** a teacher who is not an admin changes the description of a legal competence
- **THEN** it is refused
