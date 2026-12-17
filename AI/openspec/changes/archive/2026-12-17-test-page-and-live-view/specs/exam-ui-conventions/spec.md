## MODIFIED Requirements

### Requirement: Actions stand at the structure they act on

An action SHALL be placed at the structure it acts on: a record's actions in that record's head, a list's "new" action at the list, and a page's main action above the content it applies to. No action SHALL be reachable only through a line at the end of a page. A message about an action's outcome SHALL be shown next to that action.

#### Scenario: Deleting a test

- **WHEN** a teacher opens an unwritten test with ten questions
- **THEN** Delete test… stands with Rename in the menu at the end of the test's action line, in the head above the questions

#### Scenario: A refusal at its action

- **WHEN** the server refuses a change of a sitting
- **THEN** the reason is shown at that sitting, not under the rename form

#### Scenario: Courses of a class

- **WHEN** a teacher opens a class's page
- **THEN** its courses are listed with a `+ Course` button in that list

#### Scenario: Importing

- **WHEN** a file has been checked and its preview is shown
- **THEN** the Import n questions button stands above the preview tables

#### Scenario: A new test from the list

- **WHEN** a teacher opens the online tests of a course
- **THEN** the list offers a New test button that leads to assembling a test for that course in the pool

#### Scenario: Choosing questions in the pool

- **WHEN** a course is chosen in the bar and a teacher looks at the pool's list
- **THEN** every row shows a checkbox that is ticked exactly while the question is chosen for the test
