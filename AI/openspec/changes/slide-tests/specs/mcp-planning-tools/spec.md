## ADDED Requirements

### Requirement: Test slides over MCP

`get_curriculum` SHALL give each page item whose kind is `PRES` whether it requires a test and how many questions its question set holds (`slide-tests`). `set_curriculum` SHALL take, for a page item, whether it requires a test; an item that does not say SHALL keep what is stored, and a page of another kind that asks for it SHALL be refused with the reason. `get_lesson_plan` SHALL name the same for its presentation entries, and `get_lesson_log` SHALL name, on a presentation entry, the test the course created from that slide, if any. The tools SHALL create no test from a slide: an assistant uses the tools for tests and sittings.

#### Scenario: Reading

- **WHEN** an assistant reads `WMC 5`, whose presentation `ACID, BASE and Event Sourcing` requires a test and has 6 usable questions
- **THEN** the item says that it requires a test and holds 6 questions

#### Scenario: Writing without the field

- **WHEN** an assistant writes `WMC 5` anew and its items name no test requirement
- **THEN** every test slide is still a test slide
