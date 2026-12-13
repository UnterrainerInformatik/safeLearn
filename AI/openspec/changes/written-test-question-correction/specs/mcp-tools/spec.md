## MODIFIED Requirements

### Requirement: Tests and sittings can be listed, created and run

Tools SHALL list the caller's courses and their tests, create a test in a course from pool questions or handout files as the browser allows, create a sitting for a test, start, extend and end it, and read its live state (participants, states, time left). Reading a test SHALL report, per question, its versions with their treatment, weight and number of attempts, and whether its pool question has a correction not yet taken over. A tool SHALL take over a correction into a written test, with the earlier version's treatment and the weights, and set an earlier version's treatment and weight afterwards (`written-test-correction`), as the browser allows.

#### Scenario: Prepare and start a test

- **WHEN** the LLM creates a test for a course, adds a sitting for today, and starts it
- **THEN** the test, the sitting and its start appear in the browser exactly as if made there

#### Scenario: Take over a correction for the make-up

- **WHEN** the LLM reads a written test, finds a question marked as corrected in the pool, and takes over the correction counting the earlier version as correct
- **THEN** the test page shows the new version and the earlier one with the treatment "as correct", and the results of the first sitting are graded again
