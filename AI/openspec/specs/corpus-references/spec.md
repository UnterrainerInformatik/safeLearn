# corpus-references Specification

## Purpose

Shows a teacher, in one place, every reference that points at nothing after files were added, renamed or moved: wiki links and embeds in the corpus, and the handout paths the exam module stores. Lets the teacher repair a stored path there.

## Requirements

### Requirement: The page lists the wiki links that resolve to nothing

The page **References** SHALL list every wiki link and embed in the corpus that names a note and that a rendered page leaves unresolved, as of the last scan, in two groups:

- **ambiguous**: a page of that file name exists in more than one folder and the link does not carry the path of one of them;
- **dead**: neither a page nor an attachment of that name exists.

Each entry SHALL name the page the link stands on, as a link to that page, and the link as written. An ambiguous entry SHALL also name the paths of the pages the link could mean. A dead entry that does not name an attachment SHALL name up to five pages whose file name or title resembles it, the likeliest first, or none. They are a guess, and nothing SHALL apply them. Each group SHALL show its count, and the page SHALL show the time of the scan. A link written as code SHALL NOT be listed. The page SHALL NOT change any file.

#### Scenario: A second page of the same name is added outside Obsidian

- **WHEN** `JPA/(01) Basics (PRES).md` is linked as `[[(01) Basics (PRES)]]` from `lesson-plans/4.md`, and `Docker/(01) Basics (PRES).md` is then added by a script
- **THEN** the page lists the link under ambiguous, with `lesson-plans/4.md` and both paths

#### Scenario: The link carries the path

- **WHEN** the link is written `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)]]` and that page exists
- **THEN** it is not listed

#### Scenario: A link to a deleted page

- **WHEN** a page links `[[Old Deck]]` and no page or attachment of that name exists
- **THEN** the page lists the link under dead

#### Scenario: A link to a renamed page

- **WHEN** a page links `[[Project-AlpinNetz]]` and the file is now called `JPA (04) AlpinNetz (PROJ).md`
- **THEN** the page lists the link under dead and names that page as one it could mean

#### Scenario: An embed

- **WHEN** a page embeds `![[(01) Basics (PRES)]]` and that name exists in two folders
- **THEN** the embed is listed under ambiguous

#### Scenario: Nothing is unresolved

- **WHEN** every link of the corpus resolves
- **THEN** the page says so and shows both counts as 0

### Requirement: The page lists the stored handout paths that no longer resolve

Where the exam module is on, the page SHALL list every handout path stored for an offline test (group A and group B), a project and a homework that names no page of the corpus, with what it belongs to, its class, the stored path and a link to the place where that handout is chosen. It SHALL list only records the session may open in the exam module.

It SHALL list likewise the other paths the exam module stores that name no page of the corpus:

- a curriculum's page items (`curriculum`), once per curriculum and stored path with the number of items that hold it, and a link to the curriculum's page — for every teacher;
- the entries of a course's lesson plan (`lesson-plan`) in a school year that is not closed, once per course and stored path with the number of entries that hold it, its class, and a link to the plan;
- a course's info page (`lesson-plan`) in a school year that is not closed, with its class and a link to the course's page.

Where the exam module is off, the page SHALL NOT show this part.

#### Scenario: A topic folder is renamed

- **WHEN** a test's handout is stored as `TOPICS/WMC 4/JPA/(04) Quarkus REST Basics (MTST).md` and the folder is renamed to `(02) JPA`
- **THEN** the page lists the test with its class and the stored path

#### Scenario: A page used in a curriculum and in three plans

- **WHEN** `(04) Queries (PRES).md` is moved, and the curriculum `WMC 4` holds it in one item and the plans of `WMC` of `4AHIF`, `4BHIF` and `4IHIF` in two entries each
- **THEN** the page lists the stored path once for the curriculum with one item and once for each of the three courses with two entries

#### Scenario: Another teacher's class

- **WHEN** the unresolved path belongs to a test of a class the teacher may not open in the exam module
- **THEN** the page does not list it for that teacher, and lists it for an admin

#### Scenario: Without the exam module

- **WHEN** a teacher opens the page on an instance whose exam module is off
- **THEN** the page shows the wiki links only

### Requirement: The page proposes where a stored path went, and the teacher applies it

For a stored path that does not resolve, the page SHALL offer every page whose file name equals the stored path's file name as a correction, by its full path. Applying a correction SHALL require an action of the teacher for that entry and SHALL store the chosen path in place of the old one, changing nothing else of the record. For a curriculum and for a lesson plan it SHALL store the chosen path in every item of that curriculum, or every entry of that course's plan, that holds the old one, and SHALL change no note, no order and no other curriculum or course. It SHALL be refused when the session may not edit the record, when the stored path resolves again, or when the chosen page no longer exists. It SHALL be possible in every state of a test. A stored path SHALL never be changed without that action.

#### Scenario: One page of that name

- **WHEN** the stored path is `TOPICS/WMC 4/JPA/(04) AlpinNetz (PROJ).md` and the only page called `(04) AlpinNetz (PROJ).md` lies in `TOPICS/WMC 4/(02) JPA/`
- **THEN** the entry offers that path, and after the teacher applies it the project's handout resolves and the entry is gone

#### Scenario: Correcting a plan's entries

- **WHEN** the plan of `WMC` of `4BHIF` holds the moved page in two entries, and a teacher of the class applies the only proposed path to that row
- **THEN** both entries link to the page again with their notes, the row is gone, and the rows of the curriculum and of the other two courses are still listed

#### Scenario: Several pages of that name

- **WHEN** two pages carry the stored path's file name
- **THEN** the entry offers both paths as a choice and applies none by itself

#### Scenario: No page of that name

- **WHEN** the file was renamed as well as moved
- **THEN** the entry offers no correction and links to the place where the handout is chosen

#### Scenario: A test that has ended

- **WHEN** the unresolved path belongs to a test whose sitting has ended
- **THEN** the correction can still be applied, and the test's solution page opens again

#### Scenario: The page that was offered is gone

- **WHEN** the teacher applies a correction whose page was deleted in the meantime
- **THEN** it is refused, and the stored path is unchanged
