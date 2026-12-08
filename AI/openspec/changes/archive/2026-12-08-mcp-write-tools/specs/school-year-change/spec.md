## MODIFIED Requirements

### Requirement: Closing a school year makes it read-only

An admin SHALL be able to close a school year once its end date has passed and it is not the current year, after a confirmation that states the year cannot be changed afterwards. A teacher who is not an admin SHALL NOT be able to close a school year: the close control SHALL NOT be shown to them, and the close route SHALL refuse them with `403`. A closed year's classes, rosters, courses, gradebook columns, results, overrides, tests, sittings, attempts and teachers' notes on participants SHALL remain readable by teachers and by the students they belong to, and SHALL no longer be changed by anyone, through any route. A closed year SHALL NOT be reopened.

#### Scenario: Editing a closed year

- **WHEN** a teacher tries to add an entry to a course of a closed school year
- **THEN** it is refused with a message that the school year is closed, and nothing is written

#### Scenario: Closing too early

- **WHEN** an admin tries to close a school year whose end date has not passed, or the current school year
- **THEN** it is refused

#### Scenario: A teacher who is no admin

- **WHEN** a teacher who is not an admin opens the school years page, or calls the close route for a year that could be closed
- **THEN** the page shows no close control, the route answers `403`, and the year stays open

#### Scenario: Reading a closed year

- **WHEN** a teacher opens the gradebook of a course in a closed school year
- **THEN** it shows every result and proposal as before, with every write control disabled

#### Scenario: A teacher note in a closed year

- **WHEN** a teacher opens the live view of a sitting in a closed school year
- **THEN** the participants' teacher notes are shown, the note fields are disabled, and a write to a note is refused with the message that the school year is closed
