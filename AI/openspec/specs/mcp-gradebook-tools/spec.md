# mcp-gradebook-tools Specification

## Purpose

Lets a teacher's LLM enter what it graded into the gradebook over MCP: the course's grading scale, a column's settings, every student's result and note, and the release of an offline test. Results are checked first, then entered as one batch.

## Requirements

### Requirement: The LLM can set a course's grading scale

A tool SHALL set the thresholds of grades 1 to 4 of one course and return the course's scale. It SHALL refuse thresholds that are not strictly descending or lie outside 0 to 100, naming the field, as the browser does. The grades of that course SHALL follow at once; no other course SHALL change.

#### Scenario: A valid scale

- **WHEN** the LLM sets course 1's scale to 87/74/62/50
- **THEN** the result is that scale and the gradebook of course 1 shows grades on it

#### Scenario: Wrong order

- **WHEN** the LLM sets thresholds 74/87/62/50
- **THEN** the call is refused with a `400` naming the threshold, and the scale is unchanged

### Requirement: The LLM can change a column's settings

A tool SHALL change a gradebook column's name, date, maximum points and group factor with the browser's rules: a column computed from a paper test SHALL be refused with `409`; switching between points and percent while results exist SHALL be refused; a new maximum below an existing result SHALL be refused with `400`; a new maximum SHALL rescale the column's results in one step.

#### Scenario: Raising the maximum

- **WHEN** the LLM sets the maximum of an offline test's column to 100
- **THEN** the column reports 100 points and the existing results keep their fractions

#### Scenario: A result above the new maximum

- **WHEN** a student has 60 points and the LLM sets the maximum to 50
- **THEN** the call is refused with `400` and nothing changes

### Requirement: Results are checked before they are entered

A read-only tool SHALL take the same batch as the entering tool and return its problems and a plan without changing anything. The plan SHALL list per entry the student, the result before and after, the grade on the course's current scale, and whether the note is new, changed, deleted or unchanged, and SHALL list the students of the roster the batch leaves out.

#### Scenario: A missing student

- **WHEN** the LLM checks a batch for a column of a class with `anna` and `ben` that holds only `anna`
- **THEN** the plan lists `anna`'s change and names `ben` as not in the batch, and the database is unchanged

### Requirement: A batch of results and notes is entered all or nothing

A tool SHALL enter up to 200 entries of one column, each with the student's username and one of points, percent, grade or mark, and optionally a note. Each entry SHALL be checked as the sheet checks it (student on the roster, value within the column's range). If any entry is invalid the call SHALL be refused with one `results[i].field: message` line per problem and nothing SHALL be written. A note given as empty text SHALL delete the student's note in that column; an entry without a note SHALL leave the note as it is; a result given as `null` SHALL delete the result. Students not in the batch SHALL stay untouched. Entering the same batch twice SHALL give the same state. Live views of the test SHALL receive each new result after the batch is written, as if entered in the sheet.

#### Scenario: One unknown student

- **WHEN** the LLM enters a batch with `anna` and a username that is not on the roster
- **THEN** the call is refused naming that entry, and `anna` has neither result nor note

#### Scenario: A valid batch

- **WHEN** the LLM enters 80 points and a note for `anna`
- **THEN** `anna` has 80 points and the note in that column, and `ben` has no entry

#### Scenario: The same batch again

- **WHEN** the LLM enters the same batch a second time
- **THEN** the column is as after the first time

#### Scenario: The live view hears it

- **WHEN** a teacher has the live view of the offline test's sitting open and the LLM enters a batch
- **THEN** the live view shows each student's new grade

#### Scenario: Another teacher's column

- **WHEN** the LLM of a teacher not entered in the class enters results for its column
- **THEN** the call is refused as not found

### Requirement: The LLM can release an offline test's results

A tool SHALL release an offline test's results and notes to its students, and SHALL take the release back when asked. An online test SHALL be refused with `409`. Until release a student SHALL see neither result nor note of the test's column.

#### Scenario: Release

- **WHEN** the LLM releases offline test 12
- **THEN** its students see their result and note, and taking the release back hides them again
