## MODIFIED Requirements

### Requirement: Graded work is configured where it is seen

On a curriculum's page, a lesson plan's page and the teacher's lesson log, the icon of graded work (`planning-bricks`) SHALL open a dialog that lists what is missing first and lets the teacher change it there, without leaving the page. Every field SHALL save as it changes, and the icon SHALL follow without a reload.

- In a curriculum, in a lesson plan, and in a lesson log before it is created, it SHALL change the item's page and settings, an online test's title and units, and SHALL say that they hold for every class.
- In a lesson log once it is created, it SHALL change this course's name, date, start, duration, handout, due date and repository as far as the type has them, SHALL list an online test's questions, each removable while the test has not begun, and SHALL lead to a project's groups. The rules for changing each SHALL be those of its own page.

In the teacher's lesson log the name of created graded work SHALL open the same dialog, wherever the log names it with a link: on a hand-out brick, a due brick, a test's sitting, the line of a running project and in a week's Info. This SHALL hold also where that place shows no icon because another brick of the same work does. The name SHALL stay a link to the work's page, a homework's to its column's gradebook: opening it in a new tab or window by the browser's own means SHALL work, and assistive technology SHALL hear that it opens a dialog. After the dialog is closed the focus SHALL be on the name or icon that opened it.

Where the lesson log offers no dialog for the work - a make-up, a sitting that has opened, a homework past its due date, an ended project, a closed year, a reader who may not change the lesson log - the name SHALL be followed as a plain link.

The dialog of created work SHALL lead to the work's own page: a test's, a project's, and for a homework the gradebook of the semester its due date lies in.

#### Scenario: Taking questions out

- **WHEN** a teacher opens the dialog of `ACID and BASE`, created with 8 questions for 10 minutes, in the lesson log and removes two questions
- **THEN** the test holds 6 questions, its date is unchanged, and the icon says ready

#### Scenario: A template from the curriculum's page

- **WHEN** a teacher clicks the icon of `First Backend 3 - Queries` on the curriculum's page and enters a template
- **THEN** it is stored without a further button, and the dialog says that it holds for every class

#### Scenario: A closed year

- **WHEN** a teacher opens the lesson log of a closed school year
- **THEN** no dialog changes anything there

#### Scenario: A test's name

- **WHEN** a teacher clicks the name of the test `Quickie CDI`, whose sitting has not opened, in the lesson log
- **THEN** its dialog opens over the lesson log, and after Close the focus is on that name

#### Scenario: The page in a new tab

- **WHEN** the teacher clicks the same name with Ctrl or with the middle button
- **THEN** the test's page opens in a new tab, and no dialog opens

#### Scenario: From a homework to the gradebook

- **WHEN** a teacher opens the dialog of the homework `CDI 1`, due on 2026-11-09, by its name and chooses "Open in the gradebook"
- **THEN** the gradebook of the course's winter semester opens

#### Scenario: A test already written

- **WHEN** a teacher clicks the name of a test whose sitting is over
- **THEN** the test's page opens, with no dialog

#### Scenario: A running project

- **WHEN** the project `Web Shop` runs and a teacher clicks its name in a lesson between its two bricks
- **THEN** the dialog of `Web Shop` opens
