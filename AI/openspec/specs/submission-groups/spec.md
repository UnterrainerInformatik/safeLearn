# submission-groups Specification

## Purpose

Lets a project's assignment on the submission platform be a group assignment: each project group becomes a team on the platform that the server keeps equal to the group table, with either one shared assignment or one assignment per handout, so the teacher no longer rebuilds safeLearn's groups in Classroom 50 by hand.

## Requirements

### Requirement: A project's assignment is individual or for groups

On a platform that declares the teams capability, a project's assignment SHALL be of one of three kinds, offered wherever a project's assignment is created and chosen there:
- **Individual**: one repository per student, as in `submission-platform`.
- **Groups, one template**: one team assignment for the project with one accept link and one optional template. Each project group works in one repository of its own.
- **Groups, one template per group**: one team assignment per handout, each with its own optional template and its own accept link, holding only that handout's group.

The kind SHALL be offered also for a project that has fewer than two handouts yet. Once an assignment of the project exists, its kind SHALL NOT change. Without the teams capability, only individual assignments SHALL exist, and no kind SHALL be shown.

#### Scenario: Choosing groups when creating a project

- **WHEN** a teacher creates the project "Web Shop" in a bound course and picks "Groups, one template" with the template `htl-leonding/webshop-start`
- **THEN** Classroom 50 has one team assignment "Web Shop" formed by the teacher, and the project page shows its kind and link

#### Scenario: The kind is fixed

- **WHEN** the project "Web Shop" has a created individual assignment
- **THEN** its page offers no way to change it into a group assignment

### Requirement: Each group's team follows the group table

For a group assignment, the server SHALL keep one team per project group that has at least one student with a linked platform account. The team SHALL be on the project's one assignment, or on the group's own assignment. Its members SHALL be the linked accounts of the group's students. The group table SHALL be the only place where a teacher forms the groups. Moving a student to another group SHALL move their account to that group's team, removing it from the old team before adding it to the new one. A student SHALL never be on two teams of one assignment. The repositories SHALL stay unchanged: the moved student's commits stay in the old group's repository, and the student loses access to it with the old team. A student who has left the roster SHALL stay on their team. An account on a team that is linked to no student of the course SHALL be left on it and shown as not managed. An account linked to a student of the course SHALL follow the group table, also after a change made in the platform's own interface. Changes SHALL reach the platform within a minute of the group change, many changes made in quick succession together. A team SHALL be written as the platform's own teacher tooling writes it, so that its interface and command line show no drift for what the server wrote. For Classroom 50 that means `teams.json`, the team's name and its description record.

#### Scenario: Teams from the group table

- **WHEN** the project "Web Shop" with "Groups, one template" has three handouts, and the teacher puts eight students into group 2 and seven into group 3, all of them linked, the rest of the class in group 1
- **THEN** the assignment has three teams with exactly those members, `teams.json` records them, and Classroom 50's Teams page shows them as groups 1 to 3 without drift

#### Scenario: Moving a student after the repositories exist

- **WHEN** group 2's repository exists with commits by Anna, and the teacher moves Anna to group 4
- **THEN** Anna is on group 4's team and no longer on group 2's, group 2's repository still holds her commits, and she can push to group 4's repository

#### Scenario: A random distribution

- **WHEN** the teacher applies "Distribute evenly at random" to 30 linked students in five groups
- **THEN** within a minute the five teams hold exactly the new groups, and no student was on two teams at any time

#### Scenario: A change made in Classroom 50

- **WHEN** someone adds Ben, a student of the course in group 1, to group 3's team in Classroom 50
- **THEN** the next sync moves Ben back to group 1's team, and the project page says so

### Requirement: Students without a platform account wait for their link

A student of a group without a linked platform account SHALL be shown on the project page as waiting for their account, and SHALL be added to their group's team as soon as the roster sync links their account, without a teacher's action. The project page SHALL show per group how many students are on the team and how many wait.

#### Scenario: A student accepts the org invitation later

- **WHEN** Clara of group 2 has no GitHub account linked, and the automatic roster sync later records her accepted invitation and links her
- **THEN** Clara is added to group 2's team within a minute, and the project page no longer shows her as waiting

### Requirement: The group size limit grows with the groups

For a group assignment on Classroom 50, the assignment's `max_group_size` SHALL be at least 2 and at least the number of members the server puts on its largest team. It SHALL be raised before members are added, and SHALL never be lowered by the server.

#### Scenario: A large group

- **WHEN** group 1 of "Web Shop" holds nine linked students and the assignment's `max_group_size` is 8
- **THEN** `max_group_size` becomes 9 before the ninth student is added

### Requirement: One template per group gives each handout its own assignment

For "Groups, one template per group", each handout of the project SHALL have its own team assignment. Its display name SHALL be the project's name with its group, it SHALL be due on the project's date, and it SHALL have the template given for that handout, if any. Its slug SHALL be derived once from the project's name and the group's number at creation, under the slug rules of `submission-platform`. A handout added later SHALL offer its assignment on the add dialog, ticked by default, with a template field. A handout created without one SHALL offer a button to create it. Reordering the handouts SHALL keep every group's assignment and team with its handout and update the display names. Removing a handout SHALL leave its assignment, its team and their repositories on the platform, and only remove the module's record of them. The confirmation SHALL name the slug. Replacing a handout's file SHALL keep its assignment.

#### Scenario: Five groups, five templates

- **WHEN** the project "Web Shop" with "Groups, one template per group" has five handouts, each with its own template
- **THEN** Classroom 50 has five team assignments "Web Shop – Group 1" to "Web Shop – Group 5", each with its template and with one team, that group's

#### Scenario: Reordering the handouts

- **WHEN** the teacher moves handout 4 to position 1
- **THEN** the former group 4 keeps its assignment, its team and its link, and its assignment's display name ends in "Group 1"

#### Scenario: Removing a handout

- **WHEN** the teacher removes handout 3, whose assignment is `web-shop-3`
- **THEN** the confirmation names `web-shop-3` as staying in Classroom 50, group 3's students move to group 1 and to group 1's team, and `web-shop-3` with its team and repository still exist

### Requirement: Group assignments never block the module

Changing groups, distributing at random, adding, removing, replacing and reordering handouts, and starting and ending a project SHALL succeed whatever the platform answers. Each team and each group's assignment SHALL show its state on the project page: created, out of date, or failed. Out of date and failed SHALL show the platform's reason and offer a retry, which SHALL bring the platform in line with the group table as it is then. A retry SHALL never create a second team for a group or a second assignment for a handout. A concurrent change to the classroom's files by someone else SHALL NOT be lost.

#### Scenario: GitHub unreachable while moving students

- **WHEN** GitHub cannot be reached while the teacher moves three students
- **THEN** the moves are saved and served, the affected teams show as out of date with the reason, and the retry moves the three accounts once GitHub answers

### Requirement: All of a project's assignments close and open together

On a platform that declares both the close and the teams capability, the window events and the teacher's switch of `submission-platform` SHALL act on every assignment of a project with "Groups, one template per group" at once.

#### Scenario: Ending a project with five group assignments

- **WHEN** the teacher ends the project "Web Shop" with five group assignments
- **THEN** all five are closed

### Requirement: Copying a project keeps its kind

When a project with an assignment is copied into another course, the copy dialog SHALL offer to create the copy's assignments, of the same kind as the source's. They SHALL be ticked when the target course is bound, and SHALL keep the source's template, or for "one template per group" each handout's template. The copy's teams SHALL be created as its group table fills. The source's assignments and teams SHALL never be shared or moved.

#### Scenario: Copy into the parallel class

- **WHEN** "Web Shop" of 4AHIF with "Groups, one template per group" and five templates is copied into 4BHIF's bound course
- **THEN** the copy gets five group assignments in `4bhif` with the same templates and no teams yet, and 4AHIF's assignments and teams are unchanged

### Requirement: Only teachers of the course see and act on teams

Choosing the kind, reading teams, their members and their states, and retrying SHALL be allowed only to a session acting as a teacher of the course, and SHALL be refused to students and to a teacher in student view. A student SHALL receive only their own group's accept link, and only through their group's served handout. No student SHALL be shown another student's GitHub login or team.

#### Scenario: A student asks for another group's link

- **WHEN** a student of group 3 requests group 4's handout or the project's team list
- **THEN** the request is refused without revealing a link, a slug or a team

### Requirement: MCP tools carry group assignments

With the teams capability, the MCP tool that creates a project's assignment SHALL accept the kind and, for "one template per group", a template per handout. `get_project` SHALL return the kind, and per group its team's state, members on the team, number waiting, and its accept link. A tool SHALL retry a project's failed teams and assignments. Every tool SHALL act with the browser's checks and refusals. Without the capability, these arguments SHALL be refused as unknown, and these results SHALL be absent.

#### Scenario: Creating a group assignment over MCP

- **WHEN** the LLM creates the assignment of "Web Shop" with kind "one template per group" and five templates
- **THEN** five group assignments are created, and `get_project` returns each group's link
