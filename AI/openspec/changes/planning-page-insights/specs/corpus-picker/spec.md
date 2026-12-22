## ADDED Requirements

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
