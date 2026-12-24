## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: A theme gives the colour families of the subjects

A theme SHALL give each of the six colour families of the subjects (`reader-course-colours`) its strong colour and its eight tones, as variables with a value for the light and for the dark scheme like every other colour of the theme.

#### Scenario: A family without a tone

- **WHEN** a theme gives a family seven tones
- **THEN** the static check of the reader's stylesheets fails and names the family
