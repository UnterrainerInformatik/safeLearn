## ADDED Requirements

### Requirement: An offline test's name follows its handouts unless typed

An offline test created or renamed with an empty name while it has a handout SHALL follow its handouts: its name SHALL be the handouts' title, and SHALL change with it whenever a handout is chosen, changed or removed, on the test's page or by a tool. The handouts' title SHALL be the name of the handout page as material names read it (`material-names`), without position and kind; with handouts A and B it SHALL be the leading words both names have in common, without a trailing dash, colon or similar separator, and handout A's name when they have none in common. A title longer than a test's name may be SHALL be cut to that length.

The test's column SHALL carry the same name (`gradebook-sheet`), and every place that shows the test's name SHALL show the following one. A following name SHALL keep its last title when the test's last handout is removed, and SHALL follow again when one is chosen. A name typed by the teacher - in the form for a new test, in Rename on the test's page, or in the column's dialog - SHALL stand and stop following. Rename SHALL accept an empty name for a test with a handout and SHALL make the name follow again; it SHALL then show the following name as the field's placeholder, with the field empty. An empty name SHALL be refused for a test without a handout and for a test with questions (`offline-test-questions`). In the form for a new test, the name field SHALL show the chosen handout's title as its placeholder while it is empty. A copy of a test whose name follows SHALL follow too when it keeps the name, and SHALL count as typed when it is given another. Offline tests that existed before this rule SHALL keep their names and count as typed.

#### Scenario: The handout changes

- **WHEN** the test `Langtest 1` follows its handout and the teacher chooses `(04) Langtest 2 (TEST).md` as handout A instead
- **THEN** the test and its gradebook column are named `Langtest 2`

#### Scenario: Two group handouts

- **WHEN** a following test has the handouts `(03) Langtest 1 A (TEST).md` and `(03) Langtest 1 B (TEST).md`
- **THEN** the test is named `Langtest 1`

#### Scenario: A typed name stays

- **WHEN** the teacher chooses a handout in the form for a new test and also types `LT 1 Nachtermin` as the name
- **THEN** the test is named `LT 1 Nachtermin`, and choosing another handout later leaves the name

#### Scenario: Back to following

- **WHEN** the teacher opens Rename on the page of the test `LT 1 Nachtermin` with the handout `(03) Langtest 1 (TEST).md`, empties the name and saves
- **THEN** the test is named `Langtest 1` and follows its handout from then on

#### Scenario: An empty name without a handout

- **WHEN** the teacher empties the name in Rename on a test without a handout
- **THEN** the rename is refused with a message, and the test keeps its name

#### Scenario: The last handout removed

- **WHEN** the teacher removes the only handout of the following test `Langtest 1`
- **THEN** the test stays `Langtest 1`, and is renamed when a handout is chosen again

#### Scenario: A test from before

- **WHEN** an offline test that existed before this rule gets another handout
- **THEN** its name does not change

## MODIFIED Requirements

### Requirement: A course has offline tests beside its online tests

A teacher SHALL be able to create an offline test for a course, with a name or a handout it takes its name from ("An offline test's name follows its handouts unless typed"), a duration, and whether it counts as a test or as a short test in the gradebook. The form for a new offline test SHALL offer to choose a handout from the corpus tree (`exam-handout`) beside the name field; the test SHALL be created with the chosen handout as its handout A. Creating a test with neither a name nor a handout SHALL be refused. The test's duration SHALL be the duration proposed for its first sitting; each sitting SHALL carry a duration of its own (see "An offline sitting opens only when the teacher starts it"). Changing the test's duration SHALL NOT change the duration of a sitting already planned. The choice SHALL offer only those of the two categories that are in use, weighted above 0 % (`gradebook-sheet`), and SHALL be refused for a category that is not. While neither is in use, the course SHALL offer no new offline test. An offline test SHALL have either handouts or questions from the pool, never both (`offline-test-questions`). An offline test without questions SHALL be schedulable. Its handouts are optional (`exam-handout`). The course's list of tests SHALL show offline and online tests together, each marked by its kind. Nothing of an offline test SHALL be written or answered through the module. Only the questions of an offline test with questions SHALL be graded through it, by a teacher (`offline-test-questions`).

#### Scenario: Creating a long test

- **WHEN** a teacher creates the offline test `POS Langtest 1` for the course 4AHIF POS with 100 minutes, counted as a test
- **THEN** the course's tests list it as an offline test, and it can be scheduled without any question

#### Scenario: A short test on paper

- **WHEN** a teacher creates an offline test counted as a short test and sets no handout
- **THEN** it is created, and a sitting of it can be started

#### Scenario: Short tests not in use

- **WHEN** a course weighs short tests at 0 % and manual tests above 0 %
- **THEN** the form for a new offline test offers only "counts as a test", and a request to create one counted as a short test is refused

#### Scenario: Created from the pool

- **WHEN** a teacher creates an offline test from three pool questions in the question browser
- **THEN** the course's tests list it as an offline test, and it has no handout

#### Scenario: Changing the test's duration after planning

- **WHEN** a teacher changes the duration of an offline test from 100 to 90 minutes while its first sitting is planned with 160 minutes
- **THEN** the sitting keeps its 160 minutes, and a new first sitting would be proposed with 90

#### Scenario: Created from its handout

- **WHEN** a teacher opens the form for a new offline test, chooses the handout `TOPICS/4/(02) CDI/(03) Langtest 1 (TEST).md`, leaves the name empty and creates the test
- **THEN** the test is created with that file as handout A and is named `Langtest 1`, and its page opens

#### Scenario: Neither a name nor a handout

- **WHEN** a teacher submits the form with an empty name and no handout
- **THEN** no test is created, and the form says that a name or a handout is needed
