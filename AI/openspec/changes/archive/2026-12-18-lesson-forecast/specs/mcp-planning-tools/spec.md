## ADDED Requirements

### Requirement: A curriculum's forecast over MCP

A read-only tool SHALL return the forecast of a curriculum (`lesson-forecast`): its lessons a week and, per semester, its lessons in order, each with its entries in order — a page with its path, its kind, its note and whether it is dead, or a text.

A tool that changes data SHALL write a forecast as a whole: the lessons a week and both semesters' lessons with their entries SHALL replace what the curriculum held. It SHALL be all or nothing: with a page path that names no page of the corpus, a text or note that is too long, or a number of lessons a week outside 1 to 10, nothing SHALL be stored and the answer SHALL name every refused part. A semester sent without lessons SHALL leave that semester without a forecast. Entries of a plan that were taken over from the forecast SHALL stay as they are.

Both SHALL be open to every teacher and refused to anybody else, as the forecast's page is.

The tool that changes a course SHALL accept whether the course uses the forecast, and the tool that returns a course SHALL carry it. The tool that returns a course's plan SHALL carry, for a course that uses the forecast, the forecast entries each lesson shows, marked as forecast and apart from the lesson's entries, the forecast lesson reached per semester, and the deviation as the plan's page tells it.

#### Scenario: Writing a derived forecast

- **WHEN** a teacher has agreed to a forecast an LLM derived, and the LLM writes 54 lessons for the first and 48 for the second semester with 3 lessons a week
- **THEN** the curriculum holds that forecast, and every course that uses it shows it on the next reading

#### Scenario: A path that names no page

- **WHEN** one entry of the forecast carries a path the corpus does not hold
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing leaves the plans alone

- **WHEN** the forecast of `WMC 4` is replaced while the plan of `4BHIF` holds twelve entries taken over from the old one
- **THEN** the twelve entries are still in the plan

#### Scenario: Reading a plan with its forecast

- **WHEN** an LLM asks for the plan of a course that uses the forecast, for the week of 2027-01-11
- **THEN** each lesson of that week carries its entries and, apart from them, the forecast entries it shows, and the answer tells the forecast lesson reached and the deviation

#### Scenario: Switching the forecast on

- **WHEN** the LLM changes the course `WMC` of `4BHIF` to use the forecast
- **THEN** the course uses it, and its stored entries are unchanged
