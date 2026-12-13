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

In a bound course, the creation dialog of a project, an offline test and a homework SHALL offer to create the assignment on the platform, ticked by default, with an optional template repository written `<owner>/<repo>`. When ticked, the server SHALL create the assignment right after the column. It SHALL be individual, visible to students by its link only and not listed, with the column's name as its display name, the column's date at 23:59 in the instance's time zone as its due date, and the template if one was given. A template SHALL be refused unless it exists and is marked as a template repository. A column created without an assignment, or in a course bound later, SHALL offer a button to create it on the column's dialog and on the test's or project's page. A column SHALL have at most one assignment.

#### Scenario: A project with an assignment

- **WHEN** a teacher creates the project "Web Shop" dated 2027-01-20 in a course bound to `2627-WMC` / `4ahif`, leaving the option ticked
- **THEN** the classroom `4ahif` in `2627-WMC` has an assignment named "Web Shop" due 2027-01-20 23:59, not listed for students, and the project page shows its accept link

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

While a column has an assignment, every change of the column's name or date SHALL update the assignment's display name and due date on the platform. Changes the platform holds that this capability does not manage, made in the platform's own interface, SHALL be kept. A failed update SHALL leave the column changed and mark the assignment as out of date, with the reason and a retry button.

#### Scenario: The due date moves

- **WHEN** the teacher moves the project's date from 2027-01-20 to 2027-01-27
- **THEN** the assignment's due date becomes 2027-01-27 23:59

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

The accept link SHALL be the platform's link for students to accept the assignment. For Classroom 50 it SHALL be `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, followed by `?k=<secret>` when the classroom has a secret. While a column has a created or out-of-date assignment, the variable `REPO_LINK` in the handouts of its offline test or project SHALL be filled by the module with the accept link. It SHALL be shown read-only beside `CLASS` and SHALL always count as filled for printing and for starting. A value the teacher set for `REPO_LINK` before SHALL be kept and SHALL be used again while the column has no such assignment. Every place that shows the link SHALL offer to copy it.

#### Scenario: Printing a handout with the link

- **WHEN** a project's handout contains `Repository: %%var REPO_LINK%%` and the project's assignment `web-shop` was created in `2627-WMC` / `4ahif`, a classroom without secret
- **THEN** the printed handout shows `Repository: https://classroom50.org/2627-WMC/4ahif/assignments/web-shop/accept` as a link, and the project page shows `REPO_LINK` without a field to change it

#### Scenario: A failed creation

- **WHEN** the project's assignment failed and the teacher had set `REPO_LINK` by hand before
- **THEN** the handout shows the teacher's value, and the project page shows the field again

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

Binding a course, creating an assignment, retrying and reading an assignment's state, slug and link SHALL be allowed only to a session acting as a teacher of the course, and SHALL be refused to students and to a teacher in student view. The accept link SHALL reach a student only through the handout of a served offline test or running project and through the homework section of `/exam/my`.

#### Scenario: A student asks for the link

- **WHEN** a student requests the route that shows a homework's assignment
- **THEN** the request is refused without revealing the slug or the link

### Requirement: MCP tools carry the assignment

With a platform configured, MCP `create_test` for an offline test SHALL accept the assignment option, which defaults to on in a bound course, and a template. Reading a test SHALL return its assignment's state, slug and accept link, or none. A tool SHALL offer to create the missing assignment of an existing column, or to retry a failed one. Every tool SHALL act with the browser's checks and refusals. Without a platform, these arguments SHALL be refused as unknown, and these results SHALL be absent.

#### Scenario: An offline test over MCP

- **WHEN** the LLM creates an offline test in a bound course without naming the option
- **THEN** the test and its assignment are created, and the result carries the accept link

### Requirement: The Classroom 50 platform offers roster sync

The Classroom 50 platform SHALL declare the roster capability. It SHALL read and write a classroom's `roster.csv` and send org invitations by e-mail with the same instance credential it uses for assignments. Its writes SHALL follow the file and team conventions of the Classroom 50 web app and CLI. Those tools SHALL then read the roster, the pending invitations and the accepted ones exactly as if they had written them, and a later write by one of them SHALL produce no difference on lines the server wrote. A roster file whose header lacks every identifying column, or that the platform cannot parse, SHALL be refused with the platform's reason and never be written. An archived classroom (`active: false`) SHALL refuse every roster write, as it refuses new assignments.

#### Scenario: Round trip with the web app

- **WHEN** the server wrote names and e-mails into a classroom's roster, and the teacher then edits one student's section in the Classroom 50 web app
- **THEN** the web app's commit changes only that cell

#### Scenario: An archived classroom

- **WHEN** a course is bound to a classroom whose `classroom.json` has `active: false`, and the teacher applies a sync plan
- **THEN** nothing is written, and the panel shows that the classroom is archived
