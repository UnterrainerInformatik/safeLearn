## MODIFIED Requirements

### Requirement: The ☰ button shows and hides the sidebar at every width

The ☰ button SHALL toggle the sidebar at every viewport width, and a single click SHALL always change what is visible. Above 1024 px the sidebar SHALL be shown when a page opens, except on a teacher page of the exam module (`exam-navigation`), where it SHALL be folded when the page opens. A click SHALL fold a shown sidebar away and the content SHALL take the freed width, and a further click SHALL bring it back. At 1024 px and below the sidebar SHALL be hidden when a page opens, and the button SHALL open it as a drawer from the left edge over the whole height of the viewport, with the rest of the page dimmed behind it. The drawer SHALL close by the button, by a tap or click on the dimmed page, by the Escape key and by following one of its links; while it is open the page behind it SHALL NOT scroll and SHALL NOT take the focus. The folded or shown state SHALL NOT be carried to the next page load.

#### Scenario: Folding on a wide module page

- **WHEN** a teacher opens the gradebook at 1600 px
- **THEN** the sidebar is not visible and the gradebook's table starts at the page's left margin

#### Scenario: Bringing it back on a module page

- **WHEN** the teacher on the gradebook at 1600 px clicks ☰ once
- **THEN** the sidebar is shown and the content moves beside it

#### Scenario: Folding on a reading page

- **WHEN** a reader on a corpus page at 1600 px clicks ☰ once
- **THEN** the sidebar is no longer visible and the reading column keeps its width, centred on the page

#### Scenario: Bringing it back

- **WHEN** the reader clicks ☰ a second time
- **THEN** the sidebar is shown again and the content returns to its place beside it

#### Scenario: A narrow viewport is unchanged

- **WHEN** a reader opens a page at 390 px and taps ☰
- **THEN** the sidebar lies over the page from the left edge, the page beside it is dimmed, and a second tap on ☰ closes it

#### Scenario: A tap beside the drawer

- **WHEN** a reader with the drawer open at 820 px taps the dimmed page
- **THEN** the drawer is closed, the page is no longer dimmed, and the tap followed no link

#### Scenario: The next page

- **WHEN** a reader who folded the sidebar at 1600 px follows a link to a corpus page
- **THEN** that page opens with the sidebar shown

## ADDED Requirements

### Requirement: The sidebar shows the numbered folders beside the open one as a thumb index

When the open page lies in a folder that carries a position, the sidebar SHALL show, at its outer edge, one entry for each folder with a position in that folder's parent, in the order of the positions: its position and a short form of its name, on the folder's colour (`reader-themes`). The entry of the open page's folder SHALL be set apart by more than its colour. An entry SHALL open its folder in the tree and bring its head into view. Only folders that hold a page the reader may see SHALL have an entry, and the full name SHALL be the entry's name for assistive technology. When the open page lies in no folder with a position, the sidebar SHALL show no thumb index.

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

### Requirement: A page of a numbered unit carries its number

A page whose unit has a position and whose folder has a position SHALL show the two as one number, the folder's position without leading zeros, a point and the unit's position with two digits, in the top bar and at the head of the page beside the page's kind. A page that lacks either position SHALL show no number.

#### Scenario: Unit 05 of topic 04

- **WHEN** a reader opens `TOPICS/WMC 4/(04) JPA/(05) Panache (PRES).md`
- **THEN** the top bar and the head of the page show `4.05`, and the head names the kind `PRES`

#### Scenario: A page without positions

- **WHEN** a reader opens `contacts/Tools.md`
- **THEN** no number is shown

### Requirement: Every button of the top bar has a name and the look of the others

Every button and link of the top bar SHALL have a name for assistive technology and a tooltip in the reader's language, and all of them SHALL share one look in each colour scheme. The button to the students' tests SHALL keep its own colour while a test is open for the session, and only then.

#### Scenario: The presentation button

- **WHEN** a reader moves to the presentation button with the keyboard
- **THEN** it is announced by a name that says it opens the page as a presentation

#### Scenario: No test open

- **WHEN** a student for whom no test is open opens a corpus page
- **THEN** the tests button looks like the other buttons of the top bar
