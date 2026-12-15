# mcp-pool-tools Specification

## Purpose

Lets a teacher's LLM read and edit the question pool, compose, change, copy and delete tests, and change sittings over MCP, with the browser's rules and rights.

## Requirements

### Requirement: The pool can be read

Tools SHALL list questions (id, title, type, category, points, reviewed, retired) filtered by category, text, type, retired and not reviewed, in the order of the category tree as the browser lists them, return one question with the editor's fields (texts as the stored HTML, answers with their correctness, its version), list the imports, and return a test's preview as text. They SHALL show only what the browser shows the caller.

#### Scenario: Reading a question back

- **WHEN** the LLM reads a question and saves it unchanged through the update tool
- **THEN** the question is unchanged except for its version

#### Scenario: Saved in between

- **WHEN** the LLM saves a question with a version someone else's save has already replaced
- **THEN** the call is refused with `409` and the other save stays

#### Scenario: Listing a topic with several units

- **WHEN** the LLM lists the questions of a topic holding several units
- **THEN** they arrive unit by unit in the tree's order

### Requirement: Questions and categories can be edited

Tools SHALL update one question from the editor's fields, as the editor saves it (the stored version named, fields left out kept, a test not yet begun brought up to it), set retired, reviewed or category for a list of questions all or nothing, create, rename and delete categories, delete a question, and take back an import, each with the browser's checks. Deleting a question and taking back an import SHALL be marked destructive.

#### Scenario: An invalid question

- **WHEN** the LLM updates a question without its English text
- **THEN** the call is refused naming the field and the question is unchanged

### Requirement: Tests can be changed, copied and deleted

Tools SHALL change a test's name and question order, copy a test into a course the caller sees, set a test's handout variables, delete a test, and discard a test with its attempts after the caller states the number of attempts, each with the browser's checks and rights. Changing the questions of a written test SHALL be refused with `409`. Deleting and discarding SHALL be marked destructive.

#### Scenario: A written test

- **WHEN** the LLM changes the questions of a test students have written
- **THEN** the call is refused with `409`

#### Scenario: Copy into another teacher's course

- **WHEN** the LLM copies a test into a course of a class the teacher is not entered in
- **THEN** the call is refused as not found

#### Scenario: Discard with the wrong count

- **WHEN** the LLM discards a test stating 3 attempts while it has 5
- **THEN** the call is refused and nothing is discarded

### Requirement: Sittings can be changed, rescheduled and deleted

Tools SHALL change a sitting's times, duration and participants, delete a sitting, and reschedule it with the browser's rules: rescheduling a sitting with attempts SHALL be an admin's. Deleting and rescheduling SHALL be marked destructive, and their effects SHALL reach the live views as from the browser.

#### Scenario: Rescheduling with attempts

- **WHEN** a teacher who is not an admin reschedules a sitting that has attempts
- **THEN** the call is refused with `403`
