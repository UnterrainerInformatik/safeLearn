## ADDED Requirements

### Requirement: A block tells what it holds and adds in one line

On a curriculum's page, the head of each block SHALL tell how many pages of each kind and how many texts the block holds, each count with the kind's letters or the word for texts, in the kind's colour (`planning-bricks`); a kind the block does not hold SHALL NOT be listed, and an empty block SHALL say that it is empty. The counts SHALL follow every change of the block without a reload.

The controls that add to a block (pages from the corpus picker, a text, a divider) SHALL stand in one line at the block's foot on a wide screen, and the field for a new block in one line at the semester's foot. On a phone's width they SHALL wrap without the page scrolling sideways.

#### Scenario: The block JPA

- **WHEN** the block `JPA` holds three PRES pages, two EXE pages, one TECH page and one text
- **THEN** its head reads the counts 3 PRES, 2 EXE, 1 TECH and 1 text, each in its colour with its letters or word

#### Scenario: An item dragged in

- **WHEN** a teacher drags the TECH page `Docker Compose` from the block `Docker` into `JPA`
- **THEN** the head of `JPA` counts 2 TECH and that of `Docker` one TECH less, without a reload

#### Scenario: An empty block

- **WHEN** a teacher adds the block `Security` and it holds nothing yet
- **THEN** its head says that it is empty, and its foot offers pages, a text and a divider in one line
