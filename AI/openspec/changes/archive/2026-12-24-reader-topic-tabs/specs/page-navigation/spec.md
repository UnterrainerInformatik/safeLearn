## REMOVED Requirements

### Requirement: The sidebar has a lesson log view and a tree view

**Reason**: The sidebar's week-by-week lesson log view and its switch are replaced by the tabs of the course's material, which open over the tree (`reader-topic-tabs`).

**Migration**: The tree is what the sidebar shows while no tab is open. The stored choice of "All pages" reads as "material view closed"; the lesson log is read on its page (`reader-lesson-log-entry`). The search still stands above everything and searches the whole corpus.

## MODIFIED Requirements

### Requirement: The sidebar shows the numbered folders beside the open one as a thumb index

When the open page lies in a folder that carries a position, the sidebar SHALL show, at its outer edge, one entry for each folder with a position in that folder's parent, in the order of the positions: its position and a short form of its name, on the folder's colour (`reader-themes`). The entry of the open page's folder SHALL be set apart by more than its colour. An entry SHALL open its folder in the tree and bring its head into view. That head SHALL then look like the open page's folder's, with its position on its colour, until another entry is chosen; the open page's folder SHALL keep its own. Only folders that hold a page the reader may see SHALL have an entry, and the full name SHALL be the entry's name for assistive technology. When the open page lies in no folder with a position, the sidebar SHALL show no thumb index.

For a reader whose chosen course has material by blocks, the tabs of that material SHALL stand at the sidebar's edge in place of these entries (`reader-topic-tabs`), on every page; the tree SHALL keep the heads of its numbered folders with their positions and colours.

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

#### Scenario: A student with material

- **WHEN** a student whose course `WMC` has the tabs `1` and `2` opens a page in `TOPICS/WMC 4/(04) JPA`, and then `index.md`
- **THEN** on both pages the edge shows the tabs `1` and `2` and no entry of a folder, and in the tree the head of `JPA` keeps `04` on its colour

### Requirement: The Content list stands at the right of the text

The Content list SHALL NOT be part of the sidebar. From 1400 px on it SHALL stand in a column of its own at the right of the text, directly below the top bar, without covering the text or widening the page, and SHALL stay in view while the page scrolls. Below that width, and on a page that uses the whole width, a Content button in the top bar SHALL open and close it as a panel below the bar; choosing an entry, a click elsewhere and Escape SHALL close the panel. A list longer than the window SHALL scroll by itself. The entry of the heading being read SHALL be marked, not by colour alone, and kept in view in the list. A page without a Content list SHALL have neither the column nor the button.

Choosing an entry SHALL scroll the page to its heading, below the top bar, starting and ending slowly, in under a second whatever the way. The address SHALL name the heading, and the keyboard SHALL go on from there. The wheel, a touch, a press or a key SHALL end the scrolling where it is. For a reader whose system asks for reduced motion the page SHALL be at the heading at once.

#### Scenario: A page with headings on a wide screen

- **WHEN** a reader opens a page with headings at 1440 px
- **THEN** the Content list stands at the right of the text, and the top bar has no Content button

#### Scenario: The same page on a phone

- **WHEN** the reader opens it at 390 px and chooses the Content button and then an entry
- **THEN** the page is at that heading and the panel is closed

#### Scenario: An entry far down a long page

- **WHEN** a reader at the top of a long page chooses the last entry
- **THEN** the page scrolls there, slowly at first and at the end, stands at the heading, and the address names it

#### Scenario: The reader takes over

- **WHEN** the reader turns the wheel while the page is on its way
- **THEN** the page stops following the entry and moves as the reader scrolls

#### Scenario: Reduced motion

- **WHEN** a reader whose system asks for reduced motion chooses an entry
- **THEN** the page stands at the heading without scrolling through what lies between
