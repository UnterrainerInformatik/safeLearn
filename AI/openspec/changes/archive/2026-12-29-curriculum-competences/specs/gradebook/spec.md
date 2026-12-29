## MODIFIED Requirements

### Requirement: An exam counts in the categories it covers

A course SHALL be able to hold exam columns of three kinds, a determination exam, an exam on request and an oral exam required by the teacher, whatever its category weights. An exam result SHALL be a whole grade from 1 to 5. An exam column SHALL belong to no category. It SHALL carry the list of categories it covers, at least one, and a mode, **counts with** or **replaces**. A new exam column of any kind SHALL cover all seven categories and SHALL count with. A single student's result in an exam column SHALL be able to carry a list of covered categories and a mode of its own, which SHALL apply to that student in place of the column's; a result without its own SHALL follow the column's, also when the column's change later. A teacher SHALL be able to change the column's list and mode and a result's own at any time, to give a result its own and to take them away again, and every proposal SHALL follow at once. Wherever this requirement speaks of what an exam covers and of its mode, it means the ones that apply to the student in question.

An exam SHALL touch only the students who have a result in it, in the semester its date falls in, and only the covered categories the course uses (weighted above 0 %):

- **Counts with:** the exam's grade SHALL be one more entry of each covered category, with the exam column's weight. In a category of grades it SHALL join the mean of the grades; in every other category it SHALL be an entry worth the grade curve at the exam's grade.
- **Replaces:** each covered category SHALL be, for that student, the grade curve at the exam's grade - with several replacing exams covering the category, at the mean of their grades weighted by their columns' weights. The student's other entries in that category, exams that count with included, SHALL stay stored and shown and SHALL NOT count.

A covered category in which the student has no other entry SHALL count as a category with entries. An exam column weighing 0 % SHALL count nowhere. An exam's result SHALL reach its student as soon as it is saved, like a presentation's, and the student's own results SHALL show it with its column's name, date and grade.

#### Scenario: Nothing but a determination exam

- **WHEN** the scale is 88/75/63/50, a student has no result in the winter semester, and a determination exam dated in it, left as it was created, is graded 3 for them
- **THEN** the exam is the only entry of every category the course uses, each is 0.69 for them, and their winter proposal is 0.69, grade 3

#### Scenario: A determination exam over poor results

- **WHEN** a student has 0.40 in manual tests and 0.30 in homework, and a determination exam set to replace every category is graded 4 for them
- **THEN** their proposal is 0.565, grade 4, and the two earlier results are still shown

#### Scenario: Replacing one category

- **WHEN** the weights give manual tests 60 % and homework 40 %, a student has 0.40 in manual tests and 0.90 in homework, and an exam replacing manual tests alone is graded 2 for them
- **THEN** their manual-test category is 0.815, their homework category 0.90, and their proposal 0.6 × 0.815 + 0.4 × 0.90 = 0.849, grade 2

#### Scenario: An exam on request counts with the tests

- **WHEN** a student has 0.60 in one manual-test column, and an exam on request that counts with manual tests alone is graded 2 for them, both columns weighing 100 %
- **THEN** their manual-test category is (0.60 + 0.815) / 2 = 0.7075

#### Scenario: An exam on request counts with participation

- **WHEN** a student's participation grades are 2 and 3, and an exam on request that counts with participation is graded 1 for them, every column weighing 100 %
- **THEN** their participation category is the grade curve at the mean grade 2.0, which is 0.815

#### Scenario: Two replacing exams

- **WHEN** two exams replacing every category are graded 3 and 5 for a student in one semester, both weighing 100 %
- **THEN** every category is the grade curve at 4.0 for them, 0.565, and their proposal is grade 4

#### Scenario: One exam, different categories per student

- **WHEN** an exam column replaces every category, student A's result in it is set to replace manual tests and short tests alone, and student B's to replace short tests, participation and homework alone
- **THEN** for A only manual tests and short tests are the exam's grade, for B only short tests, participation and homework, and each one's other categories are computed from their own entries

#### Scenario: A result follows its column

- **WHEN** a student's result in an exam column has no list of its own, and a teacher narrows the column's list to manual tests
- **THEN** the exam covers only manual tests for that student from then on, while a classmate's result with a list of its own is unchanged

#### Scenario: Back to the column's

- **WHEN** a teacher takes a result's own list and mode away
- **THEN** the exam covers for that student what the column says

#### Scenario: The classmates

- **WHEN** an exam column holds a grade for one student of a class
- **THEN** every other student's categories and proposal are the same as without that column

#### Scenario: A category the course does not use

- **WHEN** a course weighs presentations 0 % and an exam covers every category
- **THEN** presentations stay out of every proposal, with and without the exam

#### Scenario: Changing the mode

- **WHEN** a teacher changes an exam on request from counting with to replacing
- **THEN** the proposals of the students graded in it are recomputed the next time any page shows them, and no result is changed

#### Scenario: An oral exam required by the teacher

- **WHEN** a student has 0.60 in one manual-test column, and an oral exam required by the teacher that counts with manual tests alone is graded 4 for them, both columns weighing 100 %
- **THEN** their manual-test category is (0.60 + 0.565) / 2 = 0.5825, as it would be with an exam on request
