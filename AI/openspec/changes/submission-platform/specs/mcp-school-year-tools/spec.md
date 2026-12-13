## ADDED Requirements

### Requirement: A course's submission platform binding over MCP

With a submission platform configured (`submission-platform`), reading a course SHALL return its binding (for Classroom 50: org and classroom) or none. `update_course` SHALL set, change and remove the binding with the same check and refusal as the course's settings. Without a platform, the binding SHALL be absent from results and refused as an argument.

#### Scenario: Binding over MCP

- **WHEN** the LLM calls `update_course` with org `2627-WMC` and classroom `4ahif` for a course the teacher sees, and the classroom exists
- **THEN** the binding is saved, and `get_course` returns it

#### Scenario: Unknown classroom

- **WHEN** the LLM names a classroom that does not exist in the org
- **THEN** the call is refused naming the binding field, and the course keeps its previous binding
