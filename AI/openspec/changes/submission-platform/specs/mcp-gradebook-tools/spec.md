## ADDED Requirements

### Requirement: Creating a homework or project column creates its assignment

With a submission platform configured (`submission-platform`), `create_column` for a homework or a project SHALL accept the assignment option, which defaults to on in a bound course, and a template. The result SHALL carry the assignment's state and accept link. A refused template or a platform failure SHALL NOT refuse the call: the column SHALL be created and the result SHALL carry the failure and its reason. Reading the gradebook SHALL show each column's assignment state and link. Deleting a column with an assignment SHALL name the assignment's slug among what stays in Classroom 50.

#### Scenario: A homework over MCP

- **WHEN** the LLM creates the homework "HÜ 4" in a bound course without naming the option
- **THEN** the column and its assignment are created, and the result carries the accept link

#### Scenario: Opting out

- **WHEN** the LLM creates a project with the assignment option off
- **THEN** the project is created without an assignment
