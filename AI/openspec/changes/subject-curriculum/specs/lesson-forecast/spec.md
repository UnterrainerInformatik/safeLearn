## ADDED Requirements

### Requirement: A lesson plan belongs to a grade

A forecast SHALL belong to one grade of its curriculum (`curriculum-grades`), given when it is created and shown with its name wherever forecasts are listed. A copy SHALL belong to the grade of its original, and the grade SHALL be changeable only while no course uses the forecast. The panel beside a forecast's grid SHALL show the blocks of the forecast's grade and SHALL reach the blocks of the other grades from there; an entry SHALL be allowed to name an item of any grade of the curriculum.

#### Scenario: A new lesson plan

- **WHEN** a teacher creates a lesson plan on the grade 4 page of `WMC`
- **THEN** it belongs to grade 4, and its panel shows the blocks of grade 4

#### Scenario: A block of another grade

- **WHEN** a teacher opens the other grades in the panel of the lesson plan `WMC 5 – 2026/27` and drags `(01) Pods (PRES)` of the grade 4 block `Kubernetes` into lesson 12
- **THEN** the lesson holds that page, and the lesson plan still belongs to grade 5

#### Scenario: Another grade while in use

- **WHEN** a request moves a lesson plan that two courses use to another grade
- **THEN** it is refused

## MODIFIED Requirements

### Requirement: A course chooses one forecast of its curriculum

A course SHALL use one forecast of the curriculum it uses, or none, and none for a new course. A course *uses the forecast* in the sense of this capability when it has chosen one, and then the forecast is the one it chose. Every teacher who may see the course's class SHALL be able to choose it on the course's page and on the plan's page, among the forecasts of the course's curriculum for the grade of the course (`curriculum-grades`) and "none", and the choice SHALL be saved as it is made. While the course uses no curriculum, or its curriculum has no forecast for that grade, the choice SHALL NOT be offered and the page SHALL say what is missing, with a link to the curriculum where it has one. Several courses SHALL be able to choose the same forecast. A forecast of another curriculum or of another grade SHALL be refused.

In a closed school year the choice SHALL be shown and SHALL NOT be changeable. Copying a course into the class of the next school year SHALL NOT copy it. Changing the choice SHALL change no entry of the course's plan and nothing in any forecast: the course SHALL hold only its real entries. Deleting a forecast SHALL leave the courses of open years that chose it with none.

#### Scenario: Choosing a forecast

- **WHEN** a teacher of `4BHIF` chooses the forecast `WMC 4 – Maier` for the course `WMC`, which uses `WMC 4`
- **THEN** the plan shows entries of `WMC 4 – Maier` in its empty coming lessons, and the course's stored entries are what they were

#### Scenario: Parallel classes share one

- **WHEN** `WMC` of `4AHIF` and `WMC` of `4BHIF` both choose `WMC 4`, and a teacher changes lesson 40 of `WMC 4`
- **THEN** both plans show the change on their next reading

#### Scenario: A curriculum without forecasts

- **WHEN** the course uses a curriculum that has no forecast
- **THEN** no choice is offered, and the page says that the curriculum has no lesson plan and links to it

#### Scenario: Choosing none

- **WHEN** the teacher chooses none
- **THEN** the plan shows the real entries only

#### Scenario: A forecast of another curriculum

- **WHEN** a request chooses a forecast of `POSE 3` for a course that uses `WMC 4`
- **THEN** the request is refused, and the course keeps its choice

#### Scenario: A closed year

- **WHEN** a teacher opens the course page of `WMC` of `4BHIF 2025/26`, a closed year
- **THEN** the chosen forecast is named and cannot be changed

#### Scenario: A forecast of another grade

- **WHEN** a request chooses the forecast `WMC 5` of grade 5 for the course `WMC` of `4BHIF`
- **THEN** the request is refused, and the course keeps its choice
