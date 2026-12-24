## MODIFIED Requirements

### Requirement: The tabs are the blocks of the chosen course's curriculum

For a reader whose chosen course (`reader-lesson-guide`) uses a curriculum, the sidebar SHALL show at its outer edge one tab for each block of that curriculum that holds a page of the course's material, in the curriculum's order: first semester before second, then the order of the blocks. The material of a course SHALL be the pages its students' lesson log shows: the pages its entries name and the pages of its lesson plan that show through (`lesson-forecast`). The tabs SHALL be numbered from 1 without gaps, whatever the place of their blocks in the curriculum. A tab SHALL show its number and a short form of its block's title on the tone its number has in the family of the course's subject (`reader-course-colours`), and the full title SHALL be its name for assistive technology and its tooltip. These tabs SHALL stand in place of the numbered folders (`page-navigation`).

A page SHALL belong to the block of the curriculum item its entry was taken from. An entry that was written by hand, or taken from an item that is not of the course's curriculum, SHALL belong to the first block of the course's curriculum that holds its page, and to no block when none does.

#### Scenario: Pages from the first and the third block

- **WHEN** the lesson log of `WMC` of `4AHIF` names pages of the blocks `Web` and `JPA` of `WMC 4`, the first and the third of its first semester, and none of the second
- **THEN** the sidebar shows the tabs `1` for `Web` and `2` for `JPA`, and no tab for the second block

#### Scenario: A block is no folder

- **WHEN** the block `Web` holds pages of `TOPICS/WMC 4/(01) Web` and of `TOPICS/POSE 3/(07) HTTP`, and the lesson log names one of each
- **THEN** both pages stand under the tab of `Web`

#### Scenario: The same page in two blocks

- **WHEN** `(01) Basics (PRES)` is an item of the blocks `Web` and `Repetition`, and the lesson log's entry was taken from the item of `Repetition`
- **THEN** the page stands under the tab of `Repetition`

#### Scenario: A page that only the lesson plan names

- **WHEN** no entry of the lesson log names a page of the block `Kubernetes`, and the lesson plan shows `(01) Kubernetes (PRES)` through in a lesson of January
- **THEN** `Kubernetes` has a tab

#### Scenario: The same tab number in two courses

- **WHEN** a student changes from `WMC` (orange) to `POS` (blue), both with a tab `1`
- **THEN** tab `1` is the first tone of orange under `WMC` and the first tone of blue under `POS`
