# exam-ui-conventions Specification

## Purpose
Defines how the exam module presents what a teacher can do on its pages, so every page shows its actions at first glance, in one style, at the structure they act on, and asks before destroying anything in one way only.

## Requirements

### Requirement: Actions are buttons in one style

Every element of the module that triggers an action or opens a tool SHALL be a button in the module's button style, never a plain text link or a muted line. A link SHALL remain only where it leads to a page about a named thing, such as a test's, class's or student's name. Each page SHALL mark at most one primary action per section in the primary style. An element that triggers an action SHALL NOT be styled as a link. Actions SHALL NOT be shown with reduced opacity unless they are disabled.

#### Scenario: The pool's tools

- **WHEN** a teacher opens the question pool and previews a question
- **THEN** Edit, New question and Import questions are buttons in the module's style, and none of them is a text link

#### Scenario: Back to the pool

- **WHEN** a teacher opens the question editor, the import or a question page
- **THEN** the way back to the pool is a button

#### Scenario: Primary actions

- **WHEN** a teacher sees Create test, Import n questions, Mark as reviewed or Make current
- **THEN** that button is drawn in the primary style

#### Scenario: A test's name stays a link

- **WHEN** a teacher looks at the list of online tests
- **THEN** each test's name is a link to its page, and every action in the list is a button

### Requirement: Actions stand at the structure they act on

An action SHALL be placed at the structure it acts on: a record's actions in that record's head, a list's "new" action at the list, and a page's main action above the content it applies to. No action SHALL be reachable only through a line at the end of a page. An action that finishes a choice made in a list MAY stand in a line at the foot of that list instead, provided the line is in view without scrolling however long the list is. A message about an action's outcome SHALL be shown next to that action; on the planning pages, whose grids and lists are longer than a window, it SHALL be shown in the notice layer instead (`A refusal on a planning page is shown in the notice layer`).

#### Scenario: Deleting a test

- **WHEN** a teacher opens an unwritten test with ten questions
- **THEN** Delete test… stands with Rename in the menu at the end of the test's action line, in the head above the questions

#### Scenario: A refusal at its action

- **WHEN** the server refuses a change of a sitting
- **THEN** the reason is shown at that sitting, not under the rename form

#### Scenario: Courses of a class

- **WHEN** a teacher opens a class's page
- **THEN** its courses are listed with a `+ Course` button in that list

#### Scenario: Importing

- **WHEN** a file has been checked and its preview is shown
- **THEN** the Import n questions button stands above the preview tables

#### Scenario: A new test from the list

- **WHEN** a teacher opens the online tests of a course
- **THEN** the list offers a New test button that leads to assembling a test for that course in the pool

#### Scenario: Choosing questions in the pool

- **WHEN** a course is chosen in the bar and a teacher looks at the pool's list
- **THEN** every row shows a checkbox that is ticked exactly while the question is chosen for the test

#### Scenario: Finishing a choice at the foot of its list

- **WHEN** a teacher has chosen questions in the pool for a test of a course
- **THEN** Create test stands in the line at the foot of the list, in view without scrolling, and a refusal of it is shown in that line

### Requirement: Empty states lead to the next step

A page or section that is empty because a record is missing SHALL offer, as a button, the action that creates that record, where the teacher may perform it.

#### Scenario: No school year

- **WHEN** a teacher opens the module before any school year exists
- **THEN** the page offers a button that creates the first school year

#### Scenario: Empty roster

- **WHEN** a teacher opens the gradebook of a course whose class has nobody on its roster
- **THEN** the page offers a button that leads to the class's roster

### Requirement: Every field saves as it changes

Every editable field of the module's teacher pages SHALL be saved as it changes, including the grading scale, which SHALL be saved whenever its thresholds form a valid scale and SHALL show why it is not saved while they do not. Every page with such fields SHALL show one save status near its top, which SHALL say whether everything is saved, a value is being saved, or how many fields are not saved. With fields that are not saved, it SHALL lead to the first of them. A refused value SHALL stay in its field, and the reason SHALL be shown as text at the field and be tied to it for assistive technology, not only as a tooltip. In a table the reason SHALL NOT change the height of the rows.

#### Scenario: The grading scale

- **WHEN** a teacher changes the threshold of grade 2 to a valid value and leaves the field
- **THEN** the scale is stored without a Save button

#### Scenario: The student's page in a course

- **WHEN** a teacher opens a student's page in a course
- **THEN** the page says that everything is saved

#### Scenario: A refused result

- **WHEN** a teacher enters 99 in a column with a maximum of 48
- **THEN** the field keeps 99 and shows the reason as text, and the page's status says that 1 field is not saved
- **WHEN** the teacher chooses that status
- **THEN** the focus is on the refused field

#### Scenario: Corrected

- **WHEN** the teacher then enters 40
- **THEN** the reason disappears and the status says that everything is saved

### Requirement: One wording for one thing

The module SHALL use one label for one thing in each language: the same name for the gradebook in the bar and on its page, the same name for the whole year in the bar and in the gradebook, the same name for a question type in the pool and in the editor, and the course's language named in the reader's language. Labels and headings SHALL be in sentence case. An English text SHALL NOT contain German words, except names.

#### Scenario: The whole year

- **WHEN** a teacher chooses the whole year in the bar and opens the gradebook
- **THEN** the bar and the gradebook's heading use the same name for it

#### Scenario: A test's language in English

- **WHEN** a teacher reading in English opens a test of a German course
- **THEN** the test's head names the course's language as German

### Requirement: Rows are coloured by what they mean

Where a row of one of the module's tables stands for one value that matters most for it (a grade, a test's state, a participant's status), the row SHALL be coloured by that value, from one shared set of row colours:
- **good** (green): a good outcome or something completed;
- **bad** (red): a failing outcome, or something happening right now that needs attention;
- **warn** (amber): something that will need attention soon, or a flag to look at;
- **info** (slate): something later, or not taking part;
- **neutral**: no colour.

A row or element that stands for a grade SHALL instead take that grade's own colour, one per grade: **1** light green, **2** dark green, **3** yellow, **4** orange, **5** red; without a grade it SHALL stay neutral. The five grade colours SHALL be told apart from one another at a glance, in light and in dark mode, and SHALL NOT change the tones above.

A coloured row SHALL show a tint across the whole row and a stripe of the same hue at its left edge. A flag that does not judge the row SHALL show the stripe only. Each tone SHALL have its own values for light and dark mode, with text staying readable on the tint. The tint SHALL also cover cells that stay in place when the table scrolls horizontally.

The colour SHALL NOT be the only carrier of the meaning. The row SHALL say it in words, through the value it shows (such as the grade) or as its tooltip, and a table whose rows do not show the value itself SHALL have a legend naming the colours. The marked row SHALL keep its own highlight over the tint, and its stripe SHALL stay visible. A cell with a colour of its own, such as a Matura candidate's name, SHALL keep it. A table whose rows already carry colours of their own (the attendance table's handout groups, the question pool's chosen and unreviewed questions) SHALL keep them and not take on these colours.

#### Scenario: The marked row

- **WHEN** a teacher clicks a row coloured red
- **THEN** the row shows the marked highlight, and the red stripe stays at its left edge

#### Scenario: Dark mode

- **WHEN** a teacher reading in dark mode opens a table with green, red, amber and slate rows
- **THEN** every tint is a dark variant of its hue, and the text on it reads as on any other row

#### Scenario: Five grades, five colours

- **WHEN** a teacher opens a table with rows for the grades 1 to 5
- **THEN** the rows are light green, dark green, yellow, orange and red, in light and in dark mode

#### Scenario: A sideways-scrolled table

- **WHEN** a teacher scrolls the gradebook sheet sideways
- **THEN** the student's name, proposal and grade, which stay in place, show the row's tint like the cells that scroll

### Requirement: Destructive actions are confirmed according to their damage

Every action that deletes, removes, overwrites or withdraws something on the module's teacher pages SHALL belong to exactly one of three tiers.

**Can be taken back.** The action SHALL be carried out at once, without a question, and SHALL be offered to be undone. These are:
- taking a student off a roster;
- taking a teacher off a class;
- removing a question from a test that nobody has begun;
- removing a bench from a class's seating plan.

**Final, without student data.** The action SHALL need a second activation of the same button, whose label after the first SHALL say what the second one does. A second activation SHALL count only when at least 400 ms have passed since the previous one. The button SHALL fall back to its first state when the teacher activates anything else, presses Escape, or after a few seconds. These are:
- deleting a scheduled sitting, a test nobody has begun, a gradebook column or project without results and notes, an empty category, a question, or a seating plan;
- taking back an import;
- removing a student's link to a submission account;
- overwriting groups, dropping a sitting's own seats, ending a project, and taking back a release.

**Final, with student data or with records shared among teachers.** The action SHALL open a dialog of the page that names the object, lists what is lost or changed, for students or for the courses of other teachers, with its number, and says that it cannot be undone. Its confirming button SHALL be in the danger style and SHALL name the action. The focus SHALL start on the button that cancels. A refusal SHALL be shown in the dialog. These are:
- discarding a test, and deleting a test somebody has begun;
- ending a sitting, rescheduling a sitting with attempts, and deleting an attempt;
- removing a question from a test somebody has begun;
- deleting a gradebook column or project with results or notes;
- deleting a course, a class or a school year, and closing a school year;
- removing the records of students whose retention period has passed, and deleting photos;
- deleting a curriculum (`curriculum`) and deleting a lesson plan (`lesson-forecast`), which every teacher shares.

The module SHALL NOT use the browser's own dialogs. Neither a double click nor a held key SHALL carry out an action of the second or third tier. Releasing an attempt's browser binding SHALL NOT ask for confirmation.

#### Scenario: A double click

- **WHEN** a teacher double-clicks Delete at a scheduled sitting
- **THEN** nothing is deleted, and the button says that another click deletes the sitting

#### Scenario: The second click

- **WHEN** the teacher clicks that button again a second later
- **THEN** the sitting is deleted

#### Scenario: A held key

- **WHEN** a teacher holds Enter on Delete at a scheduled sitting
- **THEN** nothing is deleted

#### Scenario: Changing one's mind

- **WHEN** a teacher arms Delete at a sitting and then clicks elsewhere on the page
- **THEN** the button shows Delete again and a later single click does not delete

#### Scenario: A column with results

- **WHEN** a teacher deletes a gradebook column with 20 results and 3 notes
- **THEN** a dialog names the column, the 20 results and the 3 notes, with the focus on Cancel, and nothing is deleted until its confirming button is used

#### Scenario: A column without results

- **WHEN** a teacher deletes a gradebook column without results and notes
- **THEN** a second click on the same button deletes it, and no dialog asks

#### Scenario: Cancelling the dialog

- **WHEN** a teacher opens the dialog for discarding a test and presses Escape
- **THEN** the dialog closes, nothing is deleted, and the focus is back on the button that opened it

#### Scenario: A shared record

- **WHEN** a teacher chooses Delete for a lesson plan that two courses chose
- **THEN** the danger dialog opens with the focus on Cancel and names both courses, and no second click on a button deletes it

#### Scenario: No browser dialog

- **WHEN** a teacher uses any action of the three tiers
- **THEN** the browser's own confirmation does not open

### Requirement: An action that can be taken back offers Undo

After an action of the first tier the page SHALL show a notice that says what was done and offers Undo. The notice SHALL stay for eight seconds, and longer while it has the pointer or the focus. It SHALL be announced to assistive technology without taking the focus. Undo SHALL restore the state before the action, including everything the action removed with it. Only the person who did the action SHALL be able to undo it, once. An undo that is no longer possible, because the time has passed or the data has changed since, SHALL be refused with the reason and SHALL change nothing.

Undo SHALL be reachable by keyboard from wherever the focus is: while a notice offers Undo, Ctrl+Z, or Cmd+Z on a Mac, SHALL do what the Undo of the newest notice does, unless the focus is in a field that takes text, where the key keeps undoing what was typed. The notice's button SHALL tell the key, also to assistive technology. Without a notice the key SHALL do nothing of the module's.

#### Scenario: Undoing a removed question

- **WHEN** a teacher removes the second of five questions, with weight 3, from a test nobody has begun and chooses Undo
- **THEN** the test holds five questions again, the restored one in second place with weight 3

#### Scenario: The test has begun

- **WHEN** a teacher removes a question, the first student starts the test, and the teacher then chooses Undo
- **THEN** the undo is refused with the reason, and the test stays as it is

#### Scenario: Reading the notice

- **WHEN** a teacher keeps the pointer on the notice for twenty seconds
- **THEN** the notice is still there and Undo still works

#### Scenario: Undo by key

- **WHEN** a teacher removes a block of a curriculum with the keyboard and presses Ctrl+Z three seconds later, the focus being on a neighbouring block's grip
- **THEN** the block is back at its place with its items

#### Scenario: The key in a field

- **WHEN** a teacher removes an item, types into a note's field and presses Ctrl+Z there
- **THEN** the field takes back what was typed, and the item stays removed

### Requirement: Fields, dialogs and tables share one style

Every text field, select, checkbox, multi-line field, dialog and table of the module's pages SHALL be drawn in the module's own style, in light and in dark mode, and never in the browser's default style. A text field or select SHALL be at least as high as a button, except a cell of a dense table, and SHALL use the page's text size. No field SHALL have a white background in dark mode. A dialog SHALL have a title, its content, and its actions at the lower right. A table SHALL separate its rows by lines, without a grid, and SHALL mark its head by bold text. An action that leads to another page SHALL look exactly like a button that acts.

#### Scenario: Dark mode

- **WHEN** a teacher opens the gradebook, a course's config sheet and the dialog for a new class in dark mode
- **THEN** every field and select has a dark background and legible text

#### Scenario: A field beside a button

- **WHEN** a teacher opens the dialog for a new class
- **THEN** its name field is at least as high as the button beside it

#### Scenario: A link that acts

- **WHEN** a page shows a button that acts beside one that leads to another page
- **THEN** both have the same colour, border and text without underline

### Requirement: Forms explain a field beside it

A form field SHALL have a visible label above it and, where it needs one, a hint below it. An example value SHALL stand in the hint and SHALL NOT be shown inside the empty field. A required field SHALL be marked as missing only after the teacher has left it or tried to submit the form.

#### Scenario: An example value

- **WHEN** a teacher opens the dialog for a new class
- **THEN** the name field is empty, and the hint below it gives `5AHIF` as an example

#### Scenario: A fresh form

- **WHEN** a teacher opens the form for a new project
- **THEN** no field is marked as missing
- **WHEN** they leave the date field empty and go on
- **THEN** the date field is marked, with the reason at the field

### Requirement: Explanations fold away

An explanation of how a page or section works SHALL stand behind a help control at the title of that section, folded away at first. Opening or closing it SHALL be remembered for that user in that browser. This SHALL cover at least how to use the gradebook, the keys of the question pool, and the explanations of projects, make-ups, offline tests, the config sheet and the column dialog. A short hint that a decision depends on, such as who sees a text, SHALL stay visible at its field.

#### Scenario: The gradebook

- **WHEN** a teacher opens the gradebook for the first time
- **THEN** the explanation of its keys is folded away, and a help control at the title opens it

#### Scenario: Remembered

- **WHEN** a teacher opens the pool's key help and loads the page again
- **THEN** it is still open

### Requirement: Controls are large enough and named

Every control of the module's teacher pages SHALL offer a pointer target of at least 24 × 24 CSS pixels, except a link within a text. A control that shows only a symbol SHALL use an icon from the module's one icon set and SHALL have an accessible name that says what it does.

#### Scenario: Symbols in the gradebook

- **WHEN** a teacher opens the gradebook with an unreleased column, a note and an evaluation
- **THEN** each of these controls is at least 24 × 24 px and is announced with its purpose

### Requirement: A refusal on a planning page is shown in the notice layer

On the page of a curriculum, of a lesson plan and of a lesson log, an action that is refused and belongs to no field (adding, removing, moving, pushing, pulling, an action of a menu) SHALL tell its reason in the fixed notice layer at the page's lower edge, the one that holds the Undo notices, so that it is in view wherever the page is scrolled. It SHALL NOT be written into a place of the page that can lie outside the window.

The refusal SHALL be announced to assistive technology at once, without taking the focus. It SHALL stay until the teacher closes it with its own button or with Escape while it holds the focus, or until the page's next action succeeds; it SHALL NOT disappear by time alone. It SHALL be told apart from an Undo notice by more than its colour. Several notices SHALL stand above each other.

A value a field refuses SHALL stay at its field as before (`Every field saves as it changes`), and a refusal inside a dialog in that dialog.

#### Scenario: A move refused far down a lesson log

- **WHEN** a teacher has scrolled a lesson log to June, drags an entry onto a lesson, and the server refuses the move
- **THEN** the reason appears at the lower edge of the window without the page scrolling, and nothing is written at the top of the page

#### Scenario: It stays until it is read

- **WHEN** the teacher does nothing for a minute after the refusal
- **THEN** the refusal is still shown

#### Scenario: The next action succeeds

- **WHEN** the teacher then drags the entry onto another lesson and the move is stored
- **THEN** the refusal is gone and the notice of the move offers Undo

#### Scenario: A refused field

- **WHEN** a teacher empties a block's title on a curriculum's page
- **THEN** the reason stands at that field, and the notice layer shows nothing

### Requirement: A field's unsent text survives a redraw

When a page of the module draws itself again while a teacher has typed into a field what is not yet stored or sent (after an answer of the server, after another action of the page, when the clock changes a lesson's look), the field SHALL hold the same text afterwards, with the focus and the cursor where they were when the field had the focus. The page's save status SHALL NOT say that everything is saved while a field that stores what is typed into it holds text that is not stored.

#### Scenario: A week's note and an Undo

- **WHEN** a teacher types `Grade conference` into the field for a new note of a week, does not confirm it, and chooses Undo in the notice of an earlier move, which draws the grid again
- **THEN** the field still reads `Grade conference`

#### Scenario: Typing while a lesson ends

- **WHEN** a teacher is typing into the field for a new text of a lesson and another lesson ends by the clock
- **THEN** the field keeps the text, the focus and the cursor's place
