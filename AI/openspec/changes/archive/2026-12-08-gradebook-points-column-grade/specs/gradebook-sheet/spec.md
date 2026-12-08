## ADDED Requirements

### Requirement: A points test shows its grade, its points in the marked row

In a manual-test or short-test column with a maximum number of points, a cell holding a result SHALL show that result's grade on the course's grading scale, computed from the value the result counts as (after a group factor A:B). In a row that is not marked, the cell SHALL show the grade alone, and hovering it SHALL show the points out of the maximum and the percentage. In the marked row, the cell SHALL show the points field, editable as before, with the grade beside it as text. The grade SHALL be display only: it SHALL NOT be editable and SHALL NOT be stored. After a result is saved, its grade SHALL show the new value without reloading the sheet. A cell without a result SHALL show no grade. Arrow-key movement SHALL reach the points field of every row, and moving into a row SHALL mark it and show its points. A sheet that cannot be edited, such as a closed year's, SHALL show the grade with the points on hover. Columns entered in percent, and columns of any other category, SHALL show their results as before.

#### Scenario: Reading the grades

- **WHEN** a manual-test column is out of 24 on a course with the scale 88/75/63/50, a student has 17 points, and the student's row is not marked
- **THEN** the cell shows 3, and hovering it shows 17/24 and 70.8 %

#### Scenario: Changing the points in the marked row

- **WHEN** a teacher clicks that student's cell, which marks the row, and changes 17 to 19
- **THEN** the field shows 19 with the grade 2 beside it, and after the save the result is 19/24

#### Scenario: Leaving the row

- **WHEN** the teacher moves with the down arrow to the next student
- **THEN** the first student's cell shows the grade 2 alone, and the next student's cell shows its points field and grade

#### Scenario: A raised result

- **WHEN** a student's 18/24 is raised by the group factor to 90 %
- **THEN** the cell shows the grade 1

#### Scenario: A column in percent

- **WHEN** a manual-test column has no maximum and a student has 75 %
- **THEN** the cell shows 75 as before and no grade
