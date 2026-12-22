# submission-platform Specification

## Purpose

Lets the safeLearn server create a project's, offline test's or homework's assignment on an external submission platform (Classroom 50 first) by itself. The module then hands students the assignment's accept link, so the teacher no longer leaves the module to set it up.

## Requirements

### Requirement: The submission platform is configured once per instance

An instance SHALL have at most one submission platform, named by the operator in the server's configuration together with that platform's credential. For Classroom 50 the credential is a GitHub token. With no platform configured, or with a platform name the server does not know, no control, field, section or tool argument of this capability SHALL be shown or accepted, and every project, offline test and homework SHALL behave as without this capability. The credential SHALL never be shown, logged, written to the database or returned by any route or tool. With a known platform but no credential, or a credential the platform refuses, the server SHALL start, and every platform action SHALL fail with a reason that names the configuration without its value.

#### Scenario: No platform

- **WHEN** the instance has no submission platform configured and a teacher creates a homework
- **THEN** the creation dialog has no assignment option, and `/exam/my` has no homework section

#### Scenario: The token is never shown

- **WHEN** a platform action fails because GitHub answers 401
- **THEN** the shown reason says the instance's Classroom 50 token was refused, and neither the reason nor the server log contains the token

### Requirement: A course is bound to a Classroom 50 classroom

With a platform configured, a teacher of a course SHALL be able to set, change and remove the course's binding: for Classroom 50 an org and a classroom. On saving, the server SHALL check that the classroom exists in the org's `classroom50` repository and can be read with the instance's credential, and SHALL refuse the binding with the platform's reason otherwise. Removing a binding SHALL keep every assignment already created for the course and its link. A course built for a new school year from an earlier one, or copied, SHALL start without a binding. A binding SHALL be read-only in a closed school year.

#### Scenario: Binding 4AHIF's WMC course

- **WHEN** a teacher of 4AHIF's WMC course enters the org `2627-WMC` and the classroom `4ahif`, and that classroom exists
- **THEN** the binding is saved and the course's settings show it

#### Scenario: A misspelt classroom

- **WHEN** the teacher enters the classroom `4ahfi`, which does not exist in `2627-WMC`
- **THEN** the binding is refused with a message that the classroom was not found in that org, and nothing is saved

#### Scenario: The next school year

- **WHEN** the admin builds next year's 5AHIF from 4AHIF with its WMC course
- **THEN** the new WMC course has no binding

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

### Requirement: The slug is derived once and never changes

The assignment's slug SHALL be derived from the column's name: lower case, `ä`, `ö`, `ü` written `ae`, `oe`, `ue`, `ß` written `ss`, other letters with diacritics reduced to their base letter, every run of other characters turned into one `-`, and leading and trailing `-` removed. It SHALL match `^[a-z0-9][a-z0-9-]{1,99}$`, cut so that the whole student repository name `<classroom>-<slug>-<github-user>` stays within GitHub's limits. A name that yields no valid slug SHALL fall back to the column's kind and id. If the slug is already taken in the classroom, case ignored, the server SHALL append `-2`, `-3` and so on. Once created, the slug SHALL NOT change, also when the column is renamed.

#### Scenario: Umlauts and spaces

- **WHEN** the homework "Übung 3: Größen & Einheiten" gets an assignment in a classroom with no such slug
- **THEN** its slug is `uebung-3-groessen-einheiten`

#### Scenario: Taken slug

- **WHEN** the classroom already has `web-shop`, and a project "Web Shop" gets an assignment
- **THEN** its slug is `web-shop-2`

#### Scenario: Renaming the column

- **WHEN** the project "Web Shop" with slug `web-shop` is renamed to "Online Shop"
- **THEN** the assignment's display name becomes "Online Shop" and its slug stays `web-shop`

### Requirement: The assignment follows the column's name and date

While a column has an assignment, every change of the column's name or date SHALL update the assignment's display name and due date on the platform, with the due date as "Creating a project, offline test or homework creates its assignment" gives it. Changes the platform holds that this capability does not manage, made in the platform's own interface, SHALL be kept. A failed update SHALL leave the column changed and mark the assignment as out of date, with the reason and a retry button.

#### Scenario: The due date moves

- **WHEN** the teacher moves the project's date from 2027-01-20 to 2027-01-27
- **THEN** the assignment's due date becomes 2027-01-26 23:59

#### Scenario: A setting made in Classroom 50

- **WHEN** the teacher turned on autograding for the assignment in Classroom 50, and then renames the project in safeLearn
- **THEN** the assignment has the new name and autograding is still on

### Requirement: Platform failures never block the module

Creating, renaming, redating and deleting a column SHALL succeed whatever the platform answers. An assignment SHALL have a state the teacher sees on the column's dialog and on the test's or project's page: created, out of date, or failed. Out of date and failed SHALL show the platform's reason and offer a retry, which SHALL repeat the missing creation or update. A retry or a later update SHALL never create a second assignment for the column. A concurrent change to the classroom's files by someone else SHALL NOT be lost.

#### Scenario: GitHub unreachable

- **WHEN** GitHub cannot be reached while a teacher creates a homework with the option ticked
- **THEN** the homework is created, its dialog shows the assignment as failed with the reason, and pressing retry once GitHub answers creates the assignment

#### Scenario: Someone edits the classroom at the same time

- **WHEN** another teacher adds an assignment in the Classroom 50 web app while the server writes the project's assignment
- **THEN** both assignments exist afterwards

### Requirement: The accept link fills REPO_LINK

The accept link SHALL be the platform's link for students to accept the assignment. For Classroom 50 it SHALL be `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, followed by `?k=<secret>` when the classroom has a secret. While a column has a created or out-of-date assignment, the module SHALL fill the variable `REPO_LINK` with the accept link in the handouts of its offline test or project and in the handout of its homework (`homework-handout`). For a project with one assignment per group, each handout's `REPO_LINK` SHALL be the link of that handout's own assignment, in its preview, its print and the page served to its group. `REPO_LINK` SHALL be shown read-only beside `CLASS`. It SHALL count as filled, for each handout whose assignment has such a link, for printing, for starting, and for serving a homework's handout. A value the teacher set for `REPO_LINK` before SHALL be kept and SHALL be used again for every handout without such an assignment. Every place that shows the link SHALL offer to copy it.

#### Scenario: Printing a handout with the link

- **WHEN** a project's handout contains `Repository: %%var REPO_LINK%%` and the project's assignment `web-shop` was created in `2627-WMC` / `4ahif`, a classroom without secret
- **THEN** the printed handout shows `Repository: https://classroom50.org/2627-WMC/4ahif/assignments/web-shop/accept` as a link, and the project page shows `REPO_LINK` without a field to change it

#### Scenario: A failed creation

- **WHEN** the project's assignment failed and the teacher had set `REPO_LINK` by hand before
- **THEN** the handout shows the teacher's value, and the project page shows the field again

#### Scenario: One link per group

- **WHEN** the project "Web Shop" has one assignment per group, and a student of group 3 opens their handout containing `%%var REPO_LINK%%`
- **THEN** the handout shows group 3's accept link and no other group's

#### Scenario: One group's assignment failed

- **WHEN** group 2's assignment failed, the teacher set no `REPO_LINK`, and the teacher presses start
- **THEN** the project does not start, and the refusal names handout 2's `REPO_LINK`

#### Scenario: A homework's handout

- **WHEN** the homework "HÜ 4" has the assignment `hue-4` and its visible handout contains `%%var REPO_LINK%%`
- **THEN** a student of the course opening the handout sees the accept link of `hue-4`, and the dialog shows `REPO_LINK` without a field to change it

#### Scenario: A homework without an assignment

- **WHEN** a homework's handout contains `%%var REPO_LINK%%`, the homework has no assignment and the teacher set no value
- **THEN** the dialog names `REPO_LINK` in red, and the handout is served to no student until the teacher sets it or the assignment is created

### Requirement: Deleting a column leaves the platform untouched

Deleting a column with an assignment SHALL remove only the module's record of the assignment. The assignment, its student repositories and the classroom's files SHALL stay unchanged. The confirmation SHALL say that the assignment stays in Classroom 50 and name its slug.

#### Scenario: Deleting a homework

- **WHEN** the teacher deletes the homework with the assignment `hw-3`
- **THEN** the confirmation names `hw-3` as staying in Classroom 50, and after deleting, the assignment and every student's repository still exist

### Requirement: Copying a project or test into another course

When a project or offline test with an assignment is copied into another course, the copy dialog SHALL offer to create a new assignment in the target course, ticked when the target course is bound, with the source assignment's template. The source's assignment SHALL never be shared or moved.

#### Scenario: Copy into the parallel class

- **WHEN** the project "Web Shop" of 4AHIF with template `htl-leonding/webshop-start` is copied into 4BHIF's course bound to `2627-WMC` / `4bhif`
- **THEN** the copy gets its own assignment in `4bhif` with the same template, and 4AHIF's assignment is unchanged

### Requirement: Only teachers of the course act on assignments

Binding a course, creating an assignment, retrying and reading an assignment's state, slug and link SHALL be allowed only to a session acting as a teacher of the course, and SHALL be refused to students and to a teacher in student view. The accept link SHALL reach a student only through the handout of a served offline test, running project or visible homework, and through the homework section of `/exam/my`.

#### Scenario: A student asks for the link

- **WHEN** a student requests the route that shows a homework's assignment
- **THEN** the request is refused without revealing the slug or the link

### Requirement: MCP tools carry the assignment

With a platform configured, MCP `create_test` for an offline test SHALL accept the assignment option, which defaults to on in a bound course, and a template. Reading a test or a project SHALL return its assignment's state, slug, accept link, and whether it is closed, since when and by whom, or none. A tool SHALL offer to create the missing assignment of an existing column, or to retry a failed one. A tool SHALL close or open a column's assignment as the teacher's switch does. Every tool SHALL act with the browser's checks and refusals. Without a platform, these arguments SHALL be refused as unknown, and these results SHALL be absent. Without the close capability, the window fields and the closing tool SHALL be absent.

#### Scenario: An offline test over MCP

- **WHEN** the LLM creates an offline test in a bound course without naming the option
- **THEN** the test and its assignment are created, and the result carries the accept link

#### Scenario: Closing over MCP

- **WHEN** the LLM closes the assignment of homework "hw-3" for a teacher of its course
- **THEN** the assignment is closed as by the teacher's switch, and reading the homework returns it as closed by that teacher

### Requirement: The Classroom 50 platform offers roster sync

The Classroom 50 platform SHALL declare the roster capability. It SHALL read and write a classroom's `roster.csv` and send org invitations by e-mail with the same instance credential it uses for assignments. Its writes SHALL follow the file and team conventions of the Classroom 50 web app and CLI. Those tools SHALL then read the roster, the pending invitations and the accepted ones exactly as if they had written them, and a later write by one of them SHALL produce no difference on lines the server wrote. A roster file whose header lacks every identifying column, or that the platform cannot parse, SHALL be refused with the platform's reason and never be written. An archived classroom (`active: false`) SHALL refuse every roster write, as it refuses new assignments.

#### Scenario: Round trip with the web app

- **WHEN** the server wrote names and e-mails into a classroom's roster, and the teacher then edits one student's section in the Classroom 50 web app
- **THEN** the web app's commit changes only that cell

#### Scenario: An archived classroom

- **WHEN** a course is bound to a classroom whose `classroom.json` has `active: false`, and the teacher applies a sync plan
- **THEN** nothing is written, and the panel shows that the classroom is archived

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

### Requirement: Window changes never block the module

Ending and starting a project, redating a column and the teacher's switch SHALL succeed whatever the platform answers. A window change the platform refused or did not answer SHALL mark the assignment as out of date, with the reason and the retry of "Platform failures never block the module". The retry SHALL write the window state safeLearn holds. A concurrent change to the classroom's files by someone else SHALL NOT be lost, and a window change SHALL leave every other setting of the assignment as it is.

#### Scenario: GitHub unreachable at the end

- **WHEN** GitHub cannot be reached while the teacher ends the project "Web Shop"
- **THEN** the project is ended, its page shows the assignment as out of date with the reason, and the retry closes it once GitHub answers

#### Scenario: Autograding set in Classroom 50

- **WHEN** the teacher turned on autograding for "hw-3" in Classroom 50, and the server closes it
- **THEN** autograding is still on

### Requirement: Graded work created from the plan gets its assignment

In a bound course, graded work created from a planned item (`planned-assessments`) SHALL get its assignment after it was created, with the item's template repository when one is set:

- a homework always;
- a short test or a test only when the item names a template or its page uses `REPO_LINK`;
- a project only once the teacher has chosen its kind, individual or groups, in the lesson log or on the project's page;
- an online test never.

A failure SHALL NOT undo the creation and SHALL be told as still to configure. A template SHALL be changeable in the course until its assignment exists.

#### Scenario: A homework with a template

- **WHEN** the item `First Backend 3 - Queries` names the template `HTL-LEO-WMC/first-backend-3` and its homework is created in a bound course
- **THEN** its assignment is created with that template

#### Scenario: A short test on paper

- **WHEN** a short test without a template, whose page does not use `REPO_LINK`, is created in a bound course
- **THEN** no assignment is created, and nothing is reported as missing

#### Scenario: A project waits for its kind

- **WHEN** the project `Web Shop` is created from the plan
- **THEN** it has no assignment and says that the kind of repository is still to be chosen, and choosing groups creates it
