# mcp-project-tools Specification

## Purpose

Defines the MCP tools with which an LLM prepares and runs a project's handouts for the signed-in teacher: reading a project, setting its handouts, putting students into groups, filling its variables, and starting and ending it, each through the same checks and rights as the project page.

## Requirements

### Requirement: The LLM can read a project

A read-only tool SHALL return a project of a course the caller teaches, named by the project's column id as the gradebook lists it: its name, its date, its planned start, its state (not started, running since, ended at), its handouts in order with each one's group number, corpus path and whether it resolves, its variables in the project page's order with each one's value or that it has none (`CLASS`, `DATE` and `DUE_DATE` marked as filled by the module), and its groups as the list of usernames per group with each group's count. It SHALL return no other student data than usernames and the names the roster shows. A column that is not a project SHALL be refused with `409`, and a project of a class the caller is not entered in SHALL be refused as not found. The tool listing a course's tests SHALL list its projects beside them, each with its id, name, date, state and number of handouts.

#### Scenario: Reading a project before the start

- **WHEN** the LLM reads `Webshop`, which has three handouts, one of them renamed in the corpus, and a variable `REPO_LINK` without a value
- **THEN** the answer lists the three handouts with the renamed one marked as not resolving, `REPO_LINK` as without a value, and the usernames of each group

#### Scenario: Not a project

- **WHEN** the LLM reads a homework column with the project tool
- **THEN** the call is refused with `409`

### Requirement: The LLM can copy a project into another course

A tool SHALL copy a project into a course the caller sees, with the rules and the result of the project page's copy (`project-handout`): the call SHALL name the source project, the target course, optionally a name (else the source's) and a date in the target's school year. A target in a closed year, one the caller does not see, or one whose projects weigh 0 % SHALL be refused, a date outside the target's year with `400` naming the date, and nothing SHALL be created. The answer SHALL return the new project as the project tool reads it, so its id can go straight into the other project tools. The tool SHALL be marked as changing data and not as destructive.

#### Scenario: Three parallel classes

- **WHEN** the LLM copies the project `Webshop` of `POS 4AHIF` to `POS 4BHIF`, `POS 4CHIF` and `POS 4DHIF`, one call each, with the due date 2027-01-27
- **THEN** each course has a project `Webshop` that has not started, with the same handouts and teacher-set values, and each answer carries the new project's id

#### Scenario: A date outside the target's year

- **WHEN** the LLM copies a project with a date before the target course's school year begins
- **THEN** the call is refused with `400` naming the date, and no project is created

### Requirement: The LLM can set a project's handouts

A tool SHALL set a project's handouts as an ordered list of 0 to 10 corpus paths, replacing the list it had, with the rules of the project page: every path SHALL name an existing Markdown file the teacher can see, a list of more than ten SHALL be refused with `400`, and nothing SHALL change on a refusal. Each path SHALL be identified with the handout it replaces by its position, so a student's group stays the group with the same number; students of a group whose handout is no longer in the list SHALL be put in group 1. The answer SHALL name every path a student of the course can already read, and SHALL say how many students were moved to group 1. Emptying the list of a running project SHALL be refused with `409`. The tool SHALL be marked as changing data and not as destructive.

#### Scenario: Five group assignments

- **WHEN** the LLM sets five handouts `POS/Projekt-01.md` to `POS/Projekt-05.md` on a project without handouts
- **THEN** the project page shows groups 1 to 5 with those files, and every student is in group 1

#### Scenario: A path that does not exist

- **WHEN** one of the paths names no corpus file
- **THEN** the call is refused with `400` naming the path, and the handouts stay as they were

#### Scenario: A file the class can read

- **WHEN** one path names a file without a whole-file directive
- **THEN** the handouts are set, and the answer warns that the class can already read that file

### Requirement: The LLM can put students into groups

A tool SHALL put students of the course's roster into a project's groups, either by a list of usernames per group number or by distributing every student evenly at random, as the project page's "Distribute evenly at random" does. A list SHALL be applied all or nothing: a username not on the course's roster, a group number above the number of handouts, or a username named twice SHALL refuse the whole call with `400` naming each offending entry, and no group SHALL change. Students the list does not name SHALL keep their group. Each change SHALL take effect as in the group table, also while the project runs. The answer SHALL return each group's count after the change. The tool SHALL be marked as changing data.

#### Scenario: Teams from a list

- **WHEN** the LLM puts `max.muster` and `eva.beispiel` into group 2 and `jan.probe` into group 3 of a project with three handouts
- **THEN** those three students are in those groups, every other student keeps their group, and the answer gives the counts

#### Scenario: A group that does not exist

- **WHEN** the LLM puts a student into group 4 of a project with three handouts
- **THEN** the call is refused with `400` naming that entry, and no group changes

#### Scenario: Distributing evenly

- **WHEN** the LLM distributes a class of 23 students evenly over a project with five handouts
- **THEN** three groups hold 5 students and two hold 4

### Requirement: The LLM can set a project's variables

A tool SHALL set and clear values of a project's handout variables, with the same rules as the project page and as the tool for an offline test's variables: names in the variables' syntax, values a single line of at most 500 characters without `%%` or `@@@`, an empty value clearing the value. Setting `CLASS`, `DATE` or `DUE_DATE` SHALL be refused with `400`. A call with an invalid entry SHALL change nothing. The answer SHALL list the variables of the project's handouts that still have no value.

#### Scenario: Filling the repository link

- **WHEN** the LLM sets `REPO_LINK` to `https://classroom.github.com/a/xyz` on a running project
- **THEN** every student's next request for their handout shows the link, and the answer lists no variable without a value

#### Scenario: Setting the date

- **WHEN** the LLM sets `DATE` on a project
- **THEN** the call is refused with `400` naming `DATE`

### Requirement: The LLM can start and end a project

A tool SHALL start a project and another SHALL end it, with the rules of the project page: starting SHALL be refused with `409` while the project has no handout, a handout does not resolve or a variable has no value, naming them; ending a project that is not running SHALL be refused with `409`; both SHALL be refused for a project of a closed year. A tool SHALL set or clear a project's planned start date. Ending SHALL be marked as changing data and not as destructive, since an ended project can be started again. Start and end SHALL take effect for the students as from the browser.

#### Scenario: Starting from the LLM

- **WHEN** the LLM starts a project whose handouts all resolve and whose variables all have a value
- **THEN** the project page shows it as running, and each student's Exams page lists it with their group's handout

#### Scenario: Starting with a gap

- **WHEN** the LLM starts a project whose handout 2 contains `%%var API_KEY%%` without a value
- **THEN** the call is refused with `409` naming `API_KEY`, and the project stays not started
