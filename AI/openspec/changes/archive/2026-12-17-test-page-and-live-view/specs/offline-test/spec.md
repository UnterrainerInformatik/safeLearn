## ADDED Requirements

### Requirement: An offline test's page has the head and sittings table of every test

An offline test's page SHALL open with the same head as an online test's page (`online-test`, "A test's page opens with its state and its actions"):
- the state mark at the title: draft without a sitting, planned while no sitting has been started, running while one is started and not over, written once one is over and none runs;
- one line with the course, the kind, the duration and the gradebook category;
- one line of actions, with Evaluation while the test has a column;
- a menu with Rename, Copy to a course, Discard test… and Delete test… as each is allowed.

The release of its results SHALL stay in view below the head. The name SHALL be changed through Rename, and the duration SHALL stay a field of the page while no sitting has started.

Its sittings SHALL be listed as a table with the columns of an online test's sittings. Who SHALL also name the absent participants of a started sitting. The actions SHALL be Start while the sitting is planned, the attendance view, Change before its start, and Delete while it is planned or over. The make-up row of an online test SHALL NOT apply: an offline make-up stays offered, never required.

#### Scenario: A started offline test

- **WHEN** a teacher opens an offline test whose only sitting was started and is over, with two students absent
- **THEN** the title shows the mark "written", and the table shows the sitting with its time, duration, the whole class with the two absent named, its state, and the attendance view and Delete

#### Scenario: Planned and not started

- **WHEN** a teacher opens an offline test whose only sitting is planned for tomorrow
- **THEN** the title shows the mark "planned", and the sitting's row offers Start, the attendance view, Change and Delete
