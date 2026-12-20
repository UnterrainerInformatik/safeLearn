## ADDED Requirements

### Requirement: The gradebook can be read without its students

`get_gradebook` SHALL accept `students: false`. It SHALL then answer the course, the semester and the columns as with students, with every field a column carries, but without the rows: no student, result, grade, note or feedback. Left out or `true`, it SHALL answer as before. The description SHALL recommend `students: false` for reading a course's columns.

#### Scenario: Only the columns

- **WHEN** Claude reads 4BHIF's gradebook with `students: false`
- **THEN** the answer has every column with its kind, name, date, handout and `dueFollows`, and no student's name or result

### Requirement: A homework column without a handout is given a suggestion

`get_gradebook` SHALL give a homework column without a handout `handoutSuggestion`: the path of the HW page of the course's lesson plan whose title matches the column's name (ignoring case, spaces and punctuation), and only when exactly one page matches. When none or several match, or the course has no lesson plan, it SHALL be absent. The description SHALL say to set it with `update_column`'s `handout` after asking the teacher.

#### Scenario: One match

- **WHEN** the column `CDI 1` has no handout and the lesson plan `WMC 4` holds `CDI 1 (HW)`
- **THEN** the column carries `handoutSuggestion` with that page's path

#### Scenario: A column with a handout

- **WHEN** the column already has a handout
- **THEN** it carries no `handoutSuggestion`
