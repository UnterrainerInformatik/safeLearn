## ADDED Requirements

### Requirement: A curriculum has the colour family of the subject of its name

A curriculum (`curriculum`) SHALL have the colour family that a subject of its name has or would get, by the rule of "A subject has one colour family, given automatically": a course's subject and a curriculum of the same name SHALL share one family, and a curriculum whose name no course carries SHALL get and keep a family as a new subject does. The tile of a subject on the board (`class-curriculum`) and its bricks SHALL carry that family: the tile on the family's strong colour with text of a contrast of at least 4.5:1, the bricks on a tint of it with text of a contrast of at least 4.5:1, in the light and in the dark scheme. Because a programme holds more subjects than there are families, two rows of one family SHALL be told apart by the name on the tile, and nothing on the board SHALL be told by the family alone.

#### Scenario: WMC

- **WHEN** the courses of the subject `WMC` are orange
- **THEN** the tile and the bricks of the curriculum `WMC` are orange on the board

#### Scenario: A curriculum no course uses

- **WHEN** the curriculum `GGP` is created and no course of a subject `GGP` exists
- **THEN** `GGP` gets the family the fewest subjects have, and a course of the subject `GGP` created later has the same

#### Scenario: Thirteen subjects

- **WHEN** a programme holds thirteen subjects
- **THEN** some rows share a family, and each row's tile carries its curriculum's name
