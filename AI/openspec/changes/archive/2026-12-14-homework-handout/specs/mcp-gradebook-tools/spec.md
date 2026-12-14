## ADDED Requirements

### Requirement: The LLM can set a homework's handout

`create_column` for a homework and the tool changing a column's settings SHALL accept, for a homework only, these arguments:
- `handout`: a corpus path, or none to remove the handout.
- `visibleFrom`: a date in the course's school year.
- `variables`: values by name, where an empty value removes one.

The tools SHALL apply the rules and refusals of the column's dialog (`homework-handout`):
- A path that does not resolve SHALL be refused with `400` naming it.
- A value for `CLASS`, `DATE` or `DUE_DATE` SHALL be refused, and so SHALL a value for `REPO_LINK` while the homework has an assignment with a link.
- A date outside the year SHALL be refused with `400`.
- These arguments on a column of another kind SHALL be refused with `400`.
- A refused call SHALL change nothing.

A file the class can already read SHALL be set, and the result SHALL carry the warning. The result, and reading the gradebook, SHALL return each homework's handout with these fields:
- its path and whether it resolves,
- its visible-from date and whether it is served to students now,
- its variables in the handout's order, each with its value, or marked as missing, or as filled by the module.

The tools SHALL be marked as changing data and not as destructive.

#### Scenario: A homework with its handout

- **WHEN** the LLM creates the homework `HÜ 4` with the handout `WMC/HÜ 4.md` and `visibleFrom` next Monday
- **THEN** the column is created with that handout, and the result shows the handout's variables with `CLASS`, `DATE` and `DUE_DATE` filled by the module and that it is not served yet

#### Scenario: Filling a variable

- **WHEN** the LLM sets `DEADLINE_TIME` to `23:59` on `HÜ 4` through the column tool
- **THEN** the result no longer lists `DEADLINE_TIME` as missing

#### Scenario: A handout on a participation column

- **WHEN** the LLM passes `handout` for a participation column
- **THEN** the call is refused with `400` naming `handout`, and nothing changes
