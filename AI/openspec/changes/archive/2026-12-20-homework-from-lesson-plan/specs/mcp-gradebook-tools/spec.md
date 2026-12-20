## ADDED Requirements

### Requirement: A homework is created by its hand-out day, and its due date follows

`create_column` for a homework SHALL accept `visibleFrom` without a date: the homework's due date SHALL then be `visibleFrom` + 7 days and follow its hand-out day (`homework-handout`); a call with a date SHALL make it not follow. The tool changing a column's settings SHALL stop a homework's due date from following when it is sent a date, and SHALL make it follow again when it is sent an empty date. A homework without a handout SHALL still need a date. Both tools SHALL say in their descriptions that the date of a homework is its due date and `visibleFrom` its hand-out day, and SHALL answer whether the due date follows.

When the homework's course is bound to a classroom (`submission-platform`) and its handout does not use the variable `REPO_LINK`, the answer SHALL carry a warning that says so; the call SHALL succeed.

#### Scenario: A homework by its hand-out day

- **WHEN** the LLM creates a homework with the handout `WMC/(03) First Backend 3 - Queries (HW).md` and `visibleFrom` 2027-01-18, without a date
- **THEN** the column is dated 2027-01-25, and the answer says that its due date follows the hand-out day

#### Scenario: A date given

- **WHEN** the LLM creates the same homework with the date 2027-01-27
- **THEN** it is due on 2027-01-27, and the answer says that its due date does not follow

#### Scenario: Back to following

- **WHEN** the LLM sends an empty date for that homework
- **THEN** it is due on 2027-01-25 and follows

#### Scenario: A handout without the repository link

- **WHEN** the course is bound to a classroom and the handout of the new homework contains no `REPO_LINK`
- **THEN** the column is created, and the answer warns that the handout does not use `REPO_LINK`
