# submission-roster Specification

## Purpose

Keeps a bound course's roster on the submission platform (the Classroom 50 classroom's `roster.csv`) in step with the course's safeLearn roster. The server links each platform account to a safeLearn student once, invites missing students and fills in their names, so the teacher no longer maintains the classroom's roster by hand.

## Requirements

### Requirement: Roster sync exists only for a bound course on a platform that offers it

The controls, routes, automatic runs and tool of this capability SHALL exist only while the instance's submission platform declares the roster capability, and SHALL act only on a course bound to a classroom (`submission-platform`). In an unbound course, or without such a platform, nothing of this capability SHALL be shown, run or accepted. Rows of the classroom's roster that record a staff role (teacher, head TA, TA) SHALL never be read as students, matched, changed or shown as unmatched.

#### Scenario: An unbound course

- **WHEN** a teacher opens the settings of a course without a binding
- **THEN** there is no sync control, and changing the class's roster starts no sync

#### Scenario: Teacher rows

- **WHEN** the classroom's roster holds three rows with the role `teacher`
- **THEN** the sync plan neither lists nor changes those rows

### Requirement: A platform account is linked to one safeLearn student

The server SHALL record which platform account belongs to which safeLearn student. For Classroom 50 the account is identified by its immutable GitHub id, and its current login SHALL be kept with it. A link SHALL belong to the instance, not to a course, a classroom or a school year: once linked, the account SHALL be recognized in every classroom of every course and year without matching again. A GitHub id SHALL be linked to at most one student, and a student to at most one GitHub id. A teacher of a course SHALL be able to remove a link that the course's sync shows. The next sync with preview then matches that row again.

#### Scenario: The next school year

- **WHEN** a student was linked through 4AHIF's classroom in `2627-WMC`, and next year 5AHIF's course is bound to a classroom in `2728-WMC` whose roster holds the same GitHub account
- **THEN** the first sync of 5AHIF's course shows that row as already linked, without matching it by e-mail or name

#### Scenario: One account claimed twice

- **WHEN** a row's GitHub id is already linked to a student who is not the student the row's e-mail matches
- **THEN** the plan shows the row as needing the teacher, naming both, and links nothing

### Requirement: The sync plan is shown before anything is written

A teacher of a bound course SHALL be able to start "Sync with Classroom 50", which reads the classroom's roster and the course's roster and shows a plan without writing anything. The plan SHALL group its lines as follows. **Link**: an unlinked student row matched to a student on the course's roster, first by e-mail and then by first and last name. **Invite**: a student on the roster with no row in the classroom. **Fill in**: a linked row whose first name, last name or e-mail differs from the student's. **Record accepted**: an invitation that was accepted. **Resend**: an invitation that expired. **Needs you**: a row that matches more than one student or none, or that conflicts with a link. **No longer in the roster**: a linked row whose student has left the course's roster or never was on it. E-mails SHALL be compared with case and surrounding whitespace ignored. Names SHALL be compared with case, diacritics and runs of whitespace ignored, and only when first and last name both match. For a "Needs you" row, the teacher SHALL be able to pick the student from the course's roster or leave the row as it is. Each line of the first five groups SHALL be ticked by default and can be unticked. Applying SHALL write only the ticked lines and the picks.

#### Scenario: A correct roster

- **WHEN** a classroom's roster holds one row for each of the course's 27 students, 25 with their school e-mail in mixed case and 2 with only their names, and nobody was linked before
- **THEN** the plan links all 27 rows, 25 by e-mail and 2 by name, shows "Fill in" for the missing names and e-mails, and has no line under "Invite", "Needs you" or "No longer in the roster"

#### Scenario: Two students with the same name

- **WHEN** a row has no e-mail and its name matches two students on the course's roster
- **THEN** the row is under "Needs you" with both students to choose from, and nothing is linked until the teacher picks one

#### Scenario: Preview writes nothing

- **WHEN** the teacher opens the plan and closes it without applying
- **THEN** the classroom's files, its teams and the org's invitations are unchanged, and no link is recorded

### Requirement: Applying the plan writes as Classroom 50's own tools do

Applying SHALL record each ticked link and SHALL write to the classroom's roster the student's first name, last name and school e-mail for each ticked "Fill in" line. It SHALL invite each ticked student by their school e-mail to the org and the classroom, so that the student needs no GitHub account beforehand. It SHALL record the invitation as pending, so that the Classroom 50 web app and its CLI show it as pending. It SHALL fold each ticked accepted invitation into its row, with the account's login and id, and link it. It SHALL send a new invitation for each ticked expired one. Writes SHALL keep every row, column and cell the plan does not touch, and SHALL never lose a concurrent change made by someone else. The school e-mail SHALL be the address the directory holds for the student. A student without one SHALL appear under "Needs you" instead of "Invite".

#### Scenario: Inviting a new student

- **WHEN** the teacher applies a plan with one ticked "Invite" line for a student whose school e-mail is known
- **THEN** GitHub has a pending org invitation for that address, the classroom's roster has a row with that address and the student's name, and the Classroom 50 web app lists the row as an invited student

#### Scenario: The student accepts

- **WHEN** that student accepted the invitation with a new GitHub account, and the course is synced again
- **THEN** the row carries the account's login and id, the student is linked to that account, and the invitation's bookkeeping is gone as Classroom 50 would remove it

#### Scenario: Someone edits the roster at the same time

- **WHEN** a teacher adds a row in the Classroom 50 web app while the server applies a plan
- **THEN** both the teacher's row and the plan's changes are in the roster afterwards

### Requirement: The sync never removes

The sync SHALL never remove a row from the classroom's roster, a member from an org or team, or a repository, and SHALL never cancel an invitation. A student who left the course's roster SHALL be shown under "No longer in the roster" without any action. Their link SHALL stay.

#### Scenario: A student changes class

- **WHEN** a linked student is removed from 4AHIF's roster in safeLearn, and 4AHIF's course is synced
- **THEN** the student's row stays in the classroom, the plan lists them under "No longer in the roster", and applying changes nothing about them

### Requirement: After the first sync the server syncs by itself

Once a teacher applied a course's first sync, the server SHALL sync that course by itself, without preview, in two cases: after every change of its class's roster, and when a teacher opens the course's sync panel. An automatic run SHALL apply only these lines: links by GitHub id that already exist, "Invite", "Fill in" and "Record accepted". It SHALL never link by e-mail or name, resend an expired invitation or act on "Needs you". Those lines SHALL wait for the next sync with preview, and the panel SHALL show how many wait. A course SHALL have at most one sync running at a time. A roster change SHALL succeed whatever the automatic run does.

#### Scenario: A student joins mid-year

- **WHEN** a teacher adds a student to 4AHIF's roster in safeLearn, and 4AHIF's course was synced before
- **THEN** the student is invited to the classroom without a further click, and the course's panel shows the invitation as pending

#### Scenario: Before the first sync

- **WHEN** a course is bound but its first sync was never applied, and a student is added to its class's roster
- **THEN** nothing is sent to the platform

#### Scenario: GitHub unreachable

- **WHEN** a student is added to the roster while GitHub cannot be reached
- **THEN** the student is on the safeLearn roster, the course's panel shows the failed run with the reason and a retry, and the retry sends the invitation

### Requirement: The course shows its sync state

The course's sync panel SHALL show the time of the last run and whether it was automatic. It SHALL show the number of students linked, invited and pending, invited and expired, missing from the classroom, and waiting for the teacher. It SHALL show the last error with a retry. The panel and the course's roster SHALL show each student's state: linked (with the GitHub login), invited, expired, or not in the classroom.

#### Scenario: An expired invitation

- **WHEN** a student's invitation was sent more than seven days ago and not accepted
- **THEN** the panel counts it as expired, the student's state reads expired, and the next sync with preview offers "Resend" for them

### Requirement: Only teachers of the course act on the roster sync

Showing the plan, applying it, retrying, reading the sync state and links, and removing a link SHALL be allowed only to a session acting as a teacher of the course. They SHALL be refused to students and to a teacher in student view. A student's GitHub login and link state SHALL never reach another student.

#### Scenario: A student asks for the plan

- **WHEN** a student requests the route that shows a course's sync plan
- **THEN** the request is refused without revealing any login, e-mail or state

### Requirement: MCP shows and applies the sync plan

With a platform that offers the roster capability, an MCP tool SHALL return a bound course's sync plan as the preview shows it, and SHALL apply it when asked, with the lines to untick and the picks for "Needs you" rows as arguments. It SHALL act with the browser's checks and refusals. Without such a platform, the tool SHALL be absent.

#### Scenario: Syncing over MCP

- **WHEN** the LLM asks for the plan of 4AHIF's WMC course and then applies it with one "Needs you" row assigned to a student of the roster
- **THEN** the result of the first call is the plan, and after the second call the row is linked to that student and the other ticked lines are applied
