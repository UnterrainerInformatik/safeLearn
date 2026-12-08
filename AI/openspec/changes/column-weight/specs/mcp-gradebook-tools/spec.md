## ADDED Requirements

### Requirement: The LLM can set a column's weight

The tools that create a column and change a column's settings SHALL take an optional `weight`, a whole percentage from 0 to 200, with the sheet's rules: a new column without a weight SHALL weigh 100 %; a weight that is not a whole number from 0 to 200 SHALL be refused with `400` naming the weight, and nothing SHALL change; a project's `+`/`−` column SHALL refuse a weight with `400`; the computed column of an offline test on paper SHALL accept a weight although its other settings are refused with `409`; an online test's column, named by the id the gradebook lists for it (`test-<id>`), SHALL accept a weight and refuse every other setting with `409`. Every column the tools return SHALL include its weight.

#### Scenario: Devaluing a homework

- **WHEN** the LLM changes the weight of a homework column to 90
- **THEN** the column reports weight 90 and the sheet shows 90 in the weight row below it

#### Scenario: Creating a column with a weight

- **WHEN** the LLM creates a short-test column with weight 50
- **THEN** the column counts half as much as a short-test column at 100 % in every student's short-test category

#### Scenario: A weight out of range

- **WHEN** the LLM sets a column's weight to 300
- **THEN** the call is refused with `400` naming the weight, and the column keeps its weight

#### Scenario: A paper test's column

- **WHEN** the LLM sets the weight of a column computed from an offline test on paper to 80
- **THEN** the column reports weight 80, while a change of its maximum in the same column is still refused with `409`

#### Scenario: An online test's column

- **WHEN** the LLM sets the weight of the column `test-12` to 50
- **THEN** the column reports weight 50 and the online test counts half in every student's online-test category
- **AND** renaming the column `test-12` in the same tool is refused with `409`
