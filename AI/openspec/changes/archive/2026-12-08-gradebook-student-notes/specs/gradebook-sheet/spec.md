## ADDED Requirements

### Requirement: Private note and feedback are written in the sheet

Each student's row SHALL carry, beside the override, a notes button for the shown semester's private note and feedback (`gradebook`). The button SHALL show which of the two exist: one mark for the private note and another for the feedback. Each mark SHALL be visibly filled while its text exists and SHALL be distinct from the other without colour alone. Hovering the button SHALL show the existing texts, each labelled with its kind.

Choosing the button SHALL open a row directly under the student's row with two labelled multi-line fields: the private note and the feedback, holding the semester's texts. The feedback's label SHALL say that the student sees it, and the private note's label SHALL say that only teachers see it. Choosing the button again SHALL close the row. Several such rows SHALL be able to be open at once, and opening one SHALL NOT move the focus out of any other. The fields SHALL stay in view when the sheet is scrolled horizontally. They SHALL grow with their text up to six lines high and scroll beyond that. Enter SHALL insert a line break. The fields SHALL NOT take part in the arrow-key movement between result fields. Each field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field of the sheet, and leaving it SHALL save it as leaving any field does. Once a field is saved, the row's marks SHALL show the new state.

Where the sheet cannot be edited, the button SHALL appear only in rows holding a text, and the opened row SHALL show the texts without fields. Either way, the texts SHALL be readable without hovering, also on a touch screen.

#### Scenario: Writing feedback for a student

- **WHEN** a teacher chooses the notes button of a student without either text, types "Gut gemacht!" into the feedback field and leaves it
- **THEN** the feedback is stored without any further save action, the private note is still empty, and the row's feedback mark is filled

#### Scenario: Going down the class

- **WHEN** a teacher opens the notes row of one student, writes a private note, and opens the notes row of the next student
- **THEN** both notes rows are open, the first student's private note is saved, and the focus can go into the second student's fields

#### Scenario: Reading on a tablet

- **WHEN** a teacher on a tablet taps the notes button of a student who has a private note
- **THEN** the private note's text is shown under the student's row

#### Scenario: Another semester

- **WHEN** a student has feedback in the winter semester and none in the summer, and a teacher switches the sheet to the summer
- **THEN** the row's feedback mark is empty, and the opened notes row shows the summer's texts

## REMOVED Requirements

### Requirement: A comment is visible in the sheet

**Reason**: The single semester comment is split into a private note and feedback (`gradebook`, "A semester holds a private note and feedback"). The sheet now shows and edits both texts, so this requirement is replaced by "Private note and feedback are written in the sheet".
**Migration**: Existing comments become the private note or the feedback by their visibility. The sheet's comment mark becomes the notes button.
