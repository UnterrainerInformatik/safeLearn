## MODIFIED Requirements

### Requirement: A curriculum holds legal competences

Each regulation of a curriculum (`regulations`) SHALL hold legal competences in an order, at most 24 in each grade. A legal competence SHALL have a name of 1 to 80 characters, unique among the legal competences of its regulation whatever its capitalization; a description of at most 1000 characters, meant for the regulation's sentence word for word; a subject matter of at most 1000 characters; a source of at most 300 characters; and the grade and the semester the regulation names for it (`curriculum-grades`): a grade, and the first semester, the second, or the whole year. Description, subject matter and source MAY be empty. A name that is empty, only whitespace, too long or taken, a text that is too long, a missing grade and a twenty-fifth legal competence of a grade SHALL be refused. A legal competence SHALL be shown with its number: its grade, a full stop and its place among the legal competences of that grade in its regulation, starting at 1. Adding, removing or moving a legal competence of one grade SHALL change no number of another grade, and nothing in another regulation.

A legal competence SHALL be a reference only: no page, online test, gradebook column or result SHALL be ticked for it. Legal competences SHALL belong to one regulation of their curriculum alone, SHALL go with it when it is deleted, SHALL be readable by every teacher, and SHALL be added, changed, reordered, removed and assigned to a grade by a session acting as an admin alone; any other such write SHALL be refused and SHALL change nothing.

A competence of a line SHALL be put under a legal competence of the regulation the line belongs to (`curriculum-lines`) alone; any other SHALL be refused.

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

#### Scenario: One name in two regulations

- **WHEN** `WMC` holds `Verteilte Systeme entwickeln und testen` in its first regulation and in the one from 2028 on
- **THEN** both are stored, each numbered within its own regulation

#### Scenario: A legal competence of the other regulation

- **WHEN** a competence of `Default`, a line of the first regulation, is put under a legal competence of the regulation from 2028 on
- **THEN** it is refused
