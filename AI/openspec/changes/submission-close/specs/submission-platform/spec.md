## ADDED Requirements

### Requirement: The submission window closes and opens with the column

On a platform that declares the close capability, an assignment SHALL be open or closed. Closed SHALL mean only that no student can newly accept it. Students who accepted SHALL keep seeing it and keep their access to their repositories, and the platform SHALL mark their later pushes late as it does after a due date. For Classroom 50, closing SHALL set the assignment's `closed` flag and nothing else. It SHALL never set `locked` and SHALL never change a repository's permissions. The server SHALL change the window only on these events:
- **A project ends**: its assignment closes.
- **A project starts, again or for the first time**: its assignment opens.
- **The date of a homework or offline test has passed**, i.e. the column's date is before today in the instance's time zone: its assignment closes once for that date, also when the server was not running at midnight.
- **The date of a homework or offline test moves to today or later**: if the server had closed the assignment, it opens.

A project's date SHALL NOT close its assignment. A window change SHALL be written within ten minutes of the event. A column of a closed school year SHALL NOT change its window. An assignment that is created after its column's date has passed SHALL be created closed.

#### Scenario: A homework's date passes

- **WHEN** the homework "hw-3" dated 2027-01-20 has an assignment, and it is 2027-01-21 00:05 in the instance's time zone
- **THEN** by 00:15 the assignment `hw-3` in Classroom 50 has `closed: true`, `locked` is unchanged, and every student who accepted can still push to their repository

#### Scenario: Ending and restarting a project

- **WHEN** the teacher ends the project "Web Shop" and later starts it again
- **THEN** the assignment is closed after the end and open again after the restart

#### Scenario: A running project past its date

- **WHEN** the project "Web Shop" is dated 2027-01-20 and is still running on 2027-01-25
- **THEN** its assignment is open

#### Scenario: Moving the date

- **WHEN** the server closed the homework "hw-3" after its date passed, and the teacher moves its date to next week
- **THEN** the assignment is open again

#### Scenario: The server was down at midnight

- **WHEN** the server was stopped from 2027-01-20 22:00 until 2027-01-21 07:00, and homework "hw-3" is dated 2027-01-20
- **THEN** its assignment is closed within ten minutes of the restart

### Requirement: A teacher closes and opens the window by hand

The column's dialog and the project's or offline test's page SHALL show whether the assignment is open or closed, since when, and whether the server or a teacher closed it. They SHALL say that students who accepted can still push and that later pushes are marked late. They SHALL offer to close or open the assignment. A teacher's choice SHALL hold until the next event that would change the window. A teacher's close SHALL NOT be opened by a date change, and a teacher's opening after a homework's or offline test's date SHALL NOT be closed again for that date. Closing and opening SHALL be allowed only to a session acting as a teacher of the course, under the rules of "Only teachers of the course act on assignments".

#### Scenario: Letting one late student accept

- **WHEN** the server closed homework "hw-3" after its date passed, and the teacher opens it so a student who was ill can accept
- **THEN** the assignment stays open on the following days until the teacher closes it or the date changes

#### Scenario: A teacher's close survives a redate

- **WHEN** the teacher closed homework "hw-3" by hand and then moves its date to next week
- **THEN** the assignment stays closed

### Requirement: Window changes never block the module

Ending and starting a project, redating a column and the teacher's switch SHALL succeed whatever the platform answers. A window change the platform refused or did not answer SHALL mark the assignment as out of date, with the reason and the retry of "Platform failures never block the module". The retry SHALL write the window state safeLearn holds. A concurrent change to the classroom's files by someone else SHALL NOT be lost, and a window change SHALL leave every other setting of the assignment as it is.

#### Scenario: GitHub unreachable at the end

- **WHEN** GitHub cannot be reached while the teacher ends the project "Web Shop"
- **THEN** the project is ended, its page shows the assignment as out of date with the reason, and the retry closes it once GitHub answers

#### Scenario: Autograding set in Classroom 50

- **WHEN** the teacher turned on autograding for "hw-3" in Classroom 50, and the server closes it
- **THEN** autograding is still on

## MODIFIED Requirements

### Requirement: MCP tools carry the assignment

With a platform configured, MCP `create_test` for an offline test SHALL accept the assignment option, which defaults to on in a bound course, and a template. Reading a test or a project SHALL return its assignment's state, slug, accept link, and whether it is closed, since when and by whom, or none. A tool SHALL offer to create the missing assignment of an existing column, or to retry a failed one. A tool SHALL close or open a column's assignment as the teacher's switch does. Every tool SHALL act with the browser's checks and refusals. Without a platform, these arguments SHALL be refused as unknown, and these results SHALL be absent. Without the close capability, the window fields and the closing tool SHALL be absent.

#### Scenario: An offline test over MCP

- **WHEN** the LLM creates an offline test in a bound course without naming the option
- **THEN** the test and its assignment are created, and the result carries the accept link

#### Scenario: Closing over MCP

- **WHEN** the LLM closes the assignment of homework "hw-3" for a teacher of its course
- **THEN** the assignment is closed as by the teacher's switch, and reading the homework returns it as closed by that teacher
