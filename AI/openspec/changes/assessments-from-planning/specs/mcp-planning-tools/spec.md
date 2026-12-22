## ADDED Requirements

### Requirement: Planned graded work over MCP

The tools that read and write a curriculum SHALL carry online tests, each with its title and the categories of its units, and the settings of every planned item; settings a write does not send SHALL stay. A tool that changes data SHALL set the settings of one planned item. The lesson plan tools SHALL read and write online tests as entries by the curriculum's item. The tool that writes a course's plan SHALL create graded work of every type when an entry names its lesson plan entry, as it does for a homework, and SHALL answer what was created and what waits and why.

The tool that returns a course's plan SHALL give each planned, waiting or created piece of graded work its type, whether it is ready and what is missing, and for an online test its units with the number of usable questions each. Its description SHALL say that for an online test without questions the assistant asks the teacher for the scope before it writes questions.

#### Scenario: An online test without questions

- **WHEN** an LLM reads the lesson log for a week whose lesson holds the waiting online test `JPA Queries`
- **THEN** it gets the unit `WMC 4 / JPA / (04) Queries` with 0 usable questions and that the questions are missing

#### Scenario: Taking over a short test

- **WHEN** an LLM writes a lesson with the lesson plan entry of `(02) Quickie CDI (STST)`
- **THEN** the short test is created with its sitting in that lesson, and the answer names it

#### Scenario: Settings survive a rewrite

- **WHEN** an LLM writes `WMC 4` anew without settings, and `First Backend 3 - Queries` had a template
- **THEN** the item still has that template
