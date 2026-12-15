## ADDED Requirements

### Requirement: The instance states its conventions for material

An instance SHALL be able to state in one text, kept with its skill extensions, where its teaching material lies, how files are named, and how its question pool is laid out. A read-only tool SHALL return that text as it currently is, so an edit is visible on the next call without a restart. An instance without such a text SHALL answer that it has none and that the skills' defaults apply. The text SHALL never be offered as a skill, and SHALL be available only to the callers the endpoint admits.

#### Scenario: secureLectures

- **WHEN** a teacher's client asks htl.dev for the conventions
- **THEN** it receives the text naming the `TOPICS/` layout, the kinds and the question pool's layout

#### Scenario: An instance without conventions

- **WHEN** a client asks an instance that states none
- **THEN** the answer says so and names the skills' defaults as valid, and the call is not an error

#### Scenario: An edit in the share

- **WHEN** the conventions are edited and a client asks again
- **THEN** it receives the edited text

### Requirement: Core skills follow the instance's conventions

A core skill that writes or looks for teaching material SHALL read the instance's conventions first and SHALL use the places and names they state. Where they say nothing, or where no server is connected, the skill SHALL use its own default folder and names. Before writing, the skill SHALL name the full target path to the teacher. A skill's check and build scripts SHALL NOT refuse a file for its name or its folder.

#### Scenario: An exercise on secureLectures

- **WHEN** a teacher asks for an exercise for the fourth JPA unit of the 4th year
- **THEN** the skill writes it as `TOPICS/WMC 4/JPA (04) <Title> (EXE).md`

#### Scenario: Building on the unit's deck

- **WHEN** a teacher asks for a handout of `JPA (02)` on secureLectures
- **THEN** the skill reads the presentations and the exercises of `JPA (02)` from `TOPICS/WMC 4/`

#### Scenario: No conventions

- **WHEN** the same exercise is asked for on an instance without conventions
- **THEN** the skill writes it into its default folder with its default name

#### Scenario: Checking a file with the instance's name

- **WHEN** a skill's check script runs on a file named by the conventions
- **THEN** it reports problems of the content only

### Requirement: Questions are generated per teaching unit

Where the conventions lay the question pool out by teaching unit, the skill for online test questions SHALL write its questions for a unit from all of that unit's material and SHALL place them in the unit's existing category. It SHALL write 4 questions per unit unless told otherwise, and for a unit that already has questions only as many as are missing, none of them repeating an existing one. Asked for several units, it SHALL write one set per unit.

#### Scenario: A whole topic

- **WHEN** a teacher asks for questions on `JPA (04)` and `JPA (05)`, both without questions
- **THEN** the file holds 4 questions in each of the two units' categories and passes the import's check without a new category

#### Scenario: A unit with two questions

- **WHEN** the unit already has two questions
- **THEN** the skill writes two more on points the existing ones do not cover
