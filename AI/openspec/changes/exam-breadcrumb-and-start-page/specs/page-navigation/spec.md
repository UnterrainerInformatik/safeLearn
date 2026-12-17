## MODIFIED Requirements

### Requirement: The ☰ button shows and hides the sidebar at every width

The ☰ button SHALL toggle the sidebar at every viewport width, and a single click SHALL always change what is visible. Above 1024 px the sidebar SHALL be shown when a page opens, except on a teacher page of the exam module (`exam-navigation`), where it SHALL be folded when the page opens. A click SHALL fold a shown sidebar away and the content SHALL take the freed width, and a further click SHALL bring it back. At 1024 px and below the sidebar SHALL remain an overlay that is hidden when a page opens and that the button opens and closes, as before. The folded or shown state SHALL NOT be carried to the next page load.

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

- **WHEN** a reader opens a page at 390 px
- **THEN** the sidebar is hidden, a click on ☰ opens it as an overlay below the top bar, and a second click on ☰ closes it

#### Scenario: The next page

- **WHEN** a reader who folded the sidebar at 1600 px follows a link to a corpus page
- **THEN** that page opens with the sidebar shown
