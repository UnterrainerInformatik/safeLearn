## MODIFIED Requirements

### Requirement: A project has an end grade and `+`/`−` columns for the record

Projects SHALL be a category of their own with their own weight on the config sheet. A course SHALL be able to hold any number of projects. A project SHALL have a name and a date, and SHALL be a column taking each student's end grade: a whole grade from 1 to 5, entered by the teacher. A project SHALL be able to hold any number of `+`/`−` columns, each with a name and a date in the school year. A student's field in one SHALL take `+` or `−` like a participation field. The marks SHALL be for the record only: they SHALL enter no category and no proposal, and SHALL not change the end grade.

In the sheet each project SHALL be a group within the projects category, headed by the project's name. Below the heading come its `+`/`−` columns ordered by date, and then its end-grade column, furthest right. The project's heading SHALL hold a `+` that adds a `+`/`−` column to that project. The project's date SHALL decide the semester of its end grade and the semester's sheet in which the project appears with all of its `+`/`−` columns, whatever their own dates. Choosing a project's heading SHALL open the dialog for its name and date. That dialog SHALL link to the project's page in the exam module (`project-handout`), and SHALL show whether the project has handouts and whether it is running. That dialog SHALL offer to delete the project. Deleting a project SHALL remove its `+`/`−` columns, every result in the project, and its handouts, groups and variable values, and SHALL ask for confirmation first when there is any result or handout. Deleting a running project SHALL be refused until it is ended.

#### Scenario: Notes during a project

- **WHEN** a teacher adds the project `Webshop` dated 2027-01-20, then uses the project's `+` twice and marks a student `+` and then `−`
- **THEN** the project group `Webshop` shows two `+`/`−` columns followed by its end-grade column, and the student's proposal is unchanged

#### Scenario: Entering the end grade

- **WHEN** the project `Webshop` is over and the teacher types 1 into a student's end-grade field
- **THEN** the student's projects category counts the grade 1, and the marks still count nowhere

#### Scenario: Marks dated before the project's semester

- **WHEN** the project `Webshop` is dated 2027-03-01, in the summer semester, and one of its `+`/`−` columns is dated 2027-01-15
- **THEN** that column appears in the summer sheet within `Webshop`, and the winter sheet shows nothing of `Webshop`

#### Scenario: Deleting a project

- **WHEN** a teacher deletes the project `Webshop`, which holds two `+`/`−` columns with marks and some end grades
- **THEN** the dialog asks for confirmation first, and afterwards the project, its `+`/`−` columns and all their results are gone

#### Scenario: From the sheet to the project page

- **WHEN** a teacher opens the dialog of the project `Webshop`, which has three handouts and is running
- **THEN** the dialog says that it has three handouts and is running, and links to the project page of `Webshop`

#### Scenario: Deleting a running project

- **WHEN** a teacher deletes the running project `Webshop`
- **THEN** it is refused with a message to end the project first, and the project is unchanged
