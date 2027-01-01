## MODIFIED Requirements

### Requirement: A curriculum is a named record outside the school year

The exam module SHALL hold curricula. A curriculum SHALL have a name of 1 to 80 characters, unique among the curricula whatever its capitalization, and SHALL belong to no school year and no class: closing a school year, deleting a class or deleting a course SHALL leave it as it is. A name that is empty, only whitespace, too long or taken SHALL be refused. A curriculum SHALL also have a full name of at most 120 characters, which MAY be empty (`Web- und Mobile Computing`), shown wherever there is room beside the name.

A curriculum SHALL hold blocks in an order. A block SHALL have a title of 1 to 80 characters and SHALL belong to the first or the second semester. A block SHALL either stand in the school's standard or be **offered** (`subject-blocks`): a block of the subject that the school does not teach and that a line or a class takes. A block SHALL hold items in an order. An item SHALL be one of:

- a page: a page of the corpus, stored by its path, with an optional note of up to 200 characters;
- a text: a line of 1 to 200 characters;
- an online test: a title of 1 to 200 characters, unique among the curriculum's online tests whatever its capitalization, and the units it asks about (`planned-assessments`);
- a divider, which separates two topic areas and holds nothing.

A page item's kind (`material-names`) SHALL be read from the page's name and SHALL NOT be stored. A page item whose path names no page of the corpus SHALL be kept and SHALL count as dead. The same page SHALL be allowed in several items.

Every teacher SHALL be able to read every curriculum. The **frame** of a curriculum SHALL be changed by a session acting as an admin alone: creating and deleting a curriculum, its name and full name, and adding, renaming, removing, moving and reordering the blocks of the school's standard, and whether a block stands in the school's standard or is offered. An offered block SHALL NOT belong to the frame: every teacher SHALL be able to add, rename, move and remove one, as `subject-blocks` says. Every teacher SHALL be able to change what a block holds, whichever of the two it is: to add, change, move within and between blocks, and remove its items and their notes. A write to the frame by a session that is not an admin SHALL be refused and SHALL change nothing, and a page SHALL show the frame to such a session without the controls that change it and SHALL say that the administration changes it, and SHALL offer such a session to add an offered block. A student SHALL be refused.

#### Scenario: A curriculum of two semesters

- **WHEN** an admin creates the curriculum `WMC 4` with the block `JPA` in the first semester holding the pages `(01) Basics (PRES)` and `(04) Queries (PRES)`, a divider and the page `(01) First JPA (EXE)`, and the block `Kubernetes` in the second semester
- **THEN** the curriculum holds both blocks with their items in that order, and the kinds read `PRES`, `PRES` and `EXE`

#### Scenario: A note on a page

- **WHEN** a teacher gives the item of `(01) Diagrams (TECH)` the note `Crowfoot ERD`
- **THEN** the item is shown as that page with `Crowfoot ERD` beside it

#### Scenario: A name that is taken

- **WHEN** an admin creates a curriculum named `wmc 4` while `WMC 4` exists
- **THEN** it is refused and no curriculum is created

#### Scenario: A page that was moved

- **WHEN** the folder of `(04) Queries (PRES)` is renamed in the corpus
- **THEN** the item is kept with its stored path and counts as dead until the path is corrected (`corpus-references`)

#### Scenario: The school year is closed

- **WHEN** an admin closes the school year `2026/27`, in which three courses use `WMC 4`
- **THEN** the curriculum is unchanged and can still be edited

#### Scenario: A student asks

- **WHEN** a student asks for the list of curricula or for one of them
- **THEN** the request is refused

#### Scenario: An online test in a block

- **WHEN** a teacher adds the online test `ACID and BASE` to the block `Architecture`
- **THEN** the block holds it after its other items, shown as an online test, and a second one named `acid and base` is refused

#### Scenario: A teacher fills a block

- **WHEN** a teacher who is not an admin adds the page `(05) Criteria API (PRES)` to the block `JPA`
- **THEN** the block holds it

#### Scenario: A teacher changes the frame

- **WHEN** a teacher who is not an admin renames the block `JPA` of the school's standard, moves it, makes it an offered block or deletes the curriculum
- **THEN** each is refused, and the curriculum is unchanged

#### Scenario: The page without admin

- **WHEN** a teacher who is not an admin opens a curriculum's page
- **THEN** the blocks of the school's standard show no control that renames, moves or removes them, the page says that the administration changes the frame, and it offers to add an offered block

#### Scenario: A teacher adds an offered block

- **WHEN** a teacher who is not an admin adds the block `Podman` to `WMC` as an offered block and puts two pages into it
- **THEN** `WMC` holds `Podman` with the two pages, and the school's standard is unchanged

