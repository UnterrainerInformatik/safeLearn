## ADDED Requirements

### Requirement: The sidebar has a lesson log view and a tree view

For a reader with a course that has a plan (`reader-lesson-guide`) the sidebar SHALL offer two views below the search field, "Lesson log" and "All pages", and a switch that says which one is shown. "All pages" SHALL be the navigation tree with the thumb index, unchanged. The search field SHALL stand above both and SHALL search the whole corpus in either view. The view last chosen SHALL be remembered with the reader's other preferences; a reader who has chosen none SHALL start in the lesson log view. The view SHALL be the right one when the page is first shown, without the other view showing first. At 1024 px and below both views SHALL stand in the drawer.

#### Scenario: A student's first page

- **WHEN** a student with a course that has a plan opens a corpus page for the first time
- **THEN** the sidebar shows the lesson log view and the switch marks "Lesson log"

#### Scenario: Switching and coming back

- **WHEN** that student chooses "All pages" and opens another page
- **THEN** the sidebar shows the tree, opened at that page

#### Scenario: Searching from the lesson log view

- **WHEN** the student searches for `Panache` in the lesson log view
- **THEN** the results name pages of the whole corpus, and emptying the field shows the lesson log view again

### Requirement: A page offers the page before and the page after

Every corpus page SHALL offer, at its end, the page before and the page after it, each with its number where it has one, its name and its kind. For a page that the chosen course's plan names, these SHALL follow the plan (`reader-lesson-guide`). For every other page they SHALL be its neighbours among the pages of its folder that the reader may see, in the order the navigation tree shows them, and the offer SHALL name the folder; the first page of a folder SHALL offer no page before and the last no page after. At 640 px and below the two SHALL stand one below the other.

#### Scenario: A page in the middle of a folder

- **WHEN** an anonymous reader opens `(04) Queries (PRES)` in `(04) JPA`, whose tree row before it is `(03) Transactions (PRES)` and after it `(05) Active Record vs Repository Pattern (TECH)`
- **THEN** the end of the page offers these two, and says they follow the folder `JPA`

#### Scenario: A neighbour the reader may not see

- **WHEN** the page after it in the folder is hidden from the reader
- **THEN** the offer names the next page the reader may see

#### Scenario: The last page of a folder

- **WHEN** a reader opens the last page of a folder
- **THEN** the end of the page offers a page before and none after

## MODIFIED Requirements

### Requirement: The sidebar shows the numbered folders beside the open one as a thumb index

When the open page lies in a folder that carries a position, the sidebar SHALL show, at its outer edge, one entry for each folder with a position in that folder's parent, in the order of the positions: its position and a short form of its name, on the folder's colour (`reader-themes`). The entry of the open page's folder SHALL be set apart by more than its colour. An entry SHALL open its folder in the tree and bring its head into view. That head SHALL then look like the open page's folder's, with its position on its colour, until another entry is chosen; the open page's folder SHALL keep its own. Only folders that hold a page the reader may see SHALL have an entry, and the full name SHALL be the entry's name for assistive technology. When the open page lies in no folder with a position, the sidebar SHALL show no thumb index.

#### Scenario: A page of a topic

- **WHEN** a reader opens a page in `TOPICS/WMC 4/(04) JPA` and `WMC 4` holds the folders `(01) Web` to `(08) Compose` and `LLMs`
- **THEN** the thumb index shows `01` to `08`, the entry `04` is the larger one, and `LLMs` has no entry

#### Scenario: Going to another topic

- **WHEN** the reader clicks the entry `06`
- **THEN** the tree shows the folder `k8s` opened with its head in view, and the open page has not changed

#### Scenario: A folder the reader may not see into

- **WHEN** every page of `(03) Diagrams` is hidden from the reader
- **THEN** the thumb index has no entry `03`

#### Scenario: A page at the root

- **WHEN** a reader opens `index.md`
- **THEN** the sidebar shows no thumb index

#### Scenario: A chosen folder looks like the open one

- **WHEN** a page in `(01) Web` is open and the reader chooses the entry `02` of `(02) Quarkus`
- **THEN** the tree shows `Quarkus` open, its head a block in its colour with `02`, and `Web` keeps its block
