## MODIFIED Requirements

### Requirement: A student reaches their own tests and results from every page

While the module is active, the instance's top bar SHALL carry, on every page, one **Exams** button for a session not acting as a teacher. It SHALL open the student's own page `/exam/my`, which shows the open tests, online and offline, above the student's results, and between them the running projects of the student's courses (`project-handout`) under a heading of their own, each with its name, its due date and a link to the student's handout, under a heading that names tests without restricting them to online tests. The button SHALL be marked (violet) while a test is open for the session, and SHALL NOT be marked for a running project alone, and the page SHALL keep that mark current while it is visible. The former addresses `/exam/my/tests` and `/exam/results` SHALL redirect to `/exam/my`. A teacher in student view SHALL get the button, as a student would, and SHALL not get the button to the module's home. A session acting as a teacher SHALL not get it. Without the module the button does not exist.

#### Scenario: A student on a lecture page

- **WHEN** a student opens any content page of an instance with the module active
- **THEN** the top bar carries the Exams button, which leads to `/exam/my`

#### Scenario: A test is open

- **WHEN** a sitting of a test is open for the student's session
- **THEN** the Exams button is marked violet

#### Scenario: An offline sitting on the student's page

- **WHEN** an offline sitting is open for a present German-speaking student and they open `/exam/my`
- **THEN** the sitting is listed under `Offene Tests`, not `Offene Online-Tests`

#### Scenario: An old address

- **WHEN** a student opens `/exam/results` or `/exam/my/tests`
- **THEN** they are redirected to `/exam/my`

#### Scenario: A teacher

- **WHEN** a teacher in teacher view opens the same page
- **THEN** the top bar carries the button to the module's home and not the Exams button

#### Scenario: A running project

- **WHEN** a German-speaking student's course runs the project `Webshop` with them in group 2, no test is open, and they open `/exam/my`
- **THEN** the page lists `Webshop` under a heading for projects, with its due date and a link to handout 2, and the Exams button is not marked violet
