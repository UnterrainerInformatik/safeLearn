# study-programmes Specification

## Purpose

Holds the school types the school runs, each with the subjects of its table of lessons and the grades they are taught in, tells which programme a class belongs to and which classes of several school years are one class, so that the curricula of all subjects of a class can be shown and planned on one board.

## Requirements

### Requirement: A study programme holds the subjects of its table of lessons

The exam module SHALL hold study programmes (Schulart). A programme SHALL have a name of 1 to 80 characters, unique among the programmes whatever its capitalization (`Informatik`); a code of 2 to 16 lowercase letters and digits, unique among the programmes (`hif`); and a source of at most 300 characters, which MAY be empty, for the regulation it is taken from. A programme SHALL belong to no school year.

A programme SHALL hold one or more tables of lessons by starting year (`regulations`, "A programme holds tables of lessons by starting year"); the source SHALL be each table's own. A table SHALL hold subjects in an order, the order of the regulation's table of lessons. The subjects of a programme SHALL be, for a class, those of the table that holds for it, and where no class and no starting year is named those of any of its tables. Each subject SHALL be one curriculum (`curriculum`), and SHALL carry for each grade from 1 to 5 the weekly lessons the table names, a whole number from 0 to 20; a grade with 0 SHALL be a grade the subject is not taught in. A subject SHALL be taught in at least one grade. A curriculum SHALL be allowed in several programmes and SHALL be allowed in none; a curriculum SHALL stand in one table at most once. Deleting a curriculum SHALL take it out of every table of every programme; deleting a programme SHALL delete no curriculum.

Every teacher SHALL be able to read the programmes. Only a session acting as an admin SHALL be able to create, change and delete a programme and its subjects; any other write SHALL be refused and SHALL change nothing. A student SHALL be refused.

#### Scenario: The programme Informatik

- **WHEN** an admin creates the programme `Informatik` with the code `hif` and gives it `POSE` with lessons in the grades 1 to 5 and `WMC` with lessons in the grades 4 and 5 alone
- **THEN** the programme lists `POSE` before `WMC`, `POSE` is taught in five grades and `WMC` in two

#### Scenario: One subject in two programmes

- **WHEN** the curriculum `E` stands in `Informatik` and in `Elektronik`
- **THEN** both programmes list it, and a change of its blocks shows in both

#### Scenario: A teacher writes

- **WHEN** a session that acts as a teacher and not as an admin adds a subject to a programme
- **THEN** the write is refused and the programme is unchanged

#### Scenario: A code that is taken

- **WHEN** an admin creates a second programme with the code `hif`
- **THEN** it is refused

#### Scenario: Taught in no grade

- **WHEN** a subject is written with 0 lessons in every grade
- **THEN** it is refused

#### Scenario: Lessons of the new table

- **WHEN** an admin changes the lessons of `WMC` in the table of `Informatik` from 2028 on
- **THEN** the first table and the classes it holds for are unchanged

### Requirement: A class belongs to the programme its name ends in

The programme of a class SHALL be the programme whose code is the class's name without its leading digit and the one letter after it (`5chif` is `hif`). It SHALL be read from the name wherever it is needed and SHALL be stored nowhere. A class whose name names no programme in this way SHALL have none, and SHALL have no curriculum over its subjects (`class-curriculum`); every other page of it SHALL work as before.

#### Scenario: Three classes of one programme

- **WHEN** the programme `Informatik` has the code `hif`
- **THEN** `3bhif`, `4ihif` and `5chif` belong to it

#### Scenario: No programme

- **WHEN** a class is named `kolleg-a`
- **THEN** it has no programme, its page offers no curriculum over its subjects, and its courses work as before

#### Scenario: A programme is created later

- **WHEN** `2ahitm` exists and an admin then creates the programme `Medientechnik` with the code `hitm`
- **THEN** `2ahitm` belongs to it from the next reading on

### Requirement: A class is one class over its school years

Classes of several school years SHALL count as one class over the years when their names agree but for the leading digit and each started in the same school year, reckoned as the start of its school year less its grade (`curriculum-grades`) plus one: `4chif` of `2025/26` and `5chif` of `2026/27` are one class that started in 2022. This SHALL be read from the names and the school years and SHALL be stored nowhere. A class without a grade SHALL be a class of its own in each school year.

What a class holds over its years (`class-curriculum`) SHALL hold for each of those classes, also for one that is created later, and SHALL need no step at the change of the school year. Renaming a class SHALL make it the class over the years its new name says.

#### Scenario: The next school year

- **WHEN** an admin creates `5chif` in `2027/28` as the next class of `4chif` of `2026/27`
- **THEN** both are one class, and what was entered for `4chif` holds for `5chif`

#### Scenario: Two classes of one name

- **WHEN** `5chif` of `2026/27` and `5chif` of `2027/28` exist
- **THEN** they are two classes over the years, one started in 2022 and one in 2023

#### Scenario: A grade that does not exist yet

- **WHEN** `3bhif` exists in `2026/27` and no later school year exists
- **THEN** its grades 4 and 5 are told as the school years `2027/28` and `2028/29`

### Requirement: The regulations of the school's programmes are entered

The instance of the HTL Leonding SHALL hold a programme for each school type the school runs, and for each compulsory subject of its table of lessons a curriculum that holds the legal competences (`competences`) the regulation names for that subject in that programme: one for each area of each grade or semester the regulation divides the subject into, with the regulation's sentence word for word as its description, the regulation's subject matter, the grade and the semester the regulation names (the whole year where it names no semester), and as its source the annex, the number of the Federal Law Gazette with its amending version, and the semester or grade.

Two programmes SHALL share one curriculum for a subject only where the regulation gives both the same text. Entering the regulations SHALL add no competence, SHALL place no block, and SHALL leave the legal competences, competences and ticks that `WMC` and `POSE` hold as they are but for what the regulation corrects.

#### Scenario: A subject of the programme Informatik

- **WHEN** an admin opens `DBI` after the regulations are entered
- **THEN** it holds a legal competence for each area of each grade and semester of the regulation, each with the regulation's sentence, its subject matter and a source such as `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 5. Semester`

#### Scenario: The same text in two programmes

- **WHEN** the regulation gives `Deutsch` the same competences in `Informatik` and in `Elektronik`
- **THEN** both programmes hold the one curriculum `D`

#### Scenario: A different text

- **WHEN** the regulation gives `Angewandte Mathematik` other competences in `Elektronik` than in `Informatik`
- **THEN** each programme holds a curriculum of its own, and their names tell them apart

#### Scenario: What WMC held

- **WHEN** the regulations are entered
- **THEN** the 27 competences of `WMC` and their ticks are as they were
