# mcp-tools Specification

## Purpose

Defines the first set of MCP tools a signed-in teacher's LLM uses to read the instance's material and to work with the question pool, tests, sittings and results, each one a thin adapter over what the browser already offers.

## Requirements

### Requirement: Every tool goes through the same checks as its browser route

Each tool SHALL act through the same service and checks as the browser route that does the same thing, with the caller's roles, and SHALL produce the same effects (records, live updates, recorded author). A tool SHALL NOT offer an action that no browser route offers.

#### Scenario: A sitting started through MCP

- **WHEN** a teacher's LLM starts a sitting through MCP
- **THEN** the live view and the students' pages react as if the teacher had pressed start, and the start is recorded under that teacher

### Requirement: A refused or invalid call is a tool error, not a broken session

A call the browser route would answer with `400`, `403`, `404` or `409` SHALL return a tool result marked as an error, with the message and one `field: message` line per invalid field. Nothing SHALL change and the session SHALL stay usable.

#### Scenario: Starting a sitting that is already over

- **WHEN** the LLM asks to start a sitting that has ended
- **THEN** it receives an error result naming the reason and can continue with other calls

### Requirement: The corpus can be read and searched, never written

Tools SHALL list the folders and Markdown files the caller may see, return a file's source as the caller may see it, and search the corpus with the instance's search. No tool SHALL create, change, move or delete a file of the corpus. Content the caller may not see SHALL be absent from every result, as in the browser.

#### Scenario: Reading a deck to improve it

- **WHEN** the LLM reads a presentation file the teacher may see
- **THEN** it receives the Markdown source, and the teacher's client writes any correction into the local copy

#### Scenario: A hidden block

- **WHEN** a file holds a block restricted to a role the caller lacks
- **THEN** the returned source does not contain that block

### Requirement: Questions are imported through the import's own check

Tools SHALL return the import format description with the pool's categories filled in, check a question file and return every problem with its line, and import a clean file. An import SHALL be all or nothing and SHALL mark its questions as not reviewed, as the browser import does.

#### Scenario: A file with an error

- **WHEN** the LLM sends a file with a question lacking its English text
- **THEN** the check names that line and the pool is unchanged

#### Scenario: A clean import

- **WHEN** the LLM imports a clean file
- **THEN** its questions are in the pool, marked not reviewed, and the result names the import so it can be taken back in the browser

### Requirement: Tests and sittings can be listed, created and run

Tools SHALL list the caller's courses and their tests, create a test in a course from pool questions or handout files as the browser allows, create a sitting for a test, start, extend and end it, and read its live state (participants, states, time left). Reading a test SHALL report, per question, its versions with their treatment, weight and number of attempts, and whether its pool question has a correction not yet taken over. A tool SHALL take over a correction into a written test, with the earlier version's treatment and the weights, and set an earlier version's treatment and weight afterwards (`written-test-correction`), as the browser allows.

#### Scenario: Prepare and start a test

- **WHEN** the LLM creates a test for a course, adds a sitting for today, and starts it
- **THEN** the test, the sitting and its start appear in the browser exactly as if made there

#### Scenario: Take over a correction for the make-up

- **WHEN** the LLM reads a written test, finds a question marked as corrected in the pool, and takes over the correction counting the earlier version as correct
- **THEN** the test page shows the new version and the earlier one with the treatment "as correct", and the results of the first sitting are graded again

### Requirement: Results can be read for evaluation

Tools SHALL return a sitting's or test's results per participant and per question, and a course's gradebook for a semester, as the course's teacher sees them in the browser. Reading results SHALL change nothing.

#### Scenario: Evaluate a finished test

- **WHEN** the LLM asks for the results of a test after its sitting ended
- **THEN** it receives every participant's points and each question's share of correct answers

### Requirement: Tools say whether they change data

Each tool SHALL carry the MCP annotations that tell the client whether it only reads or changes data, and whether a change is destructive, so a client can ask before a change.

#### Scenario: The client asks before ending a sitting

- **WHEN** a client that confirms destructive tools is about to end a sitting
- **THEN** the tool's annotations mark it as changing data, and the client asks the teacher first

### Requirement: The gradebook result carries the course's scale

The gradebook a tool returns for a course SHALL include that course's grading scale as thresholds per grade, so an LLM can compute and check grades on the scale in force.

#### Scenario: Reading the gradebook

- **WHEN** the LLM reads the gradebook of a course whose scale is 87/74/62/50
- **THEN** the result holds those four thresholds with their grades

### Requirement: An admin tool refuses a teacher who is not an admin

A tool whose browser route is an admin's SHALL refuse a caller who does not act as an admin with a `403` tool error, and SHALL change nothing.

#### Scenario: A teacher creates a class

- **WHEN** a teacher who is not an admin calls a tool that creates a class
- **THEN** the call is refused with `403` and no class exists

### Requirement: The unresolved references can be read

A read-only tool SHALL return what the References page shows (`corpus-references`): the ambiguous and the dead wiki links with the page each stands on and, for an ambiguous one, the paths it could mean, for a dead one the pages that resemble it; and, where the exam module is on, the stored handout paths that do not resolve, with what each belongs to and the paths proposed as corrections. It SHALL return only what the calling teacher would see on the page. It SHALL NOT change anything.

#### Scenario: After adding a file

- **WHEN** an LLM has written a page whose file name already existed and calls the tool once the instance has picked the file up
- **THEN** the answer lists every link that became ambiguous, with its page and both paths

#### Scenario: Nothing is unresolved

- **WHEN** every link and every stored path resolves
- **THEN** the answer says so with empty lists, and the call is not an error

#### Scenario: Without the exam module

- **WHEN** the tool is called on an instance whose exam module is off
- **THEN** the answer carries the wiki links only

### Requirement: A stored handout path can be corrected

Where the exam module is on, a tool that changes data SHALL store one of the proposed pages in place of a stored handout path that names no page, with the rights, the conditions and the refusals of the References page's correction (`corpus-references`).

#### Scenario: A moved project handout

- **WHEN** a teacher has agreed and the LLM calls the tool with an entry of the unresolved stored paths and its only proposed page
- **THEN** the project's handout resolves, and the entry is gone from the next answer

#### Scenario: Another teacher's class

- **WHEN** the record belongs to a class the calling teacher may not open
- **THEN** the call is refused as for a record that does not exist
