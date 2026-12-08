## ADDED Requirements

### Requirement: The sheet's last row holds each column's weight

Every column of the categories online tests, manual tests, short tests, presentations, projects, participation and homework, including the computed column of an offline test on paper, SHALL carry a weight within its category, a whole percentage from 0 to 200, starting at 100 % for a new column and for every column that existed before. The sheet SHALL end with a row labelled as the weights, below every student, holding one field per column with the column's weight in percent; its label SHALL stay in place with the leading columns when the sheet scrolls sideways. Each field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field; a value that is not a whole number from 0 to 200 SHALL be refused at the field and the column SHALL keep its weight. The weight of an online test's column and of a computed paper-test column SHALL be changeable there although their results and other settings follow the test. A project's `+`/`−` column counts nowhere and SHALL have an empty cell in that row. A weight other than 100 % SHALL stand out from the weights at 100 %, and hovering over the column's header SHALL then also show that it counts with that weight. The arrow keys SHALL NOT move into the row of weights; it is reached by pointer or Tab. In a school year that is no longer current, the weights SHALL be shown but not changed, like every other field. A student SHALL see the weight beside their result in a column whose weight is not 100 %. Changing a weight SHALL change the proposals of every student with a result in that column the next time any page shows them.

#### Scenario: Devaluing one homework

- **WHEN** a teacher types 90 into the weight row below the homework column `HÜ 3` and leaves the field
- **THEN** the field is marked as saved and stands out, hovering over the header of `HÜ 3` says that it counts 90 %, and every student's homework category weighs `HÜ 3` with 90 against 100 for the other homework columns

#### Scenario: Devaluing an online test

- **WHEN** a teacher types 50 into the weight row below the online test `HTTP caching`
- **THEN** the test counts with 50 against 100 for the other online tests in every student's online-test category, and its header still links to the test

#### Scenario: An invalid weight

- **WHEN** a teacher types 250 or 92.5 into a weight field
- **THEN** the field is marked as refused and the column keeps its weight

#### Scenario: A new column

- **WHEN** a teacher adds a short-test column
- **THEN** its field in the weight row shows 100

#### Scenario: Arrow keys stop at the last student

- **WHEN** the focus is in the last student's field of a column and the teacher presses the down arrow
- **THEN** the focus stays in the sheet's student rows and does not move into the weight row

#### Scenario: The student sees the weight

- **WHEN** a student has 6/10 in the homework column `HÜ 3` weighing 90 %
- **THEN** their results show `HÜ 3`, its date, 6/10 and that it counts 90 %

#### Scenario: A project's marks

- **WHEN** a project has a `+`/`−` column
- **THEN** the weight row's cell below it is empty
