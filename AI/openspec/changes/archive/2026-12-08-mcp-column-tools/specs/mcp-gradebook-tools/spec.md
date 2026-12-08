## ADDED Requirements

### Requirement: The LLM can create a column of every hand-entered kind

A tool SHALL create a gradebook column in a course, with the same rules and the same result as the sheet's "new column": a manual test, a short test, a presentation, a project, a project's `+`/`−` column, a participation round or a homework. The call SHALL name the kind, a date within the course's school year and optionally a name; without a name the column SHALL be named by its date. A manual test, a short test and a homework SHALL take an optional maximum in points; without one their results SHALL be in percent. A presentation, a project, a project's `+`/`−` column and participation SHALL refuse a maximum. A project's `+`/`−` column SHALL name a project of the same course. A kind whose category weighs 0 % in the course SHALL be refused. Every refusal SHALL be a `400` naming the field, and nothing SHALL be created. The tool SHALL return the new column as the gradebook reads it (id, kind, category, name, date, maximum), so its id can go straight into entering results. A course of a class the teacher is not entered in SHALL be refused as not found. Online and offline tests SHALL remain created as tests, which bring their own column.

#### Scenario: A homework out of 10

- **WHEN** the LLM creates a column of kind homework named `Greeting service`, dated within the school year, with a maximum of 10, in a course that weighs homework
- **THEN** the sheet shows the column `Greeting service` among the homework, out of 10, and results can be entered into it by its returned id

#### Scenario: A homework in percent

- **WHEN** the LLM creates a homework column without a maximum
- **THEN** the column takes its results in percent

#### Scenario: A participation round

- **WHEN** the LLM creates a column of kind participation without a name
- **THEN** the column is named by its date and takes grades and the marks `+`, `o`, `-`

#### Scenario: A maximum for participation

- **WHEN** the LLM creates a participation column with a maximum of 10
- **THEN** the call is refused with `400` naming the maximum, and no column is created

#### Scenario: A category at 0 %

- **WHEN** the LLM creates a presentation column in a course whose presentations weigh 0 %
- **THEN** the call is refused with `400` saying the category is not in use

#### Scenario: A project's marks

- **WHEN** the LLM creates a `+`/`−` column naming the project `Webshop` of the same course
- **THEN** the column stands within `Webshop` in the sheet

#### Scenario: A date outside the school year

- **WHEN** the LLM creates a column dated before the course's school year begins
- **THEN** the call is refused with `400` naming the date

### Requirement: The LLM can delete a column, confirming what goes

A destructive tool SHALL delete a hand-entered gradebook column with every result and note in it. A project SHALL go with its `+`/`−` columns and their results and notes. The call SHALL state how many results and how many notes go, counting a project's `+`/`−` columns. If either number differs from what the column holds, the call SHALL be refused with `409` and nothing SHALL be deleted. An offline test's column SHALL be refused with `409`, because it goes with its test. A column of a class the teacher is not entered in SHALL be refused as not found. The tool SHALL return what was deleted: the column, the number of results, notes and `+`/`−` columns.

#### Scenario: An empty column

- **WHEN** the LLM deletes a homework column without results or notes, stating 0 results and 0 notes
- **THEN** the column is gone from the sheet

#### Scenario: The counts have changed

- **WHEN** the LLM deletes a column stating 3 results while the column holds 4
- **THEN** the call is refused with `409` and the column and its 4 results remain

#### Scenario: A project with its marks

- **WHEN** the LLM deletes the project `Webshop`, which holds two `+`/`−` columns, stating the results and notes of all three columns
- **THEN** the project, both `+`/`−` columns and all their results and notes are gone

#### Scenario: An offline test's column

- **WHEN** the LLM deletes the column of an offline test
- **THEN** the call is refused with `409` and the column remains
