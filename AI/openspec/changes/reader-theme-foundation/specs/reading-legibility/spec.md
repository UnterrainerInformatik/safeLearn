## ADDED Requirements

### Requirement: The text keeps a margin at every width

The rendered material SHALL keep a margin between its text and both edges of the viewport, and between its text and the sidebar: at least 16 px at 640 px and below, at least 24 px above. The same SHALL hold for the students' page of tests and results.

#### Scenario: A phone

- **WHEN** a reader opens a corpus page at 390 px
- **THEN** no heading, paragraph or list item starts nearer than 16 px to the left edge or ends nearer than 16 px to the right edge

#### Scenario: Beside the sidebar

- **WHEN** a reader opens a corpus page at 1440 px with the sidebar shown
- **THEN** the text starts at least 24 px to the right of the sidebar's edge

### Requirement: The reading column has a limited width

The prose of a corpus page SHALL stand in a column of limited width, so that a line of text at the standard text size holds no more than 90 characters at any viewport width. A page laid out wide on purpose, a page of the exam module among them, is not bound by this.

#### Scenario: A wide screen with the sidebar folded

- **WHEN** a reader folds the sidebar away at 1920 px
- **THEN** the longest line of a paragraph holds no more than 90 characters and the column stands centred

### Requirement: Nothing in the material widens the page

At every viewport width the document SHALL be as wide as the viewport. A table, a code block, a formula, an image, an embedded page and a side-by-side block that do not fit SHALL scroll within themselves or stack; they SHALL NOT make the page scroll sideways and SHALL NOT be cut off without a way to reach their end.

#### Scenario: A table of four columns on a phone

- **WHEN** a reader opens a page with a four-column table at 390 px
- **THEN** the page does not scroll sideways, and the table scrolls sideways within itself to its last column

#### Scenario: Two code blocks side by side on a phone

- **WHEN** a reader opens a page with two code blocks set side by side at 390 px
- **THEN** the two blocks stand one below the other, each at the width of the column

#### Scenario: The same in Firefox

- **WHEN** the page with the four-column table is measured in Firefox at 390 px and at 1440 px
- **THEN** the document is as wide as the viewport, and at 1440 px the table shows all its columns

### Requirement: A single line break in the source breaks the line

A line break inside a paragraph of the source SHALL break the line in the rendered page, in every theme. Paragraphs SHALL NOT be made to flow across the source's line breaks.

#### Scenario: Lines without list marks

- **WHEN** a paragraph of the source holds four lines that each start with `✅`
- **THEN** the page shows four lines, each starting with `✅`
