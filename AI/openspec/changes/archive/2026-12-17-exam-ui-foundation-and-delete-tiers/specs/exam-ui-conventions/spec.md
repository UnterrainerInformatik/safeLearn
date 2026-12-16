## ADDED Requirements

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

**Final, with student data.** The action SHALL open a dialog of the page that names the object, lists what is lost or changed for students with its number, and says that it cannot be undone. Its confirming button SHALL be in the danger style and SHALL name the action. The focus SHALL start on the button that cancels. A refusal SHALL be shown in the dialog. These are:
- discarding a test, and deleting a test somebody has begun;
- ending a sitting, rescheduling a sitting with attempts, and deleting an attempt;
- removing a question from a test somebody has begun;
- deleting a gradebook column or project with results or notes;
- deleting a course, a class or a school year, and closing a school year;
- removing the records of students whose retention period has passed, and deleting photos.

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

#### Scenario: No browser dialog

- **WHEN** a teacher uses any action of the three tiers
- **THEN** the browser's own confirmation does not open

### Requirement: An action that can be taken back offers Undo

After an action of the first tier the page SHALL show a notice that says what was done and offers Undo. The notice SHALL stay for eight seconds, and longer while it has the pointer or the focus. It SHALL be announced to assistive technology without taking the focus. Undo SHALL restore the state before the action, including everything the action removed with it. Only the person who did the action SHALL be able to undo it, once. An undo that is no longer possible, because the time has passed or the data has changed since, SHALL be refused with the reason and SHALL change nothing.

#### Scenario: Undoing a removed question

- **WHEN** a teacher removes the second of five questions, with weight 3, from a test nobody has begun and chooses Undo
- **THEN** the test holds five questions again, the restored one in second place with weight 3

#### Scenario: The test has begun

- **WHEN** a teacher removes a question, the first student starts the test, and the teacher then chooses Undo
- **THEN** the undo is refused with the reason, and the test stays as it is

#### Scenario: Reading the notice

- **WHEN** a teacher keeps the pointer on the notice for twenty seconds
- **THEN** the notice is still there and Undo still works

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: One way to confirm a destructive action

**Reason**: One question for every damage let a double click delete at once and made discarding 20 results as easy as taking a student off a list.

**Migration**: "Destructive actions are confirmed according to their damage" and "An action that can be taken back offers Undo" take its place; every action of the old list is assigned to a tier there.
