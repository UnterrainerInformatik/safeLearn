# homework-handout Specification

## Purpose

Lets a homework column carry one corpus Markdown file as its handout, served to the course's students from a date the teacher sets until the school year is closed, with its variables filled by the module and the teacher, so the assignment text and its accept link reach the students without the teacher freeing the file by hand.

## Requirements

### Requirement: A homework holds at most one handout, chosen from the corpus

A homework column (`gradebook-sheet`) SHALL have no handout or exactly one. The column's dialog SHALL offer to choose it, and to change or remove it, with the same dialog, search and warning as an offline test's handout (`exam-handout`, "A handout is chosen from the corpus tree"). A file a student of the course can read under its own directive SHALL be flagged as visible to the class already, without being refused. The homework SHALL store the handout's corpus path. Columns of other kinds SHALL offer no handout. Choosing, changing and removing SHALL be allowed only to a session acting as a teacher of the course, and SHALL be refused in a closed school year.

#### Scenario: Choosing a handout

- **WHEN** a teacher opens the dialog of the homework `HÜ 4` and chooses `WMC/HÜ 4 - Greeting Service.md`
- **THEN** the dialog shows the path, its visible-from date and its variables, and the homework has that handout

#### Scenario: A file the class can read already

- **WHEN** the teacher chooses a file without a directive that restricts it
- **THEN** the dialog warns that the class can already read it, and the file is set as the handout

#### Scenario: Another kind of column

- **WHEN** a teacher opens the dialog of a participation column
- **THEN** it offers no handout

### Requirement: A homework's handout is visible from a date the teacher sets

A homework with a handout SHALL carry a visible-from date, a calendar day in the instance's time zone. Choosing a handout for a homework without one SHALL set the visible-from date to that day. The teacher SHALL be able to change it in the dialog to any day of the course's school year. Changing or removing the handout SHALL keep the date. The handout SHALL count as visible from 00:00 of that day in the instance's time zone until the school year is closed. The homework's due date SHALL NOT end it.

#### Scenario: Visible at once

- **WHEN** a teacher chooses a handout for `HÜ 4` on 2027-01-11 and leaves the date as it is
- **THEN** the visible-from date is 2027-01-11, and the course's students are served the handout from then on

#### Scenario: Visible from next Monday

- **WHEN** the teacher sets the visible-from date of `HÜ 4` to 2027-01-18 on 2027-01-14
- **THEN** no student is served the handout before 2027-01-18 00:00, and every student of the course is from then on

#### Scenario: After the due date

- **WHEN** `HÜ 4` is due 2027-01-25 and a student opens its handout on 2027-02-03
- **THEN** the handout is served

#### Scenario: A closed year

- **WHEN** the school year of the course is closed
- **THEN** the handout is served to no student any more

### Requirement: A visible handout is served to the course's students, as a student

While a homework's handout is visible, every student on the course's roster who has not left SHALL be served it as a page of the module. It SHALL be rendered exactly as a project's handout is for a student (`project-handout`). That means from the file's current content, with the file's whole-file directive set aside and every inline block decided by the student's roles. The public variant SHALL be shown, and the private-variant and optional blocks SHALL be hidden, whatever the student's stored preferences. The handout SHALL NOT be served to anyone else. That excludes a student not on the roster or who has left, a student of another class, and anyone before the visible-from date or after the year is closed. A refusal SHALL NOT reveal the file's path or content. The file SHALL remain hidden in the navigation tree, in search and on its own corpus URL, exactly as its directive decides.

#### Scenario: A student opens the handout

- **WHEN** `HÜ 4`'s handout starts with `@@@ teacher` and contains a `@@@ #variant-private` block with the solution, and a student of the course opens the handout from `/exam/my`
- **THEN** they see the handout without the solution, and the file's own URL still refuses them

#### Scenario: A student of another class

- **WHEN** a student of 4BHIF requests the handout of 4AHIF's `HÜ 4`
- **THEN** the request is answered as not found, without the path or content

#### Scenario: A student who left

- **WHEN** a student has left the course's roster and requests the handout
- **THEN** it is not served

### Requirement: A handout that does not resolve or misses a value is served to nobody

The dialog SHALL show the handout's path, and SHALL show it in red when no corpus file exists at that path any more. It SHALL show in red the names of the handout's variables that have no value. While the path does not resolve, or while one of its variables has no value, the handout SHALL be served to no student. `/exam/my` SHALL then list the homework without a link to its handout. Choosing another file, giving each variable a value, or removing the variable from the file SHALL make it served again without anything else.

#### Scenario: A renamed file

- **WHEN** the handout's file is renamed in the corpus after the visible-from date
- **THEN** the dialog shows the old path in red, students are served nothing, and choosing the renamed file serves it again

#### Scenario: A value still missing

- **WHEN** the handout contains `%%var DEADLINE_TIME%%` without a value on its visible-from date
- **THEN** the dialog names `DEADLINE_TIME` in red, and students see the homework on `/exam/my` without a link to its handout until the teacher fills it

### Requirement: A homework's variables are filled from the homework

A homework's handout SHALL know the same variables as an offline test's handout, `%%var NAME%%` with the same syntax (`exam-handout`, "A handout's variables are filled from its test"). A homework SHALL hold one value per variable name. The dialog SHALL show one field for every variable found in the handout's current content, scanned again each time the dialog is opened, in the order the variables first appear, each name once. Values SHALL follow the rules of an offline test's values: they can be set and changed at any time, a single line, at most 500 characters, and an empty value removes it. A value whose name the handout no longer contains SHALL be kept, and SHALL be used again if the name comes back.

Three names SHALL be filled by the module, and the teacher SHALL NOT be able to set them. The dialog SHALL show them read-only. `CLASS` SHALL be the class of the homework's course. `DATE` SHALL be the visible-from date. `DUE_DATE` SHALL be the homework's date in the gradebook, and SHALL follow every change of it. Both dates SHALL be written as day, month and four-digit year separated by dots. `REPO_LINK` SHALL follow `submission-platform`. The student's handout, the teacher's preview, the solution page and their prints SHALL show every variable replaced by its value, rendered as part of the handout's Markdown and sanitized like the rest of it. A variable without a value SHALL be shown in the teacher's views as its name between `‹` and `›`. Every other view of the file SHALL keep hiding a variable as a comment.

#### Scenario: Issue and due date

- **WHEN** the handout contains `Ausgabe %%var DATE%% - Abgabe %%var DUE_DATE%%`, its visible-from date is 2027-01-11 and the homework is due 2027-01-25
- **THEN** the student's handout shows `Ausgabe 11.01.2027 - Abgabe 25.01.2027`

#### Scenario: The due date moves

- **WHEN** the teacher moves `HÜ 4`'s date to 2027-02-01
- **THEN** the handout shows `Abgabe 01.02.2027` the next time it is opened

#### Scenario: Trying to set CLASS

- **WHEN** a request sets a value for `CLASS` on a homework
- **THEN** it is refused with the reason that the module fills it

### Requirement: A teacher previews, prints and opens the solution of a homework's handout

For a homework whose handout resolves, the dialog SHALL offer the same preview, print button, solution page and solution print as a project's handout (`project-handout`), at any time, before the visible-from date too. The preview SHALL show what a student is shown. The solution page and its print SHALL be offered only for a handout with a `#variant-private` or `#optional` block. Each print SHALL be one copy without any element of the module around it. A print SHALL be refused while one of the handout's variables has no value, naming every such variable, and its button SHALL then be disabled with the reason. These views SHALL be open only to a session acting as a teacher of the course.

#### Scenario: Printing the homework

- **WHEN** a teacher prints `HÜ 4`'s handout with every variable filled
- **THEN** the printed document holds the handout with its values and nothing of the module around it

#### Scenario: Previewing before it is visible

- **WHEN** the visible-from date of `HÜ 4` is next week and the teacher opens its preview
- **THEN** the preview shows the handout as a student will see it

### Requirement: A homework handout's attachments are served while it is

An attachment the served handout references SHALL be served to a student while the handout is served to them. Only references in parts of the handout the student is shown SHALL count, as for an offline test's handout (`exam-handout`, "A handout's attachments are served while it is"). A teacher of the course SHALL be served the attachments of the handout's preview and solution page.

#### Scenario: A starter archive

- **WHEN** the handout links `starter.zip`, referenced nowhere else visible to students, and a student of the course opens the handout after its visible-from date
- **THEN** `starter.zip` is served to them, and it is not served to them before that date

### Requirement: Deleting a homework or its handout leaves the corpus untouched

Removing a homework's handout SHALL stop serving it at once and SHALL keep the homework's visible-from date and variable values. Deleting a homework column SHALL remove its handout, its visible-from date and its values together with the column. Its confirmation SHALL say that the handout's file stays in the corpus. The corpus file SHALL never be changed by the module.

#### Scenario: Removing the handout

- **WHEN** a teacher removes `HÜ 4`'s handout while it is visible
- **THEN** students are no longer served it, and `/exam/my` lists `HÜ 4` only if it has an assignment

#### Scenario: Deleting the homework

- **WHEN** a teacher deletes `HÜ 4` with its handout
- **THEN** the column, the handout record and its values are gone, and the file is still in the corpus

### Requirement: A homework's due date follows its hand-out day unless set by hand
A homework with a handout and a visible-from day SHALL be due 7 days after that day while its due date follows: when the visible-from day changes, by whatever way, a following due date SHALL become the new day + 7 days, and its gradebook column, its due brick (`lesson-log-tasks`) and its assignment's deadline (`submission-platform`) SHALL follow as for any change of the column's date.

A due date SHALL follow when the homework was created from a lesson plan (`lesson-forecast`), or created or changed with a visible-from day and without a due date, or when its due date is emptied. It SHALL stop following when a due date is entered in the column's dialog or over MCP, when its due brick is dragged, or when a push or pull moves its due brick but not its hand-out day (`lesson-log-tasks`). A due date set by hand SHALL stay when the hand-out day changes, except when a moved hand-out brick would put the hand-out day on or after it (`lesson-log-tasks`); it then moves and still counts as set by hand. A homework that existed before SHALL follow when its due date is exactly 7 days after its visible-from day, and otherwise not.

The column's dialog SHALL let the due date of a homework with a handout be left empty: it SHALL then show the date it follows as a hint, and say that an empty date follows the hand-out day. A homework without a handout SHALL need a due date, as before.

#### Scenario: Handed out later

- **WHEN** the homework `First Backend 3 - Queries` is visible from 2027-01-11, due on 2027-01-18 and following, and the teacher sets its visible-from day to 2027-01-13 in the dialog
- **THEN** it is due on 2027-01-20

#### Scenario: A due date typed by hand

- **WHEN** the teacher enters the due date 2027-01-22 in the dialog and then sets the visible-from day to 2027-01-18
- **THEN** it stays due on 2027-01-22

#### Scenario: Back to following

- **WHEN** the teacher empties the due date of that homework
- **THEN** it is due 7 days after its visible-from day again, and follows from then on

#### Scenario: A homework from before

- **WHEN** the homework `CDI 1` existed before with a handout visible from 2026-10-05 and due on 2026-11-09
- **THEN** its due date does not follow, and moving its visible-from day leaves 2026-11-09

### Requirement: A homework from a lesson plan with a due element follows its due lesson

A homework created by taking over a planned homework with a due element (`lesson-forecast`) SHALL be due on the date its due element's lesson plan lesson currently falls on in the course. It SHALL follow that date whenever the lesson log or the lesson plan is read or changed: lessons cancelled or given back, the plan pushed or pulled, entries taken over. Its gradebook column, due brick and assignment's deadline SHALL follow as for any change of the column's date. Moving its hand-out brick SHALL NOT change its due date, unless the hand-out day would then lie on or after it: it is then due 7 days after the hand-out day (`lesson-log-tasks`) and follows its hand-out day instead of the due lesson from then on. A push or pull SHALL leave the due date to the due lesson.

It SHALL stop following, as every following due date, when a due date is entered in the column's dialog or over MCP or its due brick is dragged. It SHALL also stop when the lesson holding the due element is taken over. When its due element is removed from the lesson plan, or falls on no dated lesson of the year, it SHALL keep its last due date and follow its hand-out day + 7 days from then on. Emptying its due date SHALL make it follow the due lesson again while the due element exists, and the hand-out day + 7 days otherwise.

#### Scenario: Follows the cancelled lesson

- **WHEN** the homework is due on 2027-01-25 from its due lesson and the course's lesson on 2027-01-18 is cancelled, so the due lesson falls on 2027-01-26
- **THEN** it is due on 2027-01-26

#### Scenario: Typed by hand

- **WHEN** the teacher enters 2027-01-29 as its due date
- **THEN** it stays due on 2027-01-29 whatever the plan does

#### Scenario: Due element removed

- **WHEN** the due element is removed from the lesson plan while the homework is due on 2027-01-26 and visible from 2027-01-11
- **THEN** it stays due on 2027-01-26 until its hand-out day moves, and then it is due 7 days after the new hand-out day

#### Scenario: Handed out behind the due lesson

- **WHEN** the homework is due on 2027-01-25 from its due lesson and the teacher drags its hand-out brick into a lesson of 2027-02-01
- **THEN** it is due on 2027-02-08, and no longer follows the due lesson
