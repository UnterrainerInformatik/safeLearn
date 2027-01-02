## MODIFIED Requirements

### Requirement: A study programme holds the subjects of its table of lessons

The exam module SHALL hold study programmes (Schulart). A programme SHALL have a name of 1 to 80 characters, unique among the programmes whatever its capitalization (`Informatik`); a code of 2 to 16 lowercase letters and digits, unique among the programmes (`hif`); and a source of at most 300 characters, which MAY be empty, for the regulation it is taken from. A programme SHALL belong to no school year.

A programme SHALL hold one or more tables of lessons by starting year (`regulations`, "A programme holds tables of lessons by starting year"); the source SHALL be each table's own. A table SHALL hold subjects in an order, the order of the regulation's table of lessons. The subjects of a programme SHALL be, for a class, those of the table that holds for it, and where no class and no starting year is named those of any of its tables. Each subject SHALL be one curriculum (`curriculum`), and SHALL carry for each grade from 1 to 5 the weekly lessons the table names, a whole number from 0 to 20; a grade with 0 SHALL be a grade the subject is not taught in. A subject SHALL be taught in at least one grade. A curriculum SHALL be allowed in several programmes and SHALL be allowed in none; a curriculum SHALL stand in one table at most once. Deleting a curriculum SHALL take it out of every table of every programme; deleting a programme SHALL delete no curriculum.

Every teacher SHALL be able to read the programmes. Only a session acting as an admin SHALL be able to create, change and delete a programme and its subjects; any other write SHALL be refused and SHALL change nothing. A student SHALL be refused.

#### Scenario: The programme Informatik

- **WHEN** an admin creates the programme `Informatik` with the code `hif` and gives it `POSE` with lessons in the grades 1 to 5 and `WMC` with lessons in the grades 4 and 5 alone
- **THEN** the programme lists `POSE` before `WMC`, `POSE` is taught in five grades and `WMC` in two

#### Scenario: One subject in two programmes

- **WHEN** the curriculum `E` stands in `Informatik` and in `Elektronik`
- **THEN** both programmes list it, and a change of its blocks shows in both

#### Scenario: A teacher writes

- **WHEN** a session that acts as a teacher and not as an admin adds a subject to a programme
- **THEN** the write is refused and the programme is unchanged

#### Scenario: A code that is taken

- **WHEN** an admin creates a second programme with the code `hif`
- **THEN** it is refused

#### Scenario: Taught in no grade

- **WHEN** a subject is written with 0 lessons in every grade
- **THEN** it is refused

#### Scenario: Lessons of the new table

- **WHEN** an admin changes the lessons of `WMC` in the table of `Informatik` from 2028 on
- **THEN** the first table and the classes it holds for are unchanged
