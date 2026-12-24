## MODIFIED Requirements

### Requirement: Every setting has a label and a group

The settings menu SHALL show every setting with a label in the reader's language and SHALL group the settings under headings, in this order: appearance (theme, colour scheme), font (navigation font, text font, text size, line spacing), content (optional blocks, the variant, what to start with, and the teacher's view where the top bar has no room for it), language and format, administration (for a teacher, on an instance with an identity provider), print, account. A control SHALL NOT be an icon alone. "Start with" SHALL be one choice among the start page, the lesson log and the last visited page, SHALL show what applies to the reader at that moment, and SHALL offer the lesson log only to a reader whom the top bar shows the "Lesson log" button (`reader-lesson-log-entry`). The other settings SHALL do what they do today.

#### Scenario: The font fields

- **WHEN** a reader opens the settings menu in German
- **THEN** the two font fields read `Navigation` and `Text` under the heading `Schrift`

#### Scenario: A student

- **WHEN** a student opens the settings menu
- **THEN** it has no group `Administration`

#### Scenario: Printing

- **WHEN** a reader opens the settings menu
- **THEN** the group for printing offers "As a presentation" and "As a document" as buttons with these words

#### Scenario: Start with, for a student

- **WHEN** a student with a course with a lesson log, who never chose, opens the settings menu in German
- **THEN** the content group shows `Starten mit` with `Startseite`, `Lehrstoff` and `Zuletzt besuchte Seite`, and `Lehrstoff` is the chosen one

#### Scenario: Start with, without a lesson log

- **WHEN** a teacher or an anonymous reader opens the settings menu
- **THEN** `Starten mit` offers the start page and the last visited page, and no lesson log

#### Scenario: Turning the last visited page off

- **WHEN** a reader who starts with the last visited page chooses the start page and reloads
- **THEN** the menu shows the start page as chosen, and the root opens the start page
