# competences Specification

## Purpose
Holds, per curriculum, the competences the official curriculum demands, assigns them to the curriculum's pages and online tests, and derives from that which competences each gradebook column assesses and in which of them a student has not been assessed yet.

## Requirements

### Requirement: A curriculum holds competences

A curriculum SHALL hold competences in an order, at most 24. A competence SHALL have a name of 1 to 80 characters, unique among the curriculum's competences whatever its capitalization; a description of at most 1000 characters, which MAY be empty; and the semester it belongs to: the first, the second, or the whole year. A name that is empty, only whitespace, too long or taken, a description that is too long, and a twenty-fifth competence SHALL be refused. A competence SHALL be shown with its number, which is its place in the order, starting at 1.

Competences SHALL belong to their curriculum alone: two curricula SHALL share none, and closing a school year, deleting a class or deleting a course SHALL leave them as they are. Deleting a curriculum SHALL delete its competences. Every teacher SHALL be able to read and to change the competences of every curriculum. A student SHALL be told nothing of competences: not on a page, not in the data of a page, and not through the reader.

Removing a competence SHALL remove every tick that names it: on pages, on online tests, on gradebook columns and on results.

#### Scenario: The competences of WMC 4

- **WHEN** a teacher gives `WMC 4` the competences `Verteilte Systeme erklären` and `Verteilte Systeme entwerfen und implementieren` in the first semester and `Sichere mobile Applikationen` and `Synchronisation zwischen Applikationen` in the second, each with the Lehrplan's sentence as its description
- **THEN** the curriculum holds the four, numbered 1 to 4, each with its semester and its description

#### Scenario: A first-year competence

- **WHEN** a teacher gives `POSE 1` the competence `Einfache Programme entwickeln` for the whole year
- **THEN** it is stored for the whole year and belongs to neither semester alone

#### Scenario: A name that is taken

- **WHEN** a teacher adds `verteilte systeme erklären` to `WMC 4`, which holds `Verteilte Systeme erklären`
- **THEN** it is refused and no competence is added

#### Scenario: Two curricula

- **WHEN** `WMC 4` and `WMC 5` each hold a competence named `Verteilte Systeme`
- **THEN** both are stored, and a change of one changes nothing in the other

#### Scenario: A student asks

- **WHEN** a student of a course that uses `WMC 4` reads the course's lesson log, their own results and the reader's sidebar
- **THEN** none of them names a competence

### Requirement: Competences are assigned to the pages of a curriculum

A competence SHALL be assignable to a page of its curriculum by a tick. A page SHALL be able to carry several ticks, and a competence SHALL be able to be ticked on any number of pages, whatever the page's kind (`material-names`) and whatever the semester of its block. A tick SHALL belong to the curriculum and the page: the same page in several items of the curriculum SHALL show the same ticks, and the same page in another curriculum SHALL have none of them. A text item and a divider SHALL carry no ticks.

The ticks of a page SHALL stay when its items are moved, removed and added again, and when the curriculum is written anew as a whole (`mcp-planning-tools`). A page whose path no longer names a page of the corpus SHALL keep its ticks. When a moved page's path is corrected in every place at once (`corpus-references`), its ticks SHALL follow it. When a dead item is given another page (`curriculum`), the new page SHALL take over the dead page's ticks if it has none of its own.

#### Scenario: Several competences on one presentation

- **WHEN** a teacher ticks the competences 1 and 2 on `(01) ACID, BASE and Event Sourcing (PRES)` in `WMC 5`
- **THEN** the page carries both, and they are still there after a reload

#### Scenario: The same page twice

- **WHEN** `(02) CDI (HW)` stands in the blocks `CDI` and `Repetition` of one curriculum and a teacher ticks competence 3 on the first
- **THEN** the second shows the tick as well

#### Scenario: Removed and added again

- **WHEN** a teacher removes the item of `(04) Queries (PRES)`, which carries competence 2, and later adds the page to another block
- **THEN** the item shows competence 2 ticked

#### Scenario: A moved page

- **WHEN** the folder of `(04) Queries (PRES)` is renamed in the corpus and the references page corrects the path
- **THEN** the page carries the same ticks under its new path

#### Scenario: A removed competence

- **WHEN** a teacher removes competence 2, which is ticked on nine pages
- **THEN** none of the nine pages carries it, and the competences after it are numbered one lower

### Requirement: An online test carries the competences of its units' pages

A planned online test (`planned-assessments`) SHALL carry, without being ticked, every competence ticked on a presentation (`PRES`) or a technology sheet (`TECH`) of its curriculum whose category of the question pool, found as `planned-assessments` proposes the units, is one of the test's units or lies below one. These derived competences SHALL follow every change of these pages' ticks and of the test's units, SHALL be shown as derived, and SHALL NOT be removable on the test. A teacher SHALL be able to tick further competences on the online test itself; the test SHALL carry both.

#### Scenario: Derived from one presentation

- **WHEN** the online test `ACID and BASE` names the unit `WMC 5 / Architecture / (01) ACID, BASE and Event Sourcing`, and the presentation of that unit carries the competences 1 and 2
- **THEN** the online test carries 1 and 2 as derived

#### Scenario: A unit that is a topic

- **WHEN** an online test names the unit `WMC 5 / Architecture`, and the three presentations of that topic carry the competences 1, 1 and 3
- **THEN** the online test carries 1 and 3

#### Scenario: A technology sheet of the unit

- **WHEN** a technology sheet with the unit's number lies beside that presentation and carries competence 3
- **THEN** the online test `ACID and BASE` carries 1, 2 and 3 as derived

#### Scenario: One more by hand

- **WHEN** a teacher ticks competence 4 on that online test
- **THEN** it carries 1 and 3 as derived and 4 as its own, and unticking 4 leaves 1 and 3

#### Scenario: The presentation loses a tick

- **WHEN** a teacher unticks competence 2 on the presentation `ACID, BASE and Event Sourcing`
- **THEN** the online test `ACID and BASE` no longer carries 2

### Requirement: A gradebook column assesses competences

A gradebook column of a course that uses a curriculum SHALL assess the competences of that curriculum that it takes from the curriculum and those ticked on the column itself, together:

- a column created from a planned item (`planned-assessments`) SHALL take the competences of that item: of its page, or of its online test;
- a homework, a project, a test or a short test with a handout SHALL take the competences of every handout that is a page of the course's curriculum;
- an online test assembled by hand SHALL take the competences of the curriculum's presentations and technology sheets whose category of the question pool holds one of its questions or lies above one;
- every column SHALL be able to carry ticks of its own, which a teacher who may change the column sets and takes away.

What a column takes from the curriculum SHALL follow every change of the curriculum's ticks, also for a column that holds results. A project's `+`/`−` column SHALL assess nothing. An exam column SHALL assess only what is ticked on it. A single student's result in an exam column SHALL be able to carry competences of its own, which SHALL apply to that student in place of the column's; a result without its own SHALL follow the column's. A column of a course without a curriculum SHALL assess nothing, and after the course is given another curriculum only competences of that curriculum SHALL count.

#### Scenario: A homework from the plan

- **WHEN** `(02) CDI (HW)` carries the competences 2 and 3 in `WMC 4`, and its lesson is taken over in the lesson log of `4AHIF`
- **THEN** the homework column `CDI` of `4AHIF` assesses 2 and 3

#### Scenario: A homework created by hand

- **WHEN** a teacher adds a homework column in the sheet and chooses the handout `(03) JPA (HW)`, which carries competence 1 in the course's curriculum
- **THEN** the column assesses competence 1

#### Scenario: A participation column

- **WHEN** a teacher ticks competence 4 in the dialog of a participation column
- **THEN** the column assesses competence 4

#### Scenario: A tick added later

- **WHEN** the short test `Quickie CDI` holds results of the whole class, and a teacher then ticks competence 3 on its page in the curriculum
- **THEN** the column assesses competence 3, and every student with a result in it counts as assessed in 3

#### Scenario: An oral exam for two students

- **WHEN** an exam column is ticked for competence 1, student A's result in it has no competences of its own, and student B's result is set to the competences 2 and 3
- **THEN** the exam assesses 1 for A and 2 and 3 for B

#### Scenario: Another curriculum

- **WHEN** a participation column is ticked for competence 4 of `WMC 4`, and the course is then given `WMC 5`
- **THEN** the column assesses nothing until it is ticked for a competence of `WMC 5`

### Requirement: A student's missing assessments are told to teachers

A student SHALL count as assessed in a competence when they have a result in a column of the course, in its school year, that assesses the competence for them. Any stored result SHALL count, whatever its value, its column's weight and its release; for an online test, a submitted attempt SHALL count. A field without a result SHALL NOT count.

A competence SHALL count as assessed in the course when a column that is not an exam assesses it and holds a result of at least one student. A student SHALL be missing a competence when it is assessed in the course and the student is not assessed in it. A competence of the course's curriculum that is not assessed in the course SHALL be told for the course as a whole and SHALL NOT count as missing for any student.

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
