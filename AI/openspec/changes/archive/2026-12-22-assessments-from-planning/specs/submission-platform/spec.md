## ADDED Requirements

### Requirement: Graded work created from the plan gets its assignment

In a bound course, graded work created from a planned item (`planned-assessments`) SHALL get its assignment after it was created, with the item's template repository when one is set:

- a homework always;
- a short test or a test only when the item names a template or its page uses `REPO_LINK`;
- a project only once the teacher has chosen its kind, individual or groups, in the lesson log or on the project's page;
- an online test never.

A failure SHALL NOT undo the creation and SHALL be told as still to configure. A template SHALL be changeable in the course until its assignment exists.

#### Scenario: A homework with a template

- **WHEN** the item `First Backend 3 - Queries` names the template `HTL-LEO-WMC/first-backend-3` and its homework is created in a bound course
- **THEN** its assignment is created with that template

#### Scenario: A short test on paper

- **WHEN** a short test without a template, whose page does not use `REPO_LINK`, is created in a bound course
- **THEN** no assignment is created, and nothing is reported as missing

#### Scenario: A project waits for its kind

- **WHEN** the project `Web Shop` is created from the plan
- **THEN** it has no assignment and says that the kind of repository is still to be chosen, and choosing groups creates it
