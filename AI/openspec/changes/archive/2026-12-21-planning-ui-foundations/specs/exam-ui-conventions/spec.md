## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Actions stand at the structure they act on

An action SHALL be placed at the structure it acts on: a record's actions in that record's head, a list's "new" action at the list, and a page's main action above the content it applies to. No action SHALL be reachable only through a line at the end of a page. A message about an action's outcome SHALL be shown next to that action; on the planning pages, whose grids and lists are longer than a window, it SHALL be shown in the notice layer instead (`A refusal on a planning page is shown in the notice layer`).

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
