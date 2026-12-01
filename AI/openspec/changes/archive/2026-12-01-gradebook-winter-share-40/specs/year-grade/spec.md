## MODIFIED Requirements

### Requirement: The winter semester counts towards the year grade with a weight of its own

A course's config sheet SHALL hold, beside the seven category weights, the share in whole percent from 0 to 100 that the winter semester has in the year grade. A new course SHALL start at 40 %, so that the summer semester counts 60 %. A course that already exists SHALL keep the share it has. A course copied into the next school year SHALL take the share of the course it is copied from. The category weights SHALL keep applying within each semester as before.

#### Scenario: Setting the share

- **WHEN** a teacher sets the winter semester's share of `WMC 4BHIF` to 40 %
- **THEN** the year grade of every student of that course weighs the winter semester at 40 % and the summer semester at 60 %, and changing it later recalculates every year proposal while overrides stay untouched

#### Scenario: A new course

- **WHEN** a teacher creates the course `WMC` for `4BHIF` without stating a share
- **THEN** its config sheet shows a winter share of 40 %, and its year proposals weigh the winter semester at 40 % and the summer semester at 60 %

#### Scenario: An existing course keeps its share

- **WHEN** `POS 3AHIF` was created at 50 % before the default changed, and nobody has edited its share since
- **THEN** it still counts the winter semester at 50 %, and none of its year proposals change

#### Scenario: A copied course keeps the source's share

- **WHEN** the admin starts the next school year and copies `POS 3AHIF`, which stands at 50 %, into `4AHIF`
- **THEN** `POS 4AHIF` starts at 50 %, not at the new default
