## ADDED Requirements

### Requirement: Each course has its own grading scale

Each course SHALL hold its own grading scale, given as thresholds in percent, and every grade of that course (column results, paper-test results, the live view, the grade shown after submission, semester proposals, band midpoints of grade results and overrides) SHALL be computed on that course's scale. A new course SHALL start with the thresholds 88 → 1, 75 → 2, 63 → 3, 50 → 4, below → 5. A course copied into the next school year SHALL take the scale of the course it was copied from. A result exactly on a threshold SHALL receive the better grade. A teacher who sees the course SHALL be able to change its thresholds; a change SHALL apply to that course's grades from then on and SHALL NOT change the grades of any other course. A course of another class SHALL be answered as one that does not exist.

#### Scenario: On the threshold

- **WHEN** a student's fraction is exactly 0.75 and the course's scale is 88/75/63/50
- **THEN** the scale maps it to grade 2

#### Scenario: Just below

- **WHEN** a student's fraction is 0.7499 and the course's scale is 88/75/63/50
- **THEN** the scale maps it to grade 3

#### Scenario: Changing one course leaves the other alone

- **WHEN** a teacher sets the scale of course A to 87/74/62/50 and a student has 0.745 in both course A and course B
- **THEN** the student has grade 2 in course A and grade 3 in course B

#### Scenario: Upgrade keeps every grade

- **WHEN** an instance whose global scale was 85/70/60/50 is upgraded
- **THEN** every existing course has the scale 85/70/60/50, and no grade changes

#### Scenario: The next school year

- **WHEN** a course with the scale 87/74/62/50 is copied into a class of the next school year
- **THEN** the copy has the scale 87/74/62/50

#### Scenario: The scale page names its course

- **WHEN** a teacher opens the grading scale from a course's sheet
- **THEN** the page names the course and saving changes only that course's scale

## REMOVED Requirements

### Requirement: One global grading scale maps a fraction to a grade

**Reason**: One teacher changing the scale moved the grades of every course in the instance.
**Migration**: The upgrade copies the global thresholds into every existing course; the route `GET|PUT /exam/api/scale` becomes `GET|PUT /exam/api/courses/:id/scale`. See "Each course has its own grading scale".
