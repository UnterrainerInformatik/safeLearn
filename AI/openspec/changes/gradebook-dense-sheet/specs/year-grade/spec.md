## MODIFIED Requirements

### Requirement: The summer sheet shows the winter result it builds on

In the gradebook for the whole year, each student's row SHALL show the winter semester's grade, marked as an override where it is one, beside the row's grade cell for the year (`gradebook-sheet`), which holds the year proposal, the override and the effective grade. The year view's columns SHALL be the summer semester's columns. The winter columns SHALL stay in the winter view. A student's own results SHALL show the year grade as before, under the same rules for proposal and override.

#### Scenario: The year view

- **WHEN** a teacher opens the gradebook for the whole year
- **THEN** each row shows the winter grade and the year's grade cell on the left, followed by the summer semester's columns only

#### Scenario: An overridden winter grade

- **WHEN** a student's winter proposal is 4 and the teacher set the winter override to 3, and a teacher opens the whole year
- **THEN** the student's winter grade shows 3, marked as an override
