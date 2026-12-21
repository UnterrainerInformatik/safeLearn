## MODIFIED Requirements

### Requirement: Creating a project, offline test or homework creates its assignment

In a bound course, the creation dialog of a project, an offline test and a homework SHALL offer to create the assignment on the platform, ticked by default, with an optional template repository written `<owner>/<repo>`. For a project on a platform with the teams capability, the dialog SHALL also offer the kind of assignment (`submission-groups`), individual by default. When ticked, the server SHALL create the assignment right after the column. An individual assignment SHALL be individual, visible to students by its link only and not listed, with the column's name as its display name, its due date as given below, and the template if one was given. The due date SHALL be 23:59 in the instance's time zone: of the column's date for an offline test, and of the day before the column's date for a homework and a project. A template SHALL be refused unless it exists and is marked as a template repository. A column created without an assignment, or in a course bound later, SHALL offer a button to create it on the column's dialog and on the test's or project's page. A column SHALL have at most one assignment, except a project with one assignment per group, which SHALL have at most one per handout.

#### Scenario: A project with an assignment

- **WHEN** a teacher creates the project "Web Shop" dated 2027-01-20 in a course bound to `2627-WMC` / `4ahif`, leaving the option ticked and the kind individual
- **THEN** the classroom `4ahif` in `2627-WMC` has an assignment named "Web Shop" due 2027-01-19 23:59, not listed for students, and the project page shows its accept link

#### Scenario: An offline test with an assignment

- **WHEN** a teacher creates the offline test "SA 2" dated 2027-01-20 in a bound course with the option ticked
- **THEN** its assignment is due 2027-01-20 23:59

#### Scenario: Created later

- **WHEN** a homework was created before its course was bound, and the teacher presses "Create assignment" in the homework's dialog
- **THEN** the assignment is created as on creation, and the dialog shows its link

#### Scenario: Not a template

- **WHEN** the teacher names `htl-leonding/webshop-start` as template and that repository is not marked as a template
- **THEN** the column is created without an assignment, and the dialog shows that the template was refused and why

### Requirement: The assignment follows the column's name and date

While a column has an assignment, every change of the column's name or date SHALL update the assignment's display name and due date on the platform, with the due date as "Creating a project, offline test or homework creates its assignment" gives it. Changes the platform holds that this capability does not manage, made in the platform's own interface, SHALL be kept. A failed update SHALL leave the column changed and mark the assignment as out of date, with the reason and a retry button.

#### Scenario: The due date moves

- **WHEN** the teacher moves the project's date from 2027-01-20 to 2027-01-27
- **THEN** the assignment's due date becomes 2027-01-26 23:59

#### Scenario: A setting made in Classroom 50

- **WHEN** the teacher turned on autograding for the assignment in Classroom 50, and then renames the project in safeLearn
- **THEN** the assignment has the new name and autograding is still on

### Requirement: The submission window closes and opens with the column

On a platform that declares the close capability, an assignment SHALL be open or closed. Closed SHALL mean only that no student can newly accept it. Students who accepted SHALL keep seeing it and keep their access to their repositories, and the platform SHALL mark their later pushes late as it does after a due date. For Classroom 50, closing SHALL set the assignment's `closed` flag and nothing else. It SHALL never set `locked` and SHALL never change a repository's permissions.

The window of a homework or project SHALL be the days from its hand-out day to the day before its due date, both included, in the instance's time zone. Its due date SHALL be the column's date. Its hand-out day SHALL be the one `lesson-log-tasks` gives it: for a homework the visible-from day of its handout (`homework-handout`), for a project the day of its first start, and before its first start its planned start (`project-handout`). A homework without a handout and a project with neither a start nor a planned start SHALL have no hand-out day, and their window SHALL begin at their creation. A window whose due date is not after its hand-out day SHALL be empty.

The server SHALL change the window only on these events:
- **A hand-out day begins** (00:00 of that day), while today is before the due date: the assignment opens, once for that hand-out day, unless a teacher closed it.
- **The last day of a homework's or project's window has passed**, i.e. its due date is today or earlier: its assignment closes, once for that due date.
- **The date of an offline test has passed**, i.e. the column's date is before today: its assignment closes, once for that date.
- **A homework's or project's hand-out day or due date changes**, by whatever way (the column's dialog, the handout's visible-from date, the planned start, the lesson log, a tool): if today is inside the new window, an assignment the server had closed opens; if today is outside it, an assignment the server had opened or that no one had closed closes. A teacher's close SHALL stay. A teacher's opening SHALL stay until the next hand-out day or due date that is reached after the change.
- **The date of an offline test moves to today or later**: if the server had closed the assignment, it opens.
- **A project ends**: its assignment closes.
- **A project starts, again or for the first time**: its assignment opens. A start on a day after the window has ended SHALL count as the opening for that due date, so the date SHALL NOT close it again until the due date changes.

A window change SHALL be written within ten minutes of the event, also when the server was not running when the event happened. A column of a closed school year SHALL NOT change its window. An assignment SHALL be created in the state its window gives it on the day of creation: closed before its hand-out day and after its window has ended, closed for an offline test whose date has passed, otherwise open.

#### Scenario: A homework handed out next Monday

- **WHEN** on Thursday 2027-01-07 a teacher creates homework "hw-3" with an assignment, its handout visible from Monday 2027-01-11, due 2027-01-25
- **THEN** its assignment is created closed, by 00:10 on 2027-01-11 it is open, and it stays open through 2027-01-24

#### Scenario: A homework's date passes

- **WHEN** the homework "hw-3" is due 2027-01-25 and has an open assignment, and it is 2027-01-25 00:05 in the instance's time zone
- **THEN** by 00:15 the assignment `hw-3` in Classroom 50 has `closed: true`, `locked` is unchanged, and every student who accepted can still push to their repository

#### Scenario: A homework without a handout

- **WHEN** a teacher creates homework "hw-4" due 2027-02-01 with an assignment and no handout on 2027-01-20
- **THEN** its assignment is open at once and closes at the end of 2027-01-31

#### Scenario: A project with a planned start

- **WHEN** the project "Web Shop" with an assignment has the planned start 2027-01-11 and is dated 2027-01-29, and has not started
- **THEN** its assignment is closed before 2027-01-11, open from 2027-01-11 through 2027-01-28, and closed from 2027-01-29 on

#### Scenario: A running project past its date

- **WHEN** the project "Web Shop" dated 2027-01-29 is still running on 2027-01-29
- **THEN** its assignment is closed, and the project keeps running

#### Scenario: Ending and restarting a project

- **WHEN** the teacher ends the project "Web Shop" on 2027-01-20 and starts it again on 2027-01-22, with its date 2027-01-29
- **THEN** the assignment is closed after the end, open again after the restart, and closed at the end of 2027-01-28

#### Scenario: Restarting a project after its date

- **WHEN** the project "Web Shop" dated 2027-01-29 is started again on 2027-02-02
- **THEN** its assignment is open and stays open until the project ends or its date changes

#### Scenario: Moving the hand-out day later

- **WHEN** the assignment of homework "hw-3" is open because its handout became visible on 2027-01-11, and on 2027-01-12 the teacher moves the visible-from date to 2027-01-18
- **THEN** the assignment closes and opens again on 2027-01-18

#### Scenario: Moving the date

- **WHEN** the server closed the homework "hw-3" after its window ended, and the teacher moves its date to next week
- **THEN** the assignment is open again

#### Scenario: An empty window

- **WHEN** a homework's handout is visible from 2027-01-25 and the homework is due 2027-01-25
- **THEN** its assignment stays closed unless a teacher opens it

#### Scenario: An offline test's date passes

- **WHEN** the offline test "SA 2" dated 2027-01-20 has an open assignment, and it is 2027-01-21 00:05
- **THEN** by 00:15 its assignment is closed

#### Scenario: The server was down at midnight

- **WHEN** the server was stopped from 2027-01-24 22:00 until 2027-01-25 07:00, and homework "hw-3" is due 2027-01-25
- **THEN** its assignment is closed within ten minutes of the restart

### Requirement: A teacher closes and opens the window by hand

The column's dialog and the project's or offline test's page SHALL show whether the assignment is open or closed, since when, and whether the server or a teacher closed it. They SHALL say that students who accepted can still push and that later pushes are marked late. They SHALL offer to close or open the assignment. A teacher's choice SHALL hold until the next event that would change the window. A teacher's close SHALL NOT be opened by a hand-out day or a date change; only a project's start SHALL open it. A teacher's opening after a window has ended SHALL NOT be closed again for that due date, and a teacher's opening before a hand-out day SHALL stay open until the window ends. Closing and opening SHALL be allowed only to a session acting as a teacher of the course, under the rules of "Only teachers of the course act on assignments".

#### Scenario: Letting one late student accept

- **WHEN** the server closed homework "hw-3" after its window ended, and the teacher opens it so a student who was ill can accept
- **THEN** the assignment stays open on the following days until the teacher closes it or a date changes

#### Scenario: A teacher's close survives a redate

- **WHEN** the teacher closed homework "hw-3" by hand and then moves its date to next week
- **THEN** the assignment stays closed

#### Scenario: A teacher's close survives the hand-out day

- **WHEN** the teacher closed homework "hw-3" by hand before its handout's visible-from day
- **THEN** the assignment stays closed on and after that day

#### Scenario: Opening early

- **WHEN** the teacher opens homework "hw-3" on 2027-01-08, three days before its hand-out day 2027-01-11, with its due date 2027-01-25
- **THEN** the assignment stays open and closes at the end of 2027-01-24

## ADDED Requirements

### Requirement: The window is shown where its dates are set

On a platform that declares the close capability, wherever a teacher sets the hand-out day or the due date of a homework or project with an assignment, or one that will get an assignment, the page SHALL show the window as its first and last day in the reader's locale (`locale-formats`). This covers the creation dialog and the column's dialog of a homework, the project's page and its planned start. Without a hand-out day it SHALL say that the window begins at creation. For an empty window it SHALL warn that the assignment stays closed until a teacher opens it. An empty window SHALL NOT refuse the change. Reading a homework or a project through MCP SHALL return the window's first and last day, or that it is empty.

#### Scenario: The dialog shows the window

- **WHEN** a teacher sets the visible-from date of homework "hw-3" to 2027-01-11 and its date to 2027-01-25
- **THEN** the dialog shows the window as 11.01.2027 to 24.01.2027

#### Scenario: Warning for an empty window

- **WHEN** a teacher sets a homework's visible-from date to its due date
- **THEN** the dialog warns that the assignment stays closed, and saving is allowed

#### Scenario: An offline test

- **WHEN** a teacher opens the dialog of an offline test with an assignment
- **THEN** it shows no window line
