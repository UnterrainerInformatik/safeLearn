## MODIFIED Requirements

### Requirement: The menu offers the administration pages to a session acting as a teacher

The settings menu SHALL show a section **Administration** with one button per administration page (**Unreferenced attachments**, **Directory status**, **References**) to a session acting as a teacher or admin after the student-view downgrade. It SHALL NOT show the section to any other session, a teacher in student view included. The entries SHALL be buttons, visible as soon as the menu is open, without a further submenu.

#### Scenario: A teacher opens the menu

- **WHEN** a session acting as a teacher opens the settings menu
- **THEN** the menu shows the Administration section with the buttons Unreferenced attachments, Directory status and References
- **AND** pressing one of them opens that page

#### Scenario: A student opens the menu

- **WHEN** a session holding neither the teacher nor the admin role opens the settings menu
- **THEN** the menu shows no Administration section

#### Scenario: A teacher in student view opens the menu

- **WHEN** a teacher who has switched to the student view opens the settings menu
- **THEN** the menu shows no Administration section
- **AND** switching back to the teacher view shows it again without a new login

## ADDED Requirements

### Requirement: The References page is an administration page

The page **References** (`corpus-references`) SHALL be reached, refused, translated and laid out as the other administration pages are: only by a session that has an identity and acts as a teacher or admin, answered to anyone else like a path with nothing behind it, its data refused with `403`, in the reader's language, and usable on a phone.

#### Scenario: A teacher opens it

- **WHEN** a session acting as a teacher requests `/admin/references`
- **THEN** the page is shown

#### Scenario: A student requests it

- **WHEN** a session not acting as a teacher, a teacher in student view included, requests `/admin/references` or the data behind it
- **THEN** the page is answered like a path no file or route stands behind, and the data is refused with `403` and names no path
