## MODIFIED Requirements

### Requirement: The active column opens its notes, every other column shows only a mark

The sheet SHALL give a note no room of its own while its column is not in use: a cell holding a note SHALL show a small note mark beside its value, and a cell without a note SHALL show nothing for it. Hovering the mark SHALL show the note's text. The column holding the focus - the active column - SHALL show, for every student, a note field directly right of the student's result field, about 40 characters wide, holding the cell's note. In a row that is not marked, the field SHALL be one line high. In the marked row, the field SHALL be expanded: it SHALL grow with its text up to six lines high and scroll beyond that, whether the focus is in the note field or in another field of that row. The field SHALL take a text with line breaks: Enter SHALL insert a line break, as in any multi-line text field, and SHALL NOT move the focus. The field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field of the sheet, and leaving it SHALL save it as leaving any field does. When the focus leaves the column, its note fields SHALL close again and the column SHALL show only its marks. There SHALL be no popup and no separate button for a note.

In the active column, the note fields SHALL take part in arrow-key movement like result fields: the right arrow at the end of a result field's text SHALL move to the same cell's note field, and from there, at the end of its text, to the next column's result field. The left arrow SHALL move back the same way, at the start of the text. The up and down arrows SHALL move to the previous or next student's note field of the same column, but only while the text cursor stands in the first or the last line of the note, so that they still move the cursor between its lines.

An online-test column's result fields cannot be edited and the arrow keys pass over them. Clicking a cell of such a column, or its note mark, SHALL make it the active column and put the focus into that student's note field, for every participant on the roster, whether they submitted an attempt or not. The same SHALL hold for any column: clicking a note mark SHALL put the focus into that cell's note field.

#### Scenario: Writing a note

- **WHEN** a teacher types 9 into a student's field of a homework column, presses the right arrow at the end of the text, types a note and presses the down arrow
- **THEN** 9 and the note are stored without any further save action, the focus is in the next student's note field of that column, and the first student's cell shows a note mark

#### Scenario: Leaving the column

- **WHEN** the focus moves from a homework column into a field of another column
- **THEN** the homework column's note fields close, its cells holding a note show the note mark, and the other column now shows its note fields

#### Scenario: Removing a note

- **WHEN** a teacher empties a cell's note field and leaves it
- **THEN** the note no longer exists, the cell's value is unchanged, and the cell shows no note mark once its column is no longer active

#### Scenario: A note on an online test

- **WHEN** a student missed the online test `HTTP caching` and a teacher clicks that student's cell of the test's column and types "Ill, make-up on 12 Dec"
- **THEN** the focus is in the cell's note field, the note is stored, and the cell still shows no result and cannot be typed into

#### Scenario: Two lines in a note

- **WHEN** a teacher types "You forgot GreetingService.java (-1)", presses Enter and types "Otherwise great."
- **THEN** the note is stored on two lines, and pressing the up arrow on the second line moves the cursor to the first line instead of to the previous student

#### Scenario: Reading the note while entering points

- **WHEN** a student's cell of a test column holds a four-line note and the teacher clicks into that student's points field
- **THEN** the row is marked, the cell's note field is about 40 characters wide and shows all four lines, and the note fields of the other students in that column are one line high

#### Scenario: Moving down the column

- **WHEN** the focus is in a student's points field of the active column and the teacher presses the down arrow
- **THEN** the next student's row is marked and its note field is expanded, and the previous student's note field is one line high again
