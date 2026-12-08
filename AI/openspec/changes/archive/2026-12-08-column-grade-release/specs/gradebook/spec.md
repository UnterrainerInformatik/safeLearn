## MODIFIED Requirements

### Requirement: A student sees their own results live, and only their own

A student SHALL be able to see, for each of their courses, their own entries, category fractions and effective grade, except for the entries and categories of a category weighted 0 % (`gradebook-sheet`), and except for a column of a test, a short test or a homework that is not released, an offline test's column included (`gradebook-sheet`, `offline-test`). Each entry SHALL show the note a teacher set in its cell, where there is one, and a column holding only a note for the student SHALL be shown as defined by `gradebook-sheet`. Notes of a category weighted 0 % SHALL be hidden with its entries, and so SHALL the notes in a column that is not released. The category fractions, the proposal and the year grade the student sees SHALL be computed without the results of a column that is not released. A project's `+`/`−` marks SHALL be shown under their project, marked as not counting. The entry of an online test SHALL link to the review of the attempt once that review is open to the student (`exam-attempt-review`). While no override exists the student SHALL see the proposal. Once one exists, the student SHALL see the override and SHALL NOT see the proposal. The teacher's comment SHALL be shown only if the teacher marks it as visible to the student. A student SHALL NOT be able to see any other student's data by any request, their notes included.

#### Scenario: Override appears

- **WHEN** a teacher sets an override for a student's semester
- **THEN** that student's page shows the override grade the next time it is loaded, and no longer shows the proposal

#### Scenario: Asking for someone else

- **WHEN** a student requests the results of another student through the module API
- **THEN** the request is refused

#### Scenario: A project with its marks

- **WHEN** a student has the end grade 2 and the marks `+`, `+`, `−` in the project `Webshop`
- **THEN** their results show `Webshop` with the grade 2, and below it the three marks with their dates, marked as for the record only

#### Scenario: A note appears

- **WHEN** a teacher sets a note in a student's cell of the presentation column `Referat Git`
- **THEN** that student's page shows the note beside the presentation's grade the next time it is loaded

#### Scenario: A note in a hidden category

- **WHEN** a student has a note in a homework column and the course's homework weight is set to 0 %
- **THEN** the student's page shows neither the homework column nor its note, and shows both again once the weight is above 0 %

#### Scenario: An online test to look back at

- **WHEN** the sitting of a student's online test `HTTP caching` is over
- **THEN** the student's row of `HTTP caching` links to the review of their attempt

#### Scenario: An offline test not released yet

- **WHEN** a student has the result 5 and a note in the column of the offline test `POS Langtest 1`, which is not released, and a 2 in every other test
- **THEN** their page shows neither `POS Langtest 1` nor the note, and their proposal is computed from the other tests alone
- **AND** the teacher's sheet shows the 5 and counts it in that student's proposal

#### Scenario: The same test once released

- **WHEN** the teacher releases `POS Langtest 1`
- **THEN** that student's page shows the 5 with its note the next time it is loaded, and their proposal counts it

#### Scenario: A homework not released yet

- **WHEN** a student has the grade 4 and a note in the homework column `Greeting service`, which is not released
- **THEN** their page shows neither `Greeting service` nor the note, and their proposal is computed without it
- **AND** once the teacher releases `Greeting service`, the student's page shows the 4 with its note the next time it is loaded, and their proposal counts it

#### Scenario: Participation is shown at once

- **WHEN** a teacher types a `+` into a participation column for a student
- **THEN** that student's page shows it the next time it is loaded, without a release
