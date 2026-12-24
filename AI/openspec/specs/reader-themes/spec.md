# reader-themes Specification

## Purpose
Lets the reader's pages be dressed by a theme: one set of named values for colour, space and shape, in a light and a dark scheme, which the reader chooses and which the frame and the rendered material follow.

## Requirements

### Requirement: A reader stylesheet names a variable, never a colour of its own

Every colour a stylesheet of the reader declares SHALL be a variable of the theme. Only the files that give the variables their values SHALL hold a colour value. The stylesheet of the exam module and the presentation view's stylesheets are not the reader's and are not bound by this.

#### Scenario: A rule with a colour of its own

- **WHEN** a rule in a reader stylesheet declares `color: #0000ee`
- **THEN** the static check of the reader's stylesheets fails and names the file and the line

#### Scenario: The files that hold values

- **WHEN** the static check reads the file that gives the variables of the theme "Tabellenbuch" their values
- **THEN** the colour values in it are accepted

### Requirement: Light and dark are two sets of values

A theme SHALL give every colour variable a value for the light scheme and a value for the dark scheme. A rule SHALL NOT be written a second time for the dark scheme. In both schemes every control of the frame, buttons included, SHALL take its colours from the scheme.

#### Scenario: A variable without a dark value

- **WHEN** a theme gives a colour variable a light value and no dark one
- **THEN** the static check fails and names the variable

#### Scenario: The top bar in the dark scheme

- **WHEN** a reader opens a corpus page in the dark scheme
- **THEN** the top bar's buttons have a dark ground and light signs, and no button has a white ground

### Requirement: The reader chooses light, dark or the device's scheme

The settings menu SHALL offer three colour schemes: light, dark, and the one the device asks for. The choice SHALL be stored with the reader's other preferences and SHALL show at once, without loading the page again and without moving the reading place. A reader who has made no choice SHALL see the scheme they saw before this capability existed.

#### Scenario: Switching to dark in the middle of a page

- **WHEN** a reader who has scrolled to the heading `Setup` chooses "Dark"
- **THEN** the page is dark, the heading `Setup` is still where it was, and no page load took place

#### Scenario: The device's scheme

- **WHEN** a reader who chose the device's scheme opens a page on a device that asks for a dark scheme
- **THEN** the page is dark, and it turns light when the device's setting changes

#### Scenario: A stored choice

- **WHEN** a reader who chose "Dark" signs in on another device
- **THEN** the pages are dark there

### Requirement: The reader chooses the theme

The settings menu SHALL offer the themes the instance ships, by name, and the reader's choice SHALL be stored with their other preferences: in the account where there is one, in the reader's browser on an instance without an identity provider. The chosen theme SHALL dress every page the reader opens, and a page SHALL NOT be shown in another theme first. A stored name that is no theme of the instance SHALL count as no choice. A reader who has made no choice SHALL see the theme "Tabellenbuch".

#### Scenario: No choice

- **WHEN** a reader who never chose a theme opens a corpus page
- **THEN** the page is shown in "Tabellenbuch"

#### Scenario: A theme the instance no longer ships

- **WHEN** a reader's stored theme names one the instance does not ship
- **THEN** the page is shown in "Tabellenbuch" and the settings menu shows "Tabellenbuch" as chosen

#### Scenario: An anonymous reader

- **WHEN** a reader on an instance without an identity provider chooses a theme and opens another page
- **THEN** that page is shown in the chosen theme

### Requirement: A theme dresses the frame and the material, not the exam module's content

A theme SHALL give their look to the top bar, the sidebar, the Content list, the search, the settings menu and the rendered material: headings, text, links, lists, tables, code, quotes, callouts, highlights, side-by-side blocks, footnotes and the properties dialog. On a page of the exam module the frame SHALL follow the theme and the scheme, and the content of the page SHALL keep the module's own values in that scheme.

#### Scenario: The gradebook in the reader's theme

- **WHEN** a teacher opens the gradebook with the theme "Tabellenbuch" in the dark scheme
- **THEN** the top bar and the sidebar look as they do on a corpus page, and the gradebook's sheet has the colours it has today in the dark scheme

#### Scenario: A table in the material

- **WHEN** a corpus page with a table is opened in "Tabellenbuch"
- **THEN** the table's head, its lines and its text take their colours from the theme in both schemes

### Requirement: A numbered folder has a colour and its number

A theme SHALL give a folder that carries a position a colour chosen by that position, the same on every page and in both schemes, and SHALL show the position wherever it shows the colour. White text on a folder's colour SHALL have a contrast of at least 4.5:1. A page inside a numbered folder SHALL use that folder's colour for its accents; a page inside none SHALL use the theme's neutral accent.

While a course with material is chosen, the colours of the course take the folders' place (`reader-course-colours`): a folder SHALL show its position on the neutral accent, and a page SHALL use a colour of the course's family for its accents.

#### Scenario: The fourth topic

- **WHEN** the folder `(04) JPA` is shown in the thumb index and a page inside it is open, for a reader without a course
- **THEN** the index's entry shows `04` on the folder's colour, and the page's accents have that colour

#### Scenario: A page outside every numbered folder

- **WHEN** the page `index.md` at the root of the corpus is open, for a reader without a course
- **THEN** its accents have the theme's neutral accent

#### Scenario: A course with material is chosen

- **WHEN** a student led by `WMC`, a course with material, opens a page inside `(04) JPA`
- **THEN** the head of `(04) JPA` in the tree shows `04` on the neutral accent, and the page's accents have a colour of the family of `WMC`

### Requirement: A theme gives the colour families of the subjects

A theme SHALL give each of the six colour families of the subjects (`reader-course-colours`) its strong colour and its eight tones, as variables with a value for the light and for the dark scheme like every other colour of the theme.

#### Scenario: A family without a tone

- **WHEN** a theme gives a family seven tones
- **THEN** the static check of the reader's stylesheets fails and names the family
