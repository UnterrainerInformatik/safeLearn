# corpus-picker Specification

## Purpose
Describes the dialog in which a teacher chooses pages of the corpus, as a lesson log, a curriculum, a lesson plan, a course's info page and the handouts of tests, projects and homework all open it: what each file in its tree shows, and which folders are open when it opens, so that a teacher finds the right page without opening folders by hand.

## Requirements

### Requirement: The picker shows each page's kind as a coloured tag

Every dialog of the module that chooses pages of the corpus from its tree SHALL show, in front of each file's name, the file's kind as `material-names` reads it from the file name, as a tag with the kind's letters. This covers choosing several pages at once and choosing one. A file without a kind SHALL carry no tag. The name beside the tag SHALL be the file name without `.md` and, when it has a kind, without the kind's suffix; its position SHALL stay. The search field SHALL go on matching the whole file name, the kind included, in any letter case.

A kind tag SHALL carry the same colour in the picker, in the curriculum, in the lesson plan and in the lesson log as the navigation tree's chip of that kind: TECH dark green, PRES light green, EXE and ROUT yellow, and any other kind red. Its text SHALL contrast with its colour at 4.5:1 or better on a light and on a dark page. The tag SHALL show the kind's letters and name the kind in its accessible name, so that colour is never the only signal.

#### Scenario: Several kinds in one folder

- **WHEN** a teacher opens the picker of a lesson log, and the folder `(04) JPA` holds `(04) Queries (PRES).md`, `(04) Queries (EXE).md` and `Notes.md`
- **THEN** the tree shows `PRES` before `(04) Queries`, `EXE` before the second `(04) Queries`, and `Notes` without a tag

#### Scenario: The handout of a test

- **WHEN** a teacher chooses the handout of an offline test, and the tree holds `(02) Test 1 (MTST).md`
- **THEN** that file shows the tag `MTST` in the colour of a kind not named above, before `(02) Test 1`

#### Scenario: Searching for a kind

- **WHEN** the teacher types `exe` into the search field
- **THEN** the tree shows the files whose name contains `exe` in any case, `(04) Queries (EXE).md` among them

#### Scenario: The same colour as in the curriculum

- **WHEN** a curriculum's item names `(04) Queries (PRES).md`, and the picker shows the same file
- **THEN** both tags carry the light green of a presentation, on a light and on a dark page

### Requirement: The picker opens at the folder last chosen from

A picker SHALL open with the folders open that lead down to the folder of the page last chosen in any picker of the module, in the same browser, and that folder itself open. In a picker that chooses several pages, the last page in the tree's order among those added SHALL count. When nothing is remembered, or when no folder of the corpus has that path any more, the picker SHALL open the folder `TOPICS` at the top of the corpus when the corpus has one, and SHALL otherwise open with every folder closed. Every other folder SHALL be closed. Typing into the search field SHALL open every folder that leads to a match, as it does today, and clearing it SHALL show the tree as it opened.

Closing a picker without choosing SHALL NOT change what is remembered.

#### Scenario: The next lesson's pages

- **WHEN** a teacher added `TOPICS/WMC 4/(04) JPA/(04) Queries (PRES).md` to a lesson and opens the picker again for the next lesson
- **THEN** `TOPICS`, `WMC 4` and `(04) JPA` are open, and every other folder is closed

#### Scenario: From the lesson log to a handout

- **WHEN** the teacher then opens the handout picker of a homework
- **THEN** it opens at `TOPICS/WMC 4/(04) JPA` too

#### Scenario: The first time

- **WHEN** a teacher who never chose a page in this browser opens a picker on a corpus with `TOPICS` at its top
- **THEN** `TOPICS` is open and its subfolders are closed

#### Scenario: A corpus without TOPICS

- **WHEN** the same happens on a corpus without a folder `TOPICS` at its top
- **THEN** every folder is closed, as before this change

#### Scenario: A folder that was moved

- **WHEN** the remembered folder `TOPICS/WMC 4/(04) JPA` was renamed to `TOPICS/WMC 4/(05) JPA`
- **THEN** the picker opens `TOPICS` alone

#### Scenario: Cancelled

- **WHEN** a teacher opens a picker, opens another folder by hand and closes the dialog without choosing
- **THEN** the next picker opens at the folder remembered before

### Requirement: The curriculum's picker marks pages that are already in it

The picker that adds pages to a curriculum's block SHALL say on each page the curriculum already holds in which block it stands, or in which blocks, by their titles and in words. Such a page SHALL stay choosable, since a curriculum may hold a page twice (`curriculum`). The mark SHALL be part of the row's name for assistive technology.

#### Scenario: Already in JPA

- **WHEN** `JPA` holds `(04) Queries (PRES)` and a teacher opens the picker in the block `Repetition`
- **THEN** that page's row says that it is in `JPA`, and ticking it adds it to `Repetition` as well

### Requirement: A folder is ticked as a whole

In every picker that chooses several pages, a folder's row SHALL carry a check box that ticks every page below it, its subfolders included, and unticks them when all are ticked. It SHALL show whether all, some or none of these pages are ticked, also to assistive technology. In the curriculum's picker it SHALL leave out the pages the curriculum already holds, and SHALL say how many it left out. While a search is typed it SHALL cover only the pages the tree shows. Ticking a folder SHALL NOT open or close it. A folder with no page it could tick SHALL have its check box disabled.

The dialog SHALL say how many pages are ticked, those in closed folders and those a search hides included. The pages SHALL be added in the tree's order, as before.

#### Scenario: Eight pages at once

- **WHEN** the folder `(04) JPA` holds eight pages, none of them in the curriculum, and a teacher ticks the folder and confirms
- **THEN** the block ends with the eight pages in the tree's order

#### Scenario: Some are there already

- **WHEN** the curriculum holds three of the eight
- **THEN** ticking the folder ticks the other five and says that three are left out

#### Scenario: Some ticked

- **WHEN** a teacher ticks the folder and then unticks one page
- **THEN** the folder's check box shows that some are ticked, and the dialog says 7

### Requirement: All pages of a search are ticked at once

While a search is typed in a picker that chooses several pages, the dialog SHALL offer to tick all pages shown, with their number, under the rules of a folder's check box. Pages ticked before SHALL stay ticked, and clearing the search SHALL keep every tick. Without a search, or without a page left to tick, it SHALL NOT be offered.

#### Scenario: Every presentation about Docker

- **WHEN** a teacher types `docker` and the tree shows six pages in three folders
- **THEN** the dialog offers to tick all 6, and doing so and clearing the search leaves the six ticked
