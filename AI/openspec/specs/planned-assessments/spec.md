# planned-assessments Specification

## Purpose
Turns the homework, short tests, tests, projects and online tests a curriculum plans into real graded work of a course at the moment their lesson enters the lesson log, with sensible defaults, and tells everywhere what is still missing.

## Requirements

### Requirement: Red items of a curriculum are planned graded work

An item of a curriculum, and the first entry of its page in a lesson plan, SHALL be planned graded work when its page's kind (`material-names`) is `HW` (homework), `STST` (short test), `MTST` (test) or `PROJ` (project). It SHALL always have its page, the template of its paper; the page MAY still be empty, and its title SHALL be the page's title. An online test (`curriculum`) SHALL be planned graded work without a page. A later entry of the same page in a lesson plan, and a page of any other kind, SHALL stay a page. Pages a lesson log held before SHALL stay pages.

The pages themselves SHALL stay where they are in the corpus, under their own permissions.

#### Scenario: Four types in one block

- **WHEN** a block holds `(02) CDI (HW)`, `(02) Quickie CDI (STST)`, `(02) CDI (HAND)` and the online test `CDI`
- **THEN** the first two and the last are planned graded work, and `CDI (HAND)` is a page

#### Scenario: Discussed again

- **WHEN** a lesson plan holds `(02) CDI (HW)` in lesson 12 and again in lesson 20 with the note `Korrektur`
- **THEN** lesson 12 plans the homework and lesson 20 shows the page

### Requirement: A planned item carries its settings for every class

A planned item SHALL be able to carry a template repository, a duration of 1 to 600 minutes (short test, test, online test) and a project's length in days. They SHALL belong to the curriculum, hold for every course that uses it, and be the same wherever the same page stands in it. An empty template SHALL mean that none is needed. A change SHALL NOT alter graded work that was created already.

An online test SHALL name its units, each a category of the question pool. For the presentations of the curriculum the page SHALL propose the categories whose place in the pool matches their year, topic folder and unit number, and SHALL store only what the teacher chose. Its usable questions SHALL be those of its categories and the categories below them that are neither retired nor free text.

#### Scenario: One template, two classes

- **WHEN** a teacher sets the template of `First Backend 3 - Queries` in `WMC 4`, and `4AHIF` and `4BHIF` take it over later
- **THEN** both homework are created with that template

#### Scenario: Units from the slides

- **WHEN** a teacher adds an online test to a block that holds `TOPICS/WMC 5/(01) Architecture/(01) ACID, BASE and Event Sourcing (PRES).md`
- **THEN** the category `WMC 5 / Architecture / (01) ACID, BASE and Event Sourcing` is proposed with its 6 questions

### Requirement: Planned graded work is created in its lesson without asking

Taking over a lesson that shows planned graded work (`lesson-forecast`), and dropping such an item from the panel into a lesson of the lesson log that takes place, SHALL create it for the course at once:

- a homework as `lesson-forecast` says;
- a short test as an offline short test with its page as handout and a sitting that starts 10 minutes after the lesson and lasts 20 minutes;
- a test as an offline test with its page as handout and a sitting from the lesson's start to the end of the course's lessons that follow it directly that day;
- an online test with all usable questions of its units, opening 5 minutes after the lesson starts, with 10 minutes to write;
- a project with its page as handout, its planned start on the lesson's date and due 28 days later, at the latest at the end of the school year.

A duration or length of the item SHALL replace the default. Name and handout SHALL follow each other as for graded work created by hand. No offline test and no project SHALL be started by this. Undo SHALL remove what was created and SHALL be refused, with the reason, once it was started or holds an attempt, a result or a note.

When it cannot be created yet - no usable question, its gradebook category not in use, no student on the roster, its time already over - it SHALL wait in the lesson as a brick that says what is missing, SHALL move with the lesson's entries, SHALL NOT be marked as held, and SHALL offer "Create now". Dropping a test onto a lesson that is over SHALL be refused.

Pushing and pulling SHALL NOT move a created test's sitting.

#### Scenario: A short test

- **WHEN** a teacher drops `(02) Quickie CDI (STST)` into the lesson of Monday 2027-01-11, period 1, which starts at 08:00
- **THEN** the short test `Quickie CDI` exists with that page as handout and a sitting from 08:10 for 20 minutes, and its brick stands in that lesson

#### Scenario: A test over two lessons

- **WHEN** the course has periods 4 and 5 directly after each other on Monday and a teacher takes over a `MTST` page shown in period 4
- **THEN** the sitting runs from the start of period 4 to the end of period 5, and the test says that its duration is still to be confirmed

#### Scenario: All questions

- **WHEN** the online test `ACID and BASE` names a unit with 6 usable questions and is taken over in a lesson that starts at 10:00
- **THEN** the test holds the 6 questions and opens at 10:05

#### Scenario: No questions yet

- **WHEN** the unit of the online test `JPA Queries` has no usable question and its lesson is taken over
- **THEN** no test is created, its brick waits in the lesson and says that the questions are missing, and once the pool holds some "Create now" creates it

#### Scenario: Undo

- **WHEN** a teacher takes over a lesson with a short test and presses Undo
- **THEN** the test, its sitting and its gradebook column are gone, and the lesson shows the lesson plan again

### Requirement: What is missing is told

Graded work SHALL count as still to configure while one of these holds, and as ready otherwise:

- its page no longer exists or holds no text besides headings, directives and comments;
- a variable of its handout has no value, once it is created;
- a test's duration is neither set on the item nor confirmed in the course;
- an online test names no unit, has no usable question, or has more than one question per 1.5 minutes of its duration and the teacher has not chosen to keep all;
- a created project's due date and groups are not confirmed, or in a bound course its kind of repository is not chosen;
- its assignment could not be created.

In a curriculum and in a lesson plan only what does not depend on a course SHALL be judged. An online test with too many questions SHALL be created with its date nevertheless.

#### Scenario: Too many questions

- **WHEN** the online test `ACID and BASE` was created with 8 questions for 10 minutes
- **THEN** it says that 8 questions are many for 10 minutes and that 12 would suit them, and it is ready once the teacher has taken two out, set 12 minutes, or chosen to keep all

#### Scenario: Six questions fit

- **WHEN** an online test was created with 6 questions for 10 minutes
- **THEN** it does not say that the questions are many

#### Scenario: An empty paper

- **WHEN** a curriculum holds `(03) Test 1 (MTST)`, whose file holds only its heading
- **THEN** the item says that its file is still empty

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

### Requirement: Planned graded work is taken out of one course

A planned or waiting piece of graded work in a lesson log SHALL offer "Not in this class". It SHALL then no longer be shown in that lesson log, SHALL NOT count for how far the class is, and SHALL stand in the panel as not used. The lesson plan and every other course SHALL stay as they are. Dragging the item into a lesson SHALL bring it back and create it. For graded work that is created already it SHALL be offered while Undo of its creation would be allowed, and SHALL delete it after a confirmation that names it. Each SHALL offer Undo.

#### Scenario: One class without the short test

- **WHEN** a teacher chooses "Not in this class" on the planned `Quickie CDI` in the lesson log of `4BHIF`
- **THEN** it is gone from that lesson log and not used in its panel, and `4AHIF`, which uses the same lesson plan, still shows it

#### Scenario: Back again

- **WHEN** the teacher later drags `Quickie CDI` from the panel into a lesson of `4BHIF`
- **THEN** the short test is created in that lesson
