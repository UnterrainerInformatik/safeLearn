## ADDED Requirements

### Requirement: A write over MCP is recorded with its author

Every tool that changes entries of a curriculum, a lesson plan or a lesson log SHALL record the calling teacher, the time and that it was a tool, under the rules of a write on the page (`planning-change-marks`). A refused call SHALL record nothing. Reading through a tool SHALL NOT count as a visit of the page. What the tools expect and answer SHALL stay as it was.

#### Scenario: A lesson plan written over MCP

- **WHEN** `amaier` has an assistant add three entries to the lesson plan `WMC 4`, which `amaier` opened yesterday
- **THEN** the page marks the three as new, written by an assistant for `amaier`

#### Scenario: Rewritten with one difference

- **WHEN** an assistant replaces a lesson plan of 108 lessons as a whole and only one note differs
- **THEN** the page marks one entry

#### Scenario: A refused write

- **WHEN** a call is refused because one path names no page
- **THEN** no entry's author or time has changed
