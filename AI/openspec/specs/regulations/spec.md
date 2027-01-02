# regulations Specification

## Purpose
Lets an old and a new regulation hold side by side: the legal competences of a subject and the table of lessons of a programme each exist once per starting year, and a class is taught, planned and told by those of the year it started in.

## Requirements

### Requirement: A curriculum holds regulations by starting year

A curriculum (`curriculum`) SHALL hold one or more **regulations** (German *Verordnung*). Each SHALL hold legal competences of its own (`competences`). The first SHALL hold from the start and SHALL have no starting year; each other SHALL have a **starting year**, the calendar year in which the school year begins in which its first classes are in grade 1, and no two of a curriculum SHALL have the same. A regulation SHALL hold for the classes that started in its starting year or later, up to the year before the next regulation's. A new curriculum SHALL hold its first regulation, empty.

Where a curriculum holds more than one, a regulation SHALL be named by the starting years it holds for (`Klassen mit Start bis 2027`, `Klassen mit Start ab 2028`); where it holds one, the pages SHALL name none.

The blocks of a curriculum, their places in the school's standard, their items, the lesson plans and the planned work SHALL stay one set for all its regulations. Every teacher SHALL be able to read every regulation; a student SHALL be told nothing of them.

#### Scenario: Two regulations of one subject

- **WHEN** `WMC` holds its first regulation and one with the starting year 2028
- **THEN** the first is named as holding for classes that started up to 2027, the second for those from 2028 on, and each lists its own legal competences

#### Scenario: One regulation

- **WHEN** `DBI` holds its first regulation alone
- **THEN** its pages look as they did and name no regulation

#### Scenario: An amendment for everybody at once

- **WHEN** an admin changes the text of `4.1` in the first regulation of `WMC`
- **THEN** it is changed for every class that regulation holds for, and the regulation from 2028 on is unchanged

### Requirement: A programme holds tables of lessons by starting year

A study programme (`study-programmes`) SHALL hold one or more **tables of lessons** (German *Stundentafel*), each with its subjects in order, their weekly lessons and its source. The first SHALL have no starting year and each other one of its own, with the same rules as a curriculum's regulations. The starting years of a programme's tables and those of its subjects' regulations SHALL be independent of each other: a class SHALL be told each by the year it started in.

A subject MAY stand in one table of a programme and not in another. A subject that left the newer table SHALL stay a subject of the programme for the classes the older table holds for.

#### Scenario: Only the table changes

- **WHEN** `Informatik` holds a table from 2028 on that gives `WMC` three lessons in grade 2, and `WMC` holds one regulation
- **THEN** a class that started in 2028 is told three lessons and the legal competences every class has

#### Scenario: Only one subject changes

- **WHEN** `WMC` holds a regulation from 2029 on and `Informatik` holds one table
- **THEN** a class that started in 2029 is told the new legal competences of `WMC` and the one table

#### Scenario: A subject of its own in the new table

- **WHEN** the table of `Informatik` from 2028 on holds `D_IF` in the place of `D`
- **THEN** classes that started in 2028 have the subject `D_IF`, those that started before have `D`, and the other programmes keep `D`

### Requirement: The year a class started in decides

The regulation of a curriculum and the table of a programme that hold for a class SHALL follow from the year the class started in (`study-programmes`, "A class is one class over its school years"), in each of its school years. It SHALL be read wherever it is needed, SHALL be stored nowhere, and SHALL need no step when a class or a school year is created. For a class without a grade the school year of the class SHALL stand for the year it started in.

What a class is told of legal competences SHALL be told by the regulation of the line it follows or of its own copy; a class that follows no line SHALL be told the legal competences of the regulation its starting year names. Where the two differ, because the class chose its line before the regulation was started, the class SHALL keep its line and everything that hangs on it, and the pages that show the class's subject SHALL say that its line belongs to another regulation than the class and SHALL offer the lines of its regulation.

#### Scenario: Side by side

- **WHEN** `WMC` holds a regulation from 2028 on, and in 2031/32 `4AHIF` started in 2028 and `5AHIF` in 2027
- **THEN** `4AHIF` is told the legal competences from 2028 on and `5AHIF` those of the first regulation

#### Scenario: A new school year

- **WHEN** an admin creates `1AHIF` in 2028/29
- **THEN** the regulations and the table from 2028 on hold for it without anything being entered

#### Scenario: A line chosen before

- **WHEN** `1BHIF` started in 2028, chose the line `Maier` of the first regulation in September 2028, and a regulation from 2028 on is started in October
- **THEN** `1BHIF` still follows `Maier`, its board says that the line belongs to the regulation up to 2027, and no lesson, column or tick has changed

### Requirement: An admin starts a regulation in one step

A session acting as an admin SHALL be able to start, with one starting year, in one step: a table of lessons of a programme, a regulation for any number of curricula, or both. Each SHALL be created as a copy of the newest one there is: the table with its subjects, order, lessons and source, the regulation with its legal competences, their texts, numbers, grades, semesters and the school's assignments. The step SHALL create no line, SHALL change no line, no block, no competence, no tick and no class's choice, and SHALL be all or nothing.

The starting year SHALL be a whole year from 2000 to 2100 and SHALL lie after the newest starting year of each ticked one; else the step SHALL be refused and SHALL name what refuses it. A ticked curriculum that already holds a regulation with that very starting year, started from another programme, SHALL be left as it is and named as there already. With nothing ticked the step SHALL be refused.

Before anything is stored the step SHALL tell:

- what it will create;
- for each ticked curriculum the other programmes that hold it, for whose classes the new regulation holds too;
- the classes the instance holds that started in that year or later, and of these, per curriculum, those that chose no line and will follow none until the new regulation has a default line, and those that chose a line of an older regulation and keep it.

It SHALL be stored only after the admin confirmed. Any other session SHALL be refused.

#### Scenario: A large package

- **WHEN** an admin starts a regulation from 2028 on for `Informatik` with the table and ten of its subjects ticked
- **THEN** the table and the ten regulations exist from 2028 on, each holding what its predecessor holds, and the other subjects hold one regulation as before

#### Scenario: A shared subject

- **WHEN** `D` is among the ticked subjects
- **THEN** the step says before it is confirmed that `Medientechnik`, `Elektronik` and `Medizintechnik` hold `D` too and that it will hold for their classes

#### Scenario: The next programme

- **WHEN** the admin then starts the package from 2028 on for `Elektronik` with `D` ticked
- **THEN** `D` is named as there already and is not changed, and the rest is created

#### Scenario: Classes that have already started

- **WHEN** a regulation of `WMC` from 2026 on is started while `1AHIF`, which started in 2026 and chose no line, exists
- **THEN** the step names `1AHIF` as following no line in `WMC` until a default line is set

#### Scenario: A year that is not later

- **WHEN** `WMC` holds a regulation from 2028 on and one from 2027 on is started for it
- **THEN** it is refused, names `WMC`, and nothing is created

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin sends the step
- **THEN** it is refused and nothing is created

### Requirement: A starting year can be corrected and a regulation taken back

An admin SHALL be able to change the starting year of a regulation or of a table that has one, to a year between those of its neighbours, and SHALL be told before which classes then change their regulation or table. The change SHALL change nothing else.

An admin SHALL be able to delete a regulation that has a starting year, while no line belongs to it, a class's copy included; a refused deletion SHALL name the lines and the classes. An admin SHALL be able to delete a table that has a starting year. Both SHALL be asked for confirmation, naming how many legal competences or subjects go, and SHALL NOT be undone. The classes a deleted one held for SHALL be told by the one before it. The first regulation of a curriculum and the first table of a programme SHALL NOT be deletable alone.

#### Scenario: A year later than announced

- **WHEN** an admin changes the starting year 2028 of `WMC` to 2029
- **THEN** classes that started in 2028 are told the legal competences of the first regulation

#### Scenario: Started by mistake

- **WHEN** an admin deletes the regulation from 2028 on of `DBI`, which no line belongs to, and confirms
- **THEN** it is gone with its legal competences, and `DBI` looks as before

#### Scenario: A line belongs to it

- **WHEN** an admin deletes the regulation from 2028 on of `WMC`, to which the line `Default 2028` belongs
- **THEN** it is refused, and the answer names `Default 2028`

### Requirement: A page shows a programme's regulations side by side

The exam module SHALL have a page for each study programme, named **Regulations** (German *Verordnungen*), that lists the programme's tables of lessons and every subject of any of them with its regulations, so that the starting years of the table and of each subject stand side by side. A subject whose newest starting year differs from that of the newest table SHALL say so in words; it SHALL be a note and no fault. Each regulation of a subject SHALL say how many legal competences it holds and which line is its default line, or that it has none, and SHALL lead to the curriculum's first page with that regulation; each table SHALL show its weekly lessons and SHALL lead to the board for its starting year. Where two tables exist, the newest SHALL say per subject what differs from the one before: a subject that came or left, and lessons that changed.

On this page an admin SHALL start, correct and delete regulations and tables. Every teacher SHALL be able to read the page, without the controls that change something; a student SHALL be refused. It SHALL be reachable from the programme's board and from the list of curricula, SHALL offer the change between the programmes, SHALL tell nothing by colour alone, SHALL read in the light and the dark scheme, SHALL fit a screen 390 pixels wide without the page scrolling sideways, and SHALL follow the session's language (`ui-language`).

#### Scenario: One was forgotten

- **WHEN** `Informatik` holds a table from 2028 on, and of its subjects `WMC` holds a regulation from 2028 on and `POSE` its first alone
- **THEN** the page shows 2028 for the table and for `WMC`, and says for `POSE` that it has no regulation from 2028 on

#### Scenario: What the new table changes

- **WHEN** the table from 2028 on gives `WMC` three lessons in grade 2 where the first gives two
- **THEN** the page says so for `WMC` in words

#### Scenario: A teacher reads

- **WHEN** a teacher who is not an admin opens the page
- **THEN** it shows the same lists and no control that changes anything

### Requirement: Two regulations meet in the legal competences they share

A legal competence that was created as the copy of another SHALL count as the same one in the other regulation, whatever its texts, number, grade or semester are now; one that was added SHALL have no counterpart. Where something of a class is told over time and its lines belonged to different regulations - the comparison of a takeover (`line-takeover`) and the coverage forecast (`coverage-forecast`) - a competence that was assessed or held under a legal competence of an earlier regulation SHALL count for its counterpart in the regulation told. One without a counterpart SHALL be told among those without a legal competence. Within one regulation nothing SHALL change.

#### Scenario: A legal competence both hold

- **WHEN** `1BHIF` was assessed in `2.1.1` under `Maier` of the first regulation and then follows `Default 2028`, where the copy of `2.1` is numbered `2.3`
- **THEN** `2.3` is told as covered for `1BHIF`

#### Scenario: One that is gone

- **WHEN** `2.2` of the first regulation has no counterpart from 2028 on, and `1BHIF` was assessed in `2.2.1`
- **THEN** the comparison tells `2.2.1` as had, in the group without a legal competence

### Requirement: What was stored becomes the first regulation

When an instance takes this change in, each curriculum SHALL hold one regulation without a starting year with all its legal competences, and its lines and its default line SHALL belong to it; each programme SHALL hold one table without a starting year with its subjects, lessons and source. Every id, number, label, tick, assessment, stretch and class's copy SHALL stay, and every page and every answer SHALL tell what it told before.

#### Scenario: After the deploy

- **WHEN** the instance is started with this change and `5CHIF` is opened on its board
- **THEN** the board, Coverage and the gradebook of `5CHIF` tell what they told before
