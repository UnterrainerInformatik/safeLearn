## MODIFIED Requirements

### Requirement: The semester proposal is the scale applied to the weighted mean of category fractions

For each student of a course and each semester, the gradebook SHALL compute one fraction per category (online tests, manual tests, short tests, presentations, projects, participation, homework) as the mean of that category's entries weighted by their columns' weights, then the mean of those category fractions weighted by the course's config sheet, and SHALL map the result through the grading scale. The projects category SHALL take only the projects' end grades as its entries; a project's `+`/`−` marks SHALL count in no category. A column's weight SHALL be a whole percentage from 0 to 200 and SHALL be 100 % unless a teacher changes it, for an online test's column as for every other. A category whose entries all weigh 0 % SHALL count as a category without entries. A category without entries, and a category weighted 0 %, SHALL be left out and the remaining weights SHALL be renormalized. A student without any entry that counts SHALL have no proposal. The winter-semester proposal SHALL use the entries dated in the winter semester. The summer-semester proposal is the grade for the whole year; how it combines the winter semester's result with the summer semester's own entries is defined by `year-grade`.

#### Scenario: All categories present

- **WHEN** the weights are 40/30/0/0/0/15/15 and the fractions of online tests, manual tests, participation and homework are 0.80, 0.70, 0.90, 1.00
- **THEN** the weighted mean is 0.815 and the proposal is grade 2

#### Scenario: A category is empty

- **WHEN** the weights are 40/30/0/0/0/15/15 and the student has no short-test and no homework entry
- **THEN** the proposal is computed from the other three categories with their weights scaled to sum to 100 %

#### Scenario: Two presentations

- **WHEN** the scale is 88/75/63/50, the weights give presentations 100 %, and a student's two presentations are graded 1 and 3
- **THEN** the presentations category is (0.94 + 0.69) / 2 = 0.815 and the proposal is grade 2

#### Scenario: Project marks do not count

- **WHEN** a project's end grade for a student is 2, and the same project holds three `−` marks for that student
- **THEN** the projects category for that student is 0.815, as without the marks

#### Scenario: A project without an end grade yet

- **WHEN** a project holds `+`/`−` marks for a student but no end grade
- **THEN** the student has no entry in the projects category, and the category is left out of their proposal

#### Scenario: The proposal follows new entries

- **WHEN** a teacher adds an entry for a student
- **THEN** the student's proposal reflects it the next time any page shows it

#### Scenario: One homework counts 90 %

- **WHEN** a student has 1.00 in the homework column `HÜ 1` weighing 100 % and 0.50 in the homework column `HÜ 2` weighing 90 %
- **THEN** the homework category is (1.00 × 100 + 0.50 × 90) / (100 + 90) = 0.763, not the plain mean 0.75

#### Scenario: Every column at 100 %

- **WHEN** every column of a course weighs 100 %
- **THEN** every category fraction and every proposal is the same as with the plain mean

#### Scenario: A column weighing 0 %

- **WHEN** a student's only homework result lies in a column weighing 0 %
- **THEN** the homework category is left out of the student's proposal and the remaining weights are scaled up, as without that result

#### Scenario: A weight above 100 %

- **WHEN** a student has 0.60 in a manual-test column weighing 200 % and 0.90 in one weighing 100 %
- **THEN** the manual-test category is (0.60 × 200 + 0.90 × 100) / 300 = 0.70


#### Scenario: A devalued online test

- **WHEN** a student has 0.80 in the online test `HTTP caching` weighing 50 % and 0.60 in another online test weighing 100 %
- **THEN** the online-test category is (0.80 × 50 + 0.60 × 100) / 150 = 0.667
