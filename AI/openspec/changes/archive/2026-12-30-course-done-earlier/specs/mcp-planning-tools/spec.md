## ADDED Requirements

### Requirement: Done earlier over MCP

`get_lesson_log` SHALL list the pages and online tests that are done earlier in the course. A tool `set_done_earlier` SHALL mark and unmark pages and online tests of the course's curriculum, or all of a block, with the rights and refusals of the page (`course-done-earlier`), SHALL answer what is marked afterwards, and SHALL be listed among the tools that change data.

#### Scenario: A block

- **WHEN** an assistant calls `set_done_earlier` for the block `Kubernetes` in the course of `5AHIF`
- **THEN** every page and online test of the block is done earlier in that course, and the answer lists them

#### Scenario: A closed year

- **WHEN** the course's school year is closed
- **THEN** the call is refused with the reason
