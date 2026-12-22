## ADDED Requirements

### Requirement: An offline test is named by its handout over the tools

The tool that creates a test SHALL create an offline test without a name when a handout is given, and the test's name SHALL then follow its handouts (`offline-test`, "An offline test's name follows its handouts unless typed"); without a name and without a handout the call SHALL be refused as in the browser. The tool that changes a test SHALL take an empty name of an offline test with a handout as "follow the handouts" and a name given as typed, and SHALL rename a following test when it changes the test's handouts. Every offline test the tools return SHALL say whether its name follows its handouts. The tools' descriptions SHALL say so.

#### Scenario: Creating an offline test from its handout

- **WHEN** the LLM creates an offline test with `handoutA` `TOPICS/4/(02) CDI/(03) Langtest 1 (TEST).md` and no name
- **THEN** the test is named `Langtest 1`, and the answer says that its name follows the handout

#### Scenario: Naming it

- **WHEN** the LLM changes the name of that test to `LT 1`
- **THEN** the test is `LT 1` and no longer follows its handout

#### Scenario: No name and no handout

- **WHEN** the LLM creates an offline test with neither a name nor a handout
- **THEN** the call is refused and no test is created
