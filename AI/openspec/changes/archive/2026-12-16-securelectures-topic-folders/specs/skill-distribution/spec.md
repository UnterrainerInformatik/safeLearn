## MODIFIED Requirements

### Requirement: Core skills follow the instance's conventions

A core skill that writes or looks for teaching material SHALL read the instance's conventions first and SHALL use the places and names they state. Where they say nothing, or where no server is connected, the skill SHALL use its own default folder and names. Before writing, the skill SHALL name the full target path to the teacher. A skill's check and build scripts SHALL NOT refuse a file for its name or its folder.

#### Scenario: An exercise on secureLectures

- **WHEN** a teacher asks for an exercise for the fourth JPA unit of the 4th year
- **THEN** the skill writes it as `TOPICS/WMC 4/(04) JPA/(04) <Title> (EXE).md`, with the topic folder as it is named in the share

#### Scenario: Building on the unit's deck

- **WHEN** a teacher asks for a handout of the second JPA unit on secureLectures
- **THEN** the skill reads the presentations and the exercises with position 02 from the JPA folder of `TOPICS/WMC 4/`

#### Scenario: No conventions

- **WHEN** the same exercise is asked for on an instance without conventions
- **THEN** the skill writes it into its default folder with its default name

#### Scenario: Checking a file with the instance's name

- **WHEN** a skill's check script runs on a file named by the conventions
- **THEN** it reports problems of the content only
