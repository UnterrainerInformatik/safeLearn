## ADDED Requirements

### Requirement: The gradebook result carries the course's scale

The gradebook a tool returns for a course SHALL include that course's grading scale as thresholds per grade, so an LLM can compute and check grades on the scale in force.

#### Scenario: Reading the gradebook

- **WHEN** the LLM reads the gradebook of a course whose scale is 87/74/62/50
- **THEN** the result holds those four thresholds with their grades

### Requirement: An admin tool refuses a teacher who is not an admin

A tool whose browser route is an admin's SHALL refuse a caller who does not act as an admin with a `403` tool error, and SHALL change nothing.

#### Scenario: A teacher creates a class

- **WHEN** a teacher who is not an admin calls a tool that creates a class
- **THEN** the call is refused with `403` and no class exists
