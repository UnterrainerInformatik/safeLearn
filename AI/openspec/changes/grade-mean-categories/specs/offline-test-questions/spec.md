## RENAMED Requirements

- FROM: `### Requirement: The result is the weighted mean of the grades' band midpoints`
- TO: `### Requirement: The result is the weighted mean grade on the grade curve`

## MODIFIED Requirements

### Requirement: The result is the weighted mean grade on the grade curve

A student's result SHALL be the mean of the grades of the questions of their group, weighted by the questions' weights, turned into a fraction on the grade curve of the grading scale as it is now, the rule of every category of grades (`gradebook`). A student with the grade 1 for every question SHALL therefore have 100 %. The factor A:B SHALL apply to that result as it applies to any result of a two-group offline test (`offline-test`). A student SHALL have a result only once every question of their group has a grade. Until then they SHALL have no result, not a zero. A change of the scale, of a weight or of a grade SHALL change the result at once. The student's results page SHALL show the result like any result of its category, and SHALL NOT show the grades per question.

#### Scenario: A weighted result

- **WHEN** the scale is 88/75/63/50, a group's questions weigh 1, 2 and 1, and a student has the grades 1, 2 and 5
- **THEN** their mean grade is (1 + 2 × 2 + 5) / 4 = 2.5 and their result is 75 %, which the scale grades 2

#### Scenario: All ones

- **WHEN** a student has the grade 1 for every question
- **THEN** their result is 100 %

#### Scenario: All fours

- **WHEN** a student has the grade 4 for every question
- **THEN** their result is 56.5 %, which the scale grades 4

#### Scenario: Not yet complete

- **WHEN** a student has grades for two of three questions
- **THEN** their field in the test's column is empty, their category is computed without it, and their results page shows nothing for the test

#### Scenario: The scale moves

- **WHEN** a teacher moves grade 2's threshold from 75 % to 77 % and a student has the grade 2 for every question
- **THEN** their result counts as 82.5 % from then on
