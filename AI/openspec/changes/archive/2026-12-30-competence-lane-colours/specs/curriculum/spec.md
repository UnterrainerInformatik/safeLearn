## ADDED Requirements

### Requirement: The competence columns stand on the colour of their legal competence

On a curriculum's page the columns of the competences of one legal competence SHALL stand on a light ground of one colour, from the head of the columns through the cells of every item of every block, the rows without tick boxes and the counts of a block's head, folded or not. Two neighbouring legal competences SHALL have different colours, and a legal competence SHALL keep its colour while its place among the legal competences stays. The competences without a legal competence, and every competence of a curriculum that holds no legal competence, SHALL stand on the plain page.

The colour SHALL NOT be the only sign of a group: the rule between two groups and the labels SHALL stay. On the ground, in the light and in the dark mode, the labels and counts SHALL have a contrast of at least 4.5:1 and the tick boxes, the derived ticks and the marks of the head at least 3:1. Where the page shows the control with the number of competences instead of the columns, the list it opens SHALL show each legal competence's colour beside its name.

#### Scenario: Three legal competences

- **WHEN** `WMC 4` holds the competences `1.1` to `1.4`, `2.1`, `3.1`, `3.2` and `–.1`
- **THEN** the columns `1.1` to `1.4` stand on one colour, `2.1` on a second, `3.1` and `3.2` on a third, and `–.1` on the plain page

#### Scenario: Down the page

- **WHEN** the page is scrolled to the last block of the second semester
- **THEN** the cells below `2.1` stand on the same colour as its head, also beside a text item and a divider

#### Scenario: No legal competence

- **WHEN** a curriculum holds four competences and no legal competence
- **THEN** no column has a coloured ground

#### Scenario: The dark mode

- **WHEN** the page is shown in the dark mode
- **THEN** each group has a dark ground of its colour, and labels, boxes and marks keep their contrast

#### Scenario: A narrow window

- **WHEN** the page is shown 400 pixels wide and a teacher opens the competences of a brick
- **THEN** each legal competence's name in the list carries its colour
