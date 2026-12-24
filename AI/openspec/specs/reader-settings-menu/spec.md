# reader-settings-menu Specification

## Purpose
Describes the reader's settings menu: which settings it holds, how they are named and grouped, where it stands at each width and how it opens and closes.

## Requirements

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

### Requirement: The menu lies above the page and hides it

The settings menu SHALL be opaque: nothing of the page behind it SHALL show through. It SHALL lie above the top bar's level of the page and above the Content list.

#### Scenario: Over the Content list

- **WHEN** a reader opens the settings menu at 1440 px on a page with a Content list
- **THEN** no text of the Content list is visible inside the menu

### Requirement: The menu opens from its button and closes in four ways

The settings button SHALL open the menu and say that it is open. The menu SHALL close by the button, by the Escape key, by a click or tap outside it and by its Close button, and the focus SHALL return to the settings button. While the menu is open the keyboard's focus SHALL stay within it and its button.

#### Scenario: Escape

- **WHEN** a reader with the menu open presses Escape
- **THEN** the menu is closed and the settings button has the focus

#### Scenario: A click beside it

- **WHEN** a reader with the menu open clicks into the text of the page
- **THEN** the menu is closed and the click follows no link

### Requirement: On a phone the menu takes the screen

At a width of 640 px and below the settings menu SHALL cover the whole viewport, SHALL scroll within itself, and SHALL show its title and a Close button at its top. Above that width it SHALL stand below the settings button at the right edge and SHALL NOT be taller than the viewport.

#### Scenario: A phone

- **WHEN** a reader opens the settings menu at 390 px
- **THEN** the menu covers the page, its first line reads `Settings` with a Close button, and every control is at least 40 px high

#### Scenario: A low window

- **WHEN** a reader opens the menu at 1440 x 500 px
- **THEN** the menu ends above the lower edge of the window and scrolls within itself

### Requirement: Log out stands last

Where the instance has an identity provider, the menu SHALL end with the name the reader is signed in under and the Log out button, set apart from the settings above. Log out SHALL NOT be the first control and SHALL NOT be marked as the main action.

#### Scenario: A signed-in reader

- **WHEN** the reader `Stu Dent` opens the menu
- **THEN** its last line names `Stu Dent` and holds the Log out button

#### Scenario: An instance without an identity provider

- **WHEN** an anonymous reader opens the menu
- **THEN** it has no account line and no Log out button
