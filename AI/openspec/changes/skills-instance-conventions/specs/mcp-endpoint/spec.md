## MODIFIED Requirements

### Requirement: The server tells the client how to work with it

On `initialize`, the server SHALL send instructions that name the instance, say which tools change data in the instance and which only read, name the tools whose changes cannot be undone (taken from the tools' destructive annotation, not from a fixed list), state that the server never writes the Markdown corpus and that presentations are written by the client into the teacher's local copy, and tell the client to check its installed skills against the server's skill manifest. They SHALL also state: that a course's grading scale changes the grades of every column of that course at once; that results are checked and the plan shown to the teacher before they are entered; that releasing a test shows its results and notes to its students; that class and teacher tools and closing a year are an admin's; that photos never travel in tool arguments and are reported as counts, never names. They SHALL tell the client to read the instance's conventions before it writes or looks for teaching material.

#### Scenario: Instructions on connect

- **WHEN** a client completes `initialize`
- **THEN** the result carries instructions including the corpus rule and the skill check

#### Scenario: Destructive tools named from their annotations

- **WHEN** a client completes `initialize`
- **THEN** the instructions name every tool marked destructive, among them `end_sitting`, `close_year` and `delete_test`, and no tool that is not marked destructive

#### Scenario: The new hints

- **WHEN** a client completes `initialize`
- **THEN** the instructions mention checking results before entering them, the per-course scale, the release, the admin-only tools and the photo rule

#### Scenario: The conventions are named

- **WHEN** a client completes `initialize`
- **THEN** the instructions name the tool that returns the instance's conventions and say to read them before writing material
