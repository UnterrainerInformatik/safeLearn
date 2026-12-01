## ADDED Requirements

### Requirement: The bar's creation dialogs keep their actions in view

Every dialog the bar opens to create a school year, a class or a course SHALL have a heading at the top, its content in the middle, and an action row at the bottom. The action row SHALL hold the button that creates the record, the button that closes the dialog without creating anything, and the line that reports an error from creating. The dialog SHALL never be taller than the window. Whatever the content's length, the heading and the action row SHALL stay inside the window, and only the content in the middle SHALL scroll when it does not fit. A date field's calendar in the new school year's dialog SHALL stay fully visible when it opens, also where it reaches past the dialog's edge.

#### Scenario: A long class in a low window

- **WHEN** an admin opens the new class dialog in a window 600 pixels high, lets it show the directory's members of a class with 30 or more students, and the teacher list is shown below
- **THEN** the create button and the cancel button are both inside the window without scrolling, and the content between heading and action row can be scrolled to its last teacher

#### Scenario: Cancel always reachable

- **WHEN** the new class dialog's content is taller than the window
- **THEN** activating the cancel button closes the dialog without creating a class

#### Scenario: A refusal is visible

- **WHEN** the content of the new class dialog is scrolled to its top and creating is refused because the class already exists
- **THEN** the refusal appears in the action row, inside the window

#### Scenario: The calendar of a new school year

- **WHEN** a teacher opens the new school year dialog and opens the calendar of its last date field
- **THEN** the calendar is shown in full and is not cut off by the dialog's edge
