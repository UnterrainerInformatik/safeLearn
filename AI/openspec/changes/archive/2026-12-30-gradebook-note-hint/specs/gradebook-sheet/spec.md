## MODIFIED Requirements

### Requirement: A cell's note opens in a popover at the focused cell

The sheet SHALL give a note no room of its own: a cell holding a note SHALL show a small note mark beside its value, offering a pointer target of at least 24 × 24 px, and a cell without a note SHALL show nothing for it, except the outlined mark that offers a note where the sheet can be edited ("An empty cell offers its note"). Hovering the mark SHALL show the note's text. No column SHALL widen for its notes.

A cell's note field SHALL open in a popover beside the cell, at most for one cell at a time: the cell whose result field or note field has the focus. While a result field has the focus, the popover SHALL be open if the cell holds a note, so that the note can be read while entering the result, and closed if it holds none. The popover SHALL stand beside the cell, not over the cells of the same column below it, and SHALL stay within the screen. Its field SHALL be about 40 characters wide and SHALL grow with its text up to six lines high and scroll beyond that. Enter in it SHALL insert a line break and SHALL NOT move the focus. The field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field of the sheet, and leaving it SHALL save it as leaving any field does. When the focus leaves the cell, its popover SHALL close.

The note fields SHALL take part in arrow-key movement as they did in the active column: the right arrow at the end of a result field's text SHALL open the cell's popover, also for a cell without a note, and move the focus into its field; from there the right arrow at the end of its text SHALL move to the next column's result field. The left arrow SHALL move back the same way, at the start of the text. The up and down arrows SHALL move to the previous or next student's note field of the same column, opening that cell's popover, but only while the text cursor stands in the first or the last line of the note, so that they still move the cursor between its lines. Escape in a note field SHALL close the popover and put the focus back into the cell's result field.

An online-test column's result fields cannot be edited and the arrow keys pass over them. Clicking a cell of such a column, or its note mark, SHALL put the focus into that cell's note field, for every participant on the roster, whether they submitted an attempt or not. The same SHALL hold for any column: clicking a note mark SHALL put the focus into that cell's note field.

#### Scenario: Writing a note

- **WHEN** a teacher types 9 into a student's field of a homework column, presses the right arrow at the end of the text, types a note and presses the down arrow
- **THEN** 9 and the note are stored without any further save action, the focus is in the next student's note field of that column, the first student's popover is closed, and the first student's cell shows a note mark

#### Scenario: The sheet keeps its width

- **WHEN** a teacher puts the cursor into a result field of a homework column whose cells hold notes
- **THEN** the sheet is as wide as before, and only the focused cell's note is open, beside it

#### Scenario: Reading the note while entering points

- **WHEN** a student's cell of a test column holds a four-line note and the teacher moves into that student's points field with the down arrow
- **THEN** the popover beside the cell shows all four lines, and moving on with the down arrow to a student without a note closes it

#### Scenario: Removing a note

- **WHEN** a teacher empties a cell's note field and leaves it
- **THEN** the note no longer exists, the cell's value is unchanged, and the cell shows no note mark

#### Scenario: Back to the value

- **WHEN** the focus is in a cell's note field and the teacher presses Escape
- **THEN** the note is saved, the popover is closed, and the focus is in the cell's result field

#### Scenario: A note on an online test

- **WHEN** a student missed the online test `HTTP caching` and a teacher clicks that student's cell of the test's column and types "Ill, make-up on 12 Dec"
- **THEN** the focus is in the cell's note field in its popover, the note is stored, and the cell still shows no result and cannot be typed into

#### Scenario: Two lines in a note

- **WHEN** a teacher types "You forgot GreetingService.java (-1)", presses Enter and types "Otherwise great."
- **THEN** the note is stored on two lines, and pressing the up arrow on the second line moves the cursor to the first line instead of to the previous student

#### Scenario: An empty cell at rest

- **WHEN** a cell holds no note, the pointer is elsewhere and the focus is in another cell
- **THEN** the cell shows no note mark, neither filled nor outlined

## ADDED Requirements

### Requirement: An empty cell offers its note

Where the sheet can be edited, a cell without a note SHALL show the note mark as an outline while the pointer is over the cell or the focus is in the cell's result field, and at no other time. The outlined mark SHALL stand where the filled mark stands, in the same colour, and SHALL differ from it by its shape - an outline for "no note yet", filled for "holds a note" - not by colour alone. It SHALL be shown for every column a note can be set in, an online test's column included.

Choosing the outlined mark SHALL open the cell's note popover with the focus in its note field, as the right arrow at the end of the result field does. Hovering it SHALL name the action and the key: "Add note (→)" ("Notiz hinzufügen (→)"). Its accessible name SHALL name the student and the column. Like the filled mark, it SHALL NOT be a stop of the Tab key.

The outlined mark SHALL offer a pointer target of at least 16 × 16 px in the cell's corner and no more than 24 × 24 px, and a click on the rest of the result field SHALL put the cursor into the field as before. Showing or hiding it SHALL NOT change the width or height of the cell, its column or its row, and SHALL NOT move the result.

Once the cell's note is saved, the mark SHALL be the filled one. When a note field is left empty, the cell SHALL again offer the outlined mark under the same conditions. Where the sheet cannot be edited - a closed school year, the row of a student who left - no outlined mark SHALL be shown.

#### Scenario: Hovering an empty cell

- **WHEN** a teacher moves the pointer over a student's cell of the short-test column `Quickie 3`, which holds 5 points and no note
- **THEN** the cell shows the outlined note mark in its corner, the column is as wide as before, and the 5 stands where it stood

#### Scenario: Adding a note with the pointer

- **WHEN** the teacher clicks that outlined mark and types "Redo task 2"
- **THEN** the note popover is open beside the cell with the focus in its field, the note is stored, and the cell shows the filled mark

#### Scenario: The focused cell

- **WHEN** a teacher moves with the down arrow into the result field of a cell without a note
- **THEN** that cell shows the outlined mark, the cell left shows none, and no popover is open

#### Scenario: Clicking into the result

- **WHEN** a teacher clicks on the digits of an empty cell's result while its outlined mark is shown
- **THEN** the cursor is in the result field and no popover opens

#### Scenario: A note left empty

- **WHEN** a teacher opens the note field of an empty cell by the outlined mark, types nothing and presses Escape
- **THEN** no note is stored, the focus is in the result field, and the cell shows the outlined mark again

#### Scenario: A closed year

- **WHEN** a teacher hovers a cell without a note in the sheet of a closed school year
- **THEN** no note mark is shown

### Requirement: The sheet's line names the keys for notes

Where the sheet can be edited, the line above the sheet ("The sheet's head shows one line of actions") SHALL show a short key hint that follows the focus. While the focus is in a result field, it SHALL read "→ Note" ("→ Notiz"). While the focus is in a cell's note field, it SHALL read "Esc back · ↑ ↓ next student" ("Esc zurück · ↑ ↓ nächster Schüler"). While the focus is anywhere else, the line SHALL show no key hint. The hint SHALL be set as secondary text.

The hint appearing, changing or disappearing SHALL NOT change the line's height and SHALL NOT move the line's other items. The hint SHALL NOT be announced as it changes; the same keys SHALL be told in the sheet's explanation behind the help control. Where the sheet cannot be edited, no key hint SHALL be shown.

#### Scenario: In a result field

- **WHEN** a teacher puts the cursor into a student's points field of a homework column
- **THEN** the line above the sheet reads "→ Notiz" beside the save status, and the save status and "Gewichtung" stand where they stood

#### Scenario: In a note field

- **WHEN** the teacher presses the right arrow at the end of that field's text
- **THEN** the focus is in the cell's note field and the line reads "Esc zurück · ↑ ↓ nächster Schüler"

#### Scenario: Outside the sheet

- **WHEN** the teacher then clicks the page's title
- **THEN** the line shows no key hint

#### Scenario: A note on an online test

- **WHEN** a teacher clicks a student's cell of an online test's column
- **THEN** the focus is in the cell's note field and the line reads "Esc zurück · ↑ ↓ nächster Schüler"
