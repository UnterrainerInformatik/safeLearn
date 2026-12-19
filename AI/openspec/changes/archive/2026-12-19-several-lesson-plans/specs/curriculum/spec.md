## MODIFIED Requirements

### Requirement: A course uses one curriculum

A course SHALL be able to use one curriculum, or none. Every teacher who may see the course's class (`class-teachers`) SHALL choose it on the course's page among all curricula, and the choice SHALL be saved as it is made. Several courses SHALL be able to use the same curriculum. A course SHALL start without one, and copying a course into the class of the next school year SHALL NOT copy the choice. In a closed school year the choice SHALL be shown and SHALL NOT be changeable (`school-year-change`). Changing a course's curriculum SHALL change nothing in its lesson plan. It SHALL clear the forecast the course chose (`lesson-forecast`), since that forecast belongs to the curriculum it had before.

#### Scenario: Three parallel classes

- **WHEN** the teachers of `4AHIF`, `4BHIF` and `4IHIF` each choose `WMC 4` for their course `WMC`
- **THEN** all three courses use the same curriculum, and an item added to it is offered in all three plans

#### Scenario: Another curriculum

- **WHEN** the course `WMC` of `4BHIF` uses `WMC 4` with its forecast `WMC 4 – Maier`, and a teacher chooses `WMC 5` for it
- **THEN** the course uses `WMC 5` and no forecast, and its plan's entries are unchanged

#### Scenario: The next year's course

- **WHEN** an admin creates `5BHIF 2027/28` with the course `WMC` of `4BHIF 2026/27` ticked for copying
- **THEN** the new course has no curriculum

#### Scenario: A class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin sends a curriculum for its course `WMC`
- **THEN** the course is answered as not found
