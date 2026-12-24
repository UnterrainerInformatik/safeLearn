## ADDED Requirements

### Requirement: A student is told the blocks their course's material reaches

A student of a course that uses a curriculum SHALL be told, through the reader's sidebar (`reader-topic-tabs`), the title of each block of that curriculum that holds a page of the course's students' lesson log, and which of these pages belong to it. A student SHALL be told nothing else of a curriculum: no block without such a page, no item the students' lesson log does not show, no note, no online test, no semester, not the curriculum's name and no curriculum of a course that is not theirs. The pages that list and show curricula SHALL stay refused to students.

#### Scenario: Two of seven blocks

- **WHEN** the lesson log and the lesson plan of `WMC` of `4AHIF` name pages of the blocks `Web` and `JPA` of `WMC 4`, which has seven blocks
- **THEN** a student of `4AHIF` is told the titles `Web` and `JPA` with these pages, and nothing of the other five blocks

#### Scenario: The rest of a block

- **WHEN** the block `JPA` holds 21 pages and the course's lesson log and lesson plan name four of them
- **THEN** the student is told these four, and not that there are seventeen more

#### Scenario: The curriculum's page

- **WHEN** that student asks for the page or the data of the curriculum `WMC 4`
- **THEN** the request is refused
