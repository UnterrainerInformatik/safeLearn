# material-names Specification

## Purpose

Defines how safeLearn reads the name of a page and of a folder into a position, a name and a kind, and which pages of a folder belong together as one unit, so that the navigation tree, the documentation and the skills mean the same thing by a name.

## Requirements

### Requirement: A page's name is read as position, name and kind

A page's file name without `.md` SHALL be read as an optional position, a name and an optional kind. The position SHALL be an opening parenthesis, one to three digits, a closing parenthesis and a space at the very start. The kind SHALL be a space and a parenthesis holding two to six capital letters A to Z at the very end. Everything between them SHALL be the name. A parenthesis that holds anything else SHALL stay part of the name. A file name whose name would be empty SHALL be read as a name only, as written.

#### Scenario: Position, name and kind

- **WHEN** a page is called `(04) State Hoisting (EXE).md`
- **THEN** its position is 4, its name `State Hoisting` and its kind `EXE`

#### Scenario: Neither position nor kind

- **WHEN** a page is called `Change Log.md`
- **THEN** its name is `Change Log`, and it has no position and no kind

#### Scenario: A parenthesis that is not a kind

- **WHEN** pages are called `REST (Gruppe A) (STST).md`, `ViewModel (old).md` and `Learning Route (Test).md`
- **THEN** the first has the name `REST (Gruppe A)` and the kind `STST`
- **AND** the other two have no kind and keep their parenthesis in the name

#### Scenario: Nothing but a position or a kind

- **WHEN** pages are called `(01).md` and `(PRES).md`
- **THEN** each has its whole file name as its name, and neither a position nor a kind

### Requirement: A folder's name is read as position and name

A folder's name SHALL be read as an optional position, written as for a page, and a name. A folder SHALL have no kind.

#### Scenario: A folder with a position

- **WHEN** a folder is called `(02) JPA`
- **THEN** its position is 2 and its name `JPA`

#### Scenario: A folder ending in capitals in parentheses

- **WHEN** a folder is called `diploma-examination (DE)`
- **THEN** its name is `diploma-examination (DE)` and it has no position

### Requirement: Entries with a position come first, in the order of their positions

Among the subfolders of a folder, and among its pages, the entries with a position SHALL stand before those without one. Entries with a position SHALL be ordered by the position as a number and, where positions are equal, by name. Entries without a position SHALL be ordered by name. Names SHALL be compared without regard to case and accents. A folder's subfolders SHALL stand before its pages.

#### Scenario: Positions are numbers

- **WHEN** a folder holds `(10) Regular Expressions.md`, `(2) Essentials.md` and `(1) Foundations.md`
- **THEN** they are ordered Foundations, Essentials, Regular Expressions

#### Scenario: With and without a position

- **WHEN** a folder holds the subfolders `Android`, `(02) JPA` and `(01) Quarkus`
- **THEN** they are ordered Quarkus, JPA, Android

#### Scenario: A corpus without positions

- **WHEN** no folder and no page of a corpus carries a position
- **THEN** every folder lists its entries in the order it listed them before this pattern existed

### Requirement: Pages with the same position and name are one unit

The pages of one folder whose positions are equal and whose names are equal, letter for letter, SHALL form one unit. The kinds of a unit SHALL be ordered PRES, TECH, EXE and then every other kind by alphabet. The first page in that order SHALL be the unit's main page. A page without a kind SHALL count as the unit's PRES page when the unit has pages with a kind and none of them is PRES. A page without a kind in a unit that has a PRES page SHALL be a unit of its own, placed directly after.

#### Scenario: A deck and its exercise

- **WHEN** a folder holds `(04) State Hoisting (PRES).md` and `(04) State Hoisting (EXE).md`
- **THEN** they are one unit with the kinds PRES and EXE, and the PRES page is its main page

#### Scenario: No presentation

- **WHEN** a folder holds `(05) Panache (HW).md`, `(05) Panache (EXE).md` and `(05) Panache (TECH).md`
- **THEN** they are one unit with the kinds TECH, EXE, HW in that order, and the TECH page is its main page

#### Scenario: A page without a kind beside one with a kind

- **WHEN** a folder holds `Basics.md` and `Basics (EXE).md`
- **THEN** they are one unit, `Basics.md` is its PRES page and its main page

#### Scenario: The same name under another position

- **WHEN** a folder holds `(01) Basics (PRES).md` and `(02) Basics (EXE).md`
- **THEN** they are two units

#### Scenario: The same name in another folder

- **WHEN** `JPA/(01) Basics (PRES).md` and `Docker/(01) Basics (EXE).md` exist
- **THEN** they are two units

### Requirement: The pattern is documented for the people who name files

The documentation SHALL state the pattern for pages and folders, the rule for what a kind is, the order of kinds, and what the navigation tree makes of them, with examples, in a document linked from the README.

#### Scenario: A teacher sets up a corpus

- **WHEN** a teacher reads the documentation to name the files of a new topic
- **THEN** it tells them how to write position and kind, and that both are optional
