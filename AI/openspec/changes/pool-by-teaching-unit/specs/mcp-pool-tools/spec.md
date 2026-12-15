## MODIFIED Requirements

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
