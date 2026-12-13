# project-handout Specification

## Purpose

Defines how a gradebook project hands out its assignment through the exam module: a project page with up to ten corpus files as handouts, one project group per handout, the teacher putting each student in a group, a run the teacher starts and ends, each student shown their group's handout while the project runs, and the handouts' variables filled with the class, the start date, the due date and the teacher's values.

## Requirements

### Requirement: A project has a page of its own

Every project of a course (`gradebook-sheet`) SHALL have a page in the exam module, available to every session acting as a teacher of the course and to no other session. The page SHALL show the project's name, its date, its state (not started, running since when, or ended when), its handouts, its variables and its group table. The project's name and date SHALL stay those of the gradebook: changing either on the project page or in the sheet's dialog SHALL change both. The course's list of tests SHALL show a section with the course's projects, each linking to its page, and SHALL offer creating a project there with a name and a date, with the same rules as the sheet's `+` of the projects category: refused while the projects category weighs 0 %. A project created there SHALL be a project of the sheet like any other. A project of a closed school year SHALL show its page read-only.

#### Scenario: Creating a project from the test list

- **WHEN** a teacher of 4AHIF POS, whose projects weigh 20 %, creates the project `Webshop` dated 2027-01-20 from the course's list of tests
- **THEN** the sheet shows the project group `Webshop` with its end-grade column, and the list of tests links to the project page of `Webshop`

#### Scenario: Projects not in use

- **WHEN** a course weighs projects at 0 %
- **THEN** its list of tests offers no new project, and a request to create one is refused

#### Scenario: A student asks for the page

- **WHEN** a student, or a teacher in student view, requests the project page
- **THEN** the request is refused, and the answer shows nothing of the project

### Requirement: A project holds up to ten handouts, one group each

A project SHALL have no handout, or between one and ten handouts. Each handout SHALL be a corpus Markdown file chosen with the same dialog, search and warning as an offline test's handout (`exam-handout`, "A handout is chosen from the corpus tree"): a file a student of the course can read under its own directive SHALL be flagged as visible to the class already, without being refused. The project SHALL store each handout's corpus path and its position. Each handout SHALL define one project group, numbered by the handout's position from 1, and shown as `Group 1`, `Group 2` and so on beside the handout's path. A teacher SHALL be able to add a handout at the end, replace the file of a handout, remove a handout, and change the handouts' order, at any time, also while the project runs. An eleventh handout SHALL be refused. The same file SHALL be allowed as the handout of two groups.

Removing a handout SHALL put the students of its group into group 1 of the remaining handouts, and the page SHALL say how many students were moved. Changing the order SHALL move each group with its handout, so every student keeps their handout. Removing the last handout of a running project SHALL be refused.

#### Scenario: One handout for the whole class

- **WHEN** a teacher chooses `POS/Projekt-Webshop.md` as the only handout of `Webshop`
- **THEN** the project page shows it as group 1, and the group table offers no choice of group

#### Scenario: Ten handouts

- **WHEN** a teacher adds ten handouts `POS/Projekt-01.md` to `POS/Projekt-10.md` to a project
- **THEN** the page shows groups 1 to 10, each with its path, and adding an eleventh is refused

#### Scenario: Removing a handout with students

- **WHEN** group 3 of a project with four handouts holds five students and the teacher removes handout 3
- **THEN** the project has three handouts, the five students are in group 1, the former group 4 is now group 3 with its students and its handout, and the page says that five students were moved

#### Scenario: Reordering

- **WHEN** the teacher moves handout 2 to the first position
- **THEN** it is shown as group 1, its students are shown in group 1 and are served the same file as before

#### Scenario: An unrestricted file

- **WHEN** the teacher chooses a file without a whole-file directive as a handout
- **THEN** the dialog warns that the class can already read it, and the file is set as the handout

### Requirement: A handout that no longer resolves is shown in red and blocks the start

The project page SHALL show each handout's path, and SHALL show it in red when no corpus file exists at that path any more. While a handout is shown in red, the project SHALL NOT be started. A running project with a handout in red SHALL keep running, and that handout SHALL be served to nobody until it resolves again. Choosing another file or removing the handout SHALL clear the condition.

#### Scenario: A renamed file before the start

- **WHEN** handout 2's file is renamed in the corpus before the project is started
- **THEN** the project page shows its old path in red, and starting is refused until another file is chosen or the handout is removed

#### Scenario: A renamed file while running

- **WHEN** handout 2's file is renamed while the project runs and a student of group 2 opens their handout
- **THEN** the student is told that their handout is not available, without its path or content, and the project page shows the path in red

### Requirement: The group table puts each student in exactly one group

The project page SHALL list every student on the course's roster who has not left, with a control that puts the student into one of the project's groups and a row coloured by the group, and SHALL show above the table how many students each group holds. With fewer than two handouts the table SHALL show the students without a control. Every student SHALL be in group 1 until the teacher puts them elsewhere, a student who joins the roster later included. Each change SHALL be saved as it is made and SHALL take effect at once: while the project runs, the student SHALL be served the new group's handout from their next request on, and the old one no longer. A student who leaves the roster SHALL keep their stored group, and SHALL get it back if they return.

The page SHALL offer "Distribute evenly at random", which SHALL need a second click to apply, because it overwrites every group. It SHALL put the students in random order into the groups so that no two groups differ by more than one student. Afterwards the page SHALL show the new counts, and every group SHALL stay changeable. The table SHALL show no other student data than the names and the groups.

#### Scenario: Putting students into three groups

- **WHEN** a project has three handouts and the teacher puts eight students into group 2 and seven into group 3
- **THEN** their rows show the colours of groups 2 and 3, the counts above the table read the remaining students for group 1, 8 for group 2 and 7 for group 3, and the assignment is kept on reload

#### Scenario: Distributing evenly

- **WHEN** a class of 23 students and a project with five handouts, and the teacher clicks "Distribute evenly at random" twice
- **THEN** three groups hold 5 students and two hold 4, and the counts show it

#### Scenario: One click only

- **WHEN** the teacher clicks "Distribute evenly at random" once and does not confirm
- **THEN** no group changes

#### Scenario: A move while running

- **WHEN** the project runs and the teacher moves a student from group 1 to group 4
- **THEN** that student's next request for their handout is answered with handout 4, and handout 1 is no longer served to them

#### Scenario: A late joiner

- **WHEN** a student is added to the roster while the project runs
- **THEN** they are in group 1, are served handout 1, and appear in the group table

### Requirement: A project runs from the teacher's start to the teacher's end

A project SHALL be not started, running, or ended. It SHALL carry an optional planned start date, which only feeds `DATE` before the start. It SHALL start only when a teacher presses its start button, and SHALL end only when a teacher presses its end button; no date SHALL start or end it. Starting SHALL be refused while the project has no handout, while one of its handouts does not resolve, or while a variable of one of its handouts has no value, and the refusal SHALL name the handout or the variables. Ending SHALL need a second click to apply. An ended project SHALL be startable again under the same conditions; its first start's day SHALL stay its start day. Start and end SHALL be refused to any session that does not act as a teacher of the course. A project of a closed school year SHALL be neither started nor ended, and a project still running when its year is closed SHALL count as ended.

#### Scenario: Starting

- **WHEN** a teacher presses start on `Webshop` on 2026-12-14 with every handout resolving and every variable filled
- **THEN** the project page shows it as running since 2026-12-14, and every student on the roster is shown their group's handout

#### Scenario: A missing value

- **WHEN** a handout contains `%%var REPO_LINK%%`, the project holds no value for it, and the teacher presses start
- **THEN** the project does not start, the teacher is told that `REPO_LINK` has no value, and the project page shows `REPO_LINK` in red

#### Scenario: Ending

- **WHEN** a teacher presses end on a running project and confirms with the second click
- **THEN** the project is ended, and no student is served any of its handouts any more

#### Scenario: Starting again

- **WHEN** a project started on 2026-12-14 was ended on 2027-01-20 and the teacher starts it again on 2027-01-22
- **THEN** the project runs again, and `DATE` still shows `14.12.2026`

#### Scenario: The due date passes

- **WHEN** the project's date in the gradebook is 2027-01-20 and nobody presses end
- **THEN** on 2027-01-21 the project still runs and its handouts are still served

### Requirement: A running project's handout is served to the students of its group, as a student

While a project runs, each student on the course's roster who has not left SHALL be served the handout of their group as a page of the module. It SHALL be rendered exactly as an offline test's handout is for a participant (`exam-handout`, `role-resolution`): from the file's current content, with the file's whole-file directive set aside, every inline block decided by the student's roles, the public variant shown and the private-variant and optional blocks hidden, whatever the student's stored preferences. The handout SHALL NOT be served to anyone else: not to a student of another group, not to a student who left the roster, not to a student of another class, and not before the start or after the end. A refusal SHALL NOT reveal the file's path or content. The file SHALL remain hidden in the navigation tree, in search and on its own corpus URL, exactly as its directive decides. An attachment the served handout references in a part the student is shown SHALL be served to that student while the handout is served to them, and no longer.

#### Scenario: A group's handout

- **WHEN** a student of group 3 opens their handout while the project runs
- **THEN** the page shows handout 3, without its `@@@ teacher` blocks and its private-variant blocks

#### Scenario: Another group's handout

- **WHEN** a student of group 3 requests handout 4
- **THEN** it is refused

#### Scenario: After the end

- **WHEN** a student reloads their handout one second after the project was ended
- **THEN** the page is refused and shows nothing of the file

#### Scenario: A correction while running

- **WHEN** the teacher fixes a typo in handout 2 while the project runs and a student of group 2 reloads it
- **THEN** the page shows the corrected text

#### Scenario: A starter archive

- **WHEN** handout 1 links `starter.zip`, referenced nowhere else visible to students, and a student of group 1 requests it while the project runs
- **THEN** it is served, and after the end it is not

### Requirement: A project's variables are filled from the project

A handout of a project SHALL know the same variables as an offline test's handout, `%%var NAME%%` with the same syntax (`exam-handout`, "A handout's variables are filled from its test"). A project SHALL hold one value per variable name, shared by all its handouts. The project page SHALL show one field for every variable found in the current content of its resolving handouts, scanned again each time the page is shown, in the order the variables first appear, handout 1 first, each name once. Values SHALL follow the rules of an offline test's values: set and changed at any time, a single line of at most 500 characters, no `%%` or `@@@`, an empty value is no value, a value whose variable no longer appears is kept and not shown.

Three names SHALL be filled by the module, and the teacher SHALL NOT be able to set them. The project page SHALL show them read-only. `CLASS` SHALL be the class of the project's course. `DATE` SHALL be the day the project was first started, or its planned start date while it has not started; without either it SHALL have no value. `DUE_DATE` SHALL be the project's date in the gradebook, and SHALL follow every change of it. Both dates SHALL be written as day, month and four-digit year separated by dots. `DATE` SHALL always count as filled for the start being made.

The student's handout, the teacher's preview, the solution page and their printed documents SHALL show every variable replaced by its value, rendered as part of the handout's Markdown and sanitized like the rest of it. A variable without a value SHALL be shown as its name between `‹` and `›`. Every other view of the file SHALL keep hiding a variable as a comment.

#### Scenario: Class, start and due date

- **WHEN** a project of 4BHIF dated 2027-01-20 has a handout headed `# Projekt - %%var CLASS%% - %%var DATE%% bis %%var DUE_DATE%%`, and was started on 2026-12-14
- **THEN** a student's handout shows `Projekt - 4BHIF - 14.12.2026 bis 20.01.2027`, and the project page shows `CLASS`, `DATE` and `DUE_DATE` without a field to change them

#### Scenario: The due date moves

- **WHEN** the teacher changes the project's date in the sheet to 2027-01-27 while it runs
- **THEN** the next request for a handout shows `27.01.2027` as `DUE_DATE`

#### Scenario: One list for ten handouts

- **WHEN** handouts 1 to 10 each contain `%%var REPO_LINK%%` and handout 7 also contains `%%var API_KEY%%`
- **THEN** the project page shows one field for `REPO_LINK` and one for `API_KEY`, and the value of `REPO_LINK` appears in every handout

#### Scenario: Planned start before the start

- **WHEN** a project with the planned start 2026-12-14 has not started and the teacher prints a handout containing `%%var DATE%%`
- **THEN** the print shows `14.12.2026`

### Requirement: A teacher previews, prints and opens the solution of each handout

For each resolving handout of a project, the project page SHALL offer the same preview, print button, solution page and solution print as an offline test's page offers for a handout (`exam-handout`): the preview showing what a student of that group is shown, the solution page and its print offered only for a handout with a `#variant-private` or `#optional` block, each print one copy of one handout without any element of the module around it. A print SHALL be refused while one of the handout's variables has no value, naming every such variable, and its button SHALL then be disabled with the names shown beside it in red. Each SHALL be available at any time, before the start, while running and after the end, and SHALL be refused to any session that does not act as a teacher of the course, a teacher in student view included, without revealing the file's path or content.

#### Scenario: Printing group 4's assignment

- **WHEN** every variable of handout 4 has a value and the teacher presses its print button
- **THEN** a new tab shows handout 4 as a printable document with its variables filled and no top bar or navigation

#### Scenario: The solution of one group

- **WHEN** handout 2 holds its reference solution in `@@@ #variant-private` blocks and the teacher presses its solution button
- **THEN** a page of handout 2 opens with the private-variant blocks shown and the public variant hidden

#### Scenario: No date yet

- **WHEN** a handout contains `%%var DATE%%` and the project has neither started nor a planned start
- **THEN** its print is refused naming `DATE`, until a planned start is set or the project is started

### Requirement: A teacher copies a project into another course

The project page SHALL offer to copy the project to a course, in every state of the project: not started, running or ended. Copying SHALL ask for the target course, from the courses of every class the session sees (`class-teachers`) in school years that are not closed, the source's own course among them; for the new project's name, preset to the source's; and for its date, which SHALL lie in the target course's school year, preset to the source's date when that lies in it. The bar's choice SHALL preset the target course when a course other than the source's is chosen there. A target course in a closed school year, or one the session does not see, SHALL be refused, and so SHALL a target course whose projects category weighs 0 %, saying so; nothing SHALL be created on a refusal. After copying, the teacher SHALL land on the new project's page, with the target course chosen in the bar.

The copy SHALL be a project of the target course that has not started, as if it had just been created there, with its end-grade column in the sheet and the source column's weight. It SHALL keep the source's handouts with their files in the same order, so the same groups, and the values of the variables a teacher set. It SHALL have no groups assigned, so every student of the target course is in group 1; no planned start; no `+`/`−` columns; and no result or note. `CLASS`, `DATE` and `DUE_DATE` SHALL be filled for the copy as for any project. The source project SHALL NOT change. Copying SHALL be offered only to a session acting as a teacher, not to a teacher in student view, and a request naming a source project of a class the session does not see SHALL be answered with `404`.

#### Scenario: The same project for the parallel class

- **WHEN** a teacher entered in 4AHIF and 4BHIF copies the running project `Webshop` of `POS 4AHIF`, with five handouts and `REPO_LINK` set, to `POS 4BHIF` with the date 2027-01-27
- **THEN** `POS 4BHIF` has a project `Webshop` dated 2027-01-27 that has not started, with the same five handouts in the same order and the same `REPO_LINK`, every student of 4BHIF in group 1, and the teacher is on its page; `Webshop` of `POS 4AHIF` is unchanged and still running

#### Scenario: Class and date in the copy

- **WHEN** the copy is started on 2027-01-08 and a handout contains `%%var CLASS%%` and `%%var DUE_DATE%%`
- **THEN** a 4BHIF student's handout shows `4BHIF` and `27.01.2027`

#### Scenario: What stays behind

- **WHEN** the source project has two `+`/`−` columns with marks, end grades and a planned start
- **THEN** the copy has none of them

#### Scenario: Projects not in use in the target

- **WHEN** a teacher copies a project to a course whose projects weigh 0 %
- **THEN** it is refused with the message that the course does not use projects, and nothing is created

#### Scenario: A class the teacher is not entered in

- **WHEN** a teacher not entered in 4CHIF sends a copy request naming a course of 4CHIF as the target
- **THEN** it is answered with `404`, and no project is created
