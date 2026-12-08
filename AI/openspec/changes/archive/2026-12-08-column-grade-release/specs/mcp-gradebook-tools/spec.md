## RENAMED Requirements

- FROM: `### Requirement: The LLM can release an offline test's results`
- TO: `### Requirement: The LLM can release a column's results`

## MODIFIED Requirements

### Requirement: The LLM can release a column's results

A tool SHALL release the results and notes of a gradebook column of kind test, short test or homework to its students, an offline test's column included, and SHALL take the release back when asked. The column SHALL be named by its id. A column of a kind without a release (participation, presentation, project, a project's `+`/`−` column) SHALL be refused with `409`, and so SHALL a column in a closed year. A column of a class the teacher is not entered in SHALL be refused as not found. The tool releasing an offline test by the test's id SHALL remain, SHALL release the test's column in the same way, and SHALL refuse an online test with `409`. Until release a student SHALL see neither result nor note of the column. The gradebook as the LLM reads it SHALL say for every column with a release whether it is released and since when, and a column created by the LLM SHALL start not released, so that entering results and releasing them are two steps.

#### Scenario: Release

- **WHEN** the LLM releases offline test 12
- **THEN** its students see their result and note, and taking the release back hides them again

#### Scenario: A homework entered and released

- **WHEN** the LLM creates the homework column `Greeting service`, enters its results and then releases the column by its id
- **THEN** the students see no result of `Greeting service` before the release and see their result and note after it

#### Scenario: The gradebook shows what is open

- **WHEN** the LLM reads the gradebook of a course with an unreleased short test
- **THEN** that column is reported as not released, and every released column with the time of its release

#### Scenario: Participation has no release

- **WHEN** the LLM releases a participation column
- **THEN** the call is refused with `409`, and the column stays as it is
