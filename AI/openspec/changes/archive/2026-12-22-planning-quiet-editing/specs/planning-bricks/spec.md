## ADDED Requirements

### Requirement: A text is shown as text and becomes a field when it is worked on

Where a reader may change a planning page, a text entry of a lesson (of a lesson log and of a lesson plan), a text item of a curriculum and the title of a curriculum's block SHALL be shown as text that wraps within its brick or head, in full, and SHALL NOT be shown as a field at rest. A click or tap on that text that is no drag, Enter or F2 with the focus on its brick or head SHALL turn it into a field holding the whole text, with the focus in it and the text's size and place kept. The field SHALL save as it changes, as before. Escape in the field, or the focus leaving it, SHALL turn it back into text, showing what was saved; Escape SHALL put the focus back on the brick or head. A text that cannot be saved (empty, too long) SHALL be refused as before and SHALL keep the field open with the refusal told.

The text SHALL keep its accessible name and SHALL say to assistive technology that it can be changed. Where the reader may not change the page, the text SHALL be shown as text as before.

#### Scenario: A long text entry at 1440 pixels

- **WHEN** a teacher opens a lesson log at 1440 pixels whose lesson holds the text entry `Exercise in pairs: first REST endpoint`
- **THEN** the brick shows the whole text, wrapped, and no field

#### Scenario: Changing a text by keyboard

- **WHEN** the focus is on that brick and the teacher presses F2, changes the text to `Exercise in pairs` and presses Escape
- **THEN** the brick shows `Exercise in pairs` as text, the focus is on the brick, and the text is still there after a reload

#### Scenario: Changing a block's title by pointer

- **WHEN** a teacher clicks the title `JPA` of a block on a curriculum's page
- **THEN** the title becomes a field with the focus in it, and nothing else on the page moves

#### Scenario: An empty title

- **WHEN** a teacher empties a block's title field and leaves it
- **THEN** the change is refused and told, and the block keeps its title

#### Scenario: The students' page

- **WHEN** a student opens the lesson log of their course
- **THEN** every text entry is shown as text, as before

### Requirement: The tools of a brick, a lesson and a week appear where work is done

In a grid (a lesson log, a lesson plan), the grip and the menu of a lesson and of a week, and a lesson's controls that add to it, SHALL be shown in the chosen lesson and its week, on the lesson or week the pointer is on, and on the lesson or week that holds the keyboard focus or contains it. The grip, the menu and the button that removes of a brick SHALL be shown on the brick the pointer is on and on the brick that holds the keyboard focus or contains it, in every lesson, the chosen one included, so that no tool covers a brick's text at rest. Elsewhere they SHALL be hidden without changing the size or place of anything, and SHALL take no room of their own: a lesson SHALL NOT keep a row for its tools, and a brick SHALL NOT keep a rail for them. Showing or hiding them SHALL NOT move a brick. The check box for held (`lesson-plan`) is no such tool: it SHALL be shown at rest where it is offered.

On a curriculum's page the grip, the menu and the button that removes of a brick and of a block SHALL be shown on the brick or block the pointer is on and on the one that holds the keyboard focus or contains it, and hidden otherwise in the same way.

A hidden tool SHALL still be reached by keyboard from its brick, lesson or week as the requirement on keyboard stops says (`A brick is one stop for the keyboard and names its controls`), and SHALL be shown as soon as it or what holds it has the focus. On a touch screen, where nothing is pointed at, a tap on a lesson SHALL choose it and show its tools.

An empty lesson that takes place SHALL show, while the pointer is on it or it holds the focus, that it can be chosen and filled, in words.

A brick SHALL still show that it can be moved when the pointer is on it (`A brick is picked up anywhere and lands in a slot`).

#### Scenario: A seeded lesson log at rest

- **WHEN** a teacher opens a seeded lesson log and neither pointer nor focus is on a lesson other than the chosen one
- **THEN** the grip and menu of a lesson and of a week, and the controls that add, are shown only in the chosen lesson and its week, no brick shows a grip, a menu or a button that removes, and no lesson or brick keeps room for them

#### Scenario: Pointing at another lesson

- **WHEN** the pointer rests on a brick of a lesson of last week that is not chosen
- **THEN** that lesson's grip and menu and the grip and menu of that brick are shown, and no brick of the page has moved

#### Scenario: A brick of the chosen lesson

- **WHEN** the pointer rests on the second brick of the chosen lesson
- **THEN** that brick's grip and menu are shown over its edge, the first brick shows none, and its text is not covered

#### Scenario: Tools by keyboard in a lesson that is not chosen

- **WHEN** the lesson log opens with the focus on the first lesson of the current week while the chosen lesson lies in next week, and the teacher presses the right arrow key from the focused brick of that lesson
- **THEN** the brick's controls are shown and take the focus in their order, as in the chosen lesson

#### Scenario: An empty lesson

- **WHEN** the pointer rests on an empty lesson of next week that takes place
- **THEN** the lesson says in words that it can be chosen to fill it

#### Scenario: On a phone

- **WHEN** a teacher taps a lesson that is not chosen at a width of 390 pixels
- **THEN** that lesson becomes the chosen one and shows its tools

## MODIFIED Requirements

### Requirement: A brick shows its note when there is one or when it is worked on

Where a reader may change a page's note, the brick of that page SHALL show the note's field when the note is not empty, and while the brick or one of its controls holds the focus. A click or tap on the brick that is no drag and hits none of its links, buttons or fields SHALL move the focus into the field. While the pointer is on a brick with an empty note, the brick SHALL hint where the note goes without moving anything on the page. A brick with an empty note in the chosen lesson of a grid, and a brick with an empty note that holds the focus on a curriculum's page, SHALL offer the note in words ("Add a note"), not only by a symbol. In a grid the offer SHALL stand on a line of its own in the brick, below the page's name and never over it, where the note's field stands once the brick holds the focus. Otherwise the brick SHALL show no empty field. The field SHALL be reached by keyboard from the brick, with Enter or F2 (`A brick is one stop for the keyboard and names its controls`); a field that is not shown SHALL NOT be a stop of the Tab key. The field SHALL keep its name for assistive technology and SHALL save as it changes as before. Where the reader may not change notes, a note SHALL be shown as text and an empty one not at all.

#### Scenario: A page without a note

- **WHEN** a lesson that is not chosen holds the page `In Depth` without a note and the focus is not on its brick
- **THEN** the brick shows the kind and the name, and no empty field and no offer of a note

#### Scenario: The offer in the chosen lesson

- **WHEN** the chosen lesson holds the page `In Depth` without a note
- **THEN** its brick offers adding a note in words, and a click on the offer puts the focus into the note's field

#### Scenario: Adding a note by keyboard

- **WHEN** a teacher moves the focus onto that brick, presses Enter and types `until slide 20` into the note's field
- **THEN** the note is saved, and the brick keeps showing it after the focus has left

#### Scenario: Adding a note by pointer

- **WHEN** a teacher clicks on the brick of `In Depth` beside its name, without dragging
- **THEN** the note's field appears with the focus in it, the lesson stays where it was, and nothing else on the page moves

#### Scenario: Folded fields and the Tab key

- **WHEN** a lesson plan holds 32 pages without notes and a teacher moves through the page with the Tab key
- **THEN** the focus never lands in a note's field that is not shown

### Requirement: A brick takes the colour of its kind

A brick of a page SHALL be filled and bordered in the colour of the page's kind (`material-names`): one colour each for TECH, PRES and for EXE and ROUT together, and one for every other kind, the same colours as the kind tags of the pickers (`corpus-picker`). The brick SHALL keep the tag with the kind's letters, so that the colour is never the only carrier of the kind; the tags on bricks SHALL let the brick clearly show through (about two thirds of the tag's colour), taking darker tones of their colour where needed, while their letters keep a contrast of 4.5:1; outside bricks the tags stay opaque. A page without a kind and a text SHALL be a neutral brick. A test's sitting SHALL be a brick in a colour that no kind uses, with the word that names it a test. A dead page's brick SHALL be marked as dead in words and SHALL NOT take a kind's colour.

An entry of a lesson plan that shows through in a lesson log SHALL be a brick in its kind's colour with a dashed border and a paler fill, and SHALL keep the words that mark it as lesson plan. A continued entry SHALL keep its mark.

The fills SHALL be translucent, so that what lies behind a brick (the green of a past lesson, the grey of a future one, the chosen lesson) stays visible around and through it. Each colour SHALL have its own values in light and in dark mode. Text on every brick SHALL reach a contrast of at least 4.5:1 against the brick's fill over each of the backgrounds it can stand on, in light and in dark mode. This SHALL hold for the brick's quiet text (a note, "up to" and "from", the words that mark it, the offer of a note), for its links and for the placeholder of its fields as for its name.

A link on a brick SHALL take the brick's ink and SHALL NOT take the reader's colour for links in a text; it SHALL be told as a link by its underline.

A brick's grip, its menu and its check box for held (`lesson-plan`) SHALL reach a contrast of at least 3:1 against the brick's fill whenever they are shown, while nothing points at them, in light and in dark mode.

#### Scenario: A week by its colours

- **WHEN** a week's lessons hold two PRES pages, one EXE page, one TECH page and a text
- **THEN** the row shows two bricks in the colour of PRES, one in that of EXE, one in that of TECH and one neutral, each page's brick with its kind's letters

#### Scenario: Showing through

- **WHEN** an open lesson of a lesson log shows the lesson plan's entry `Queries` (PRES)
- **THEN** its brick has the colour of PRES, paler than an entry's, a dashed border and the words that mark it as lesson plan

#### Scenario: Dark mode

- **WHEN** a teacher reading in dark mode opens a lesson log with bricks of every kind in past, chosen and future lessons
- **THEN** every brick's text reads against its fill with a contrast of at least 4.5:1

#### Scenario: Quiet text and links in dark mode

- **WHEN** a teacher reading in dark mode opens a lesson log whose past lessons hold PRES pages with notes
- **THEN** each page's name, which is a link, and each note read against the brick with a contrast of at least 4.5:1, and the name is not the browser's blue

#### Scenario: A grip at rest

- **WHEN** a brick that can be moved holds the keyboard focus and no pointer is on it
- **THEN** its grip and its menu are shown and read against the brick with a contrast of at least 3:1

#### Scenario: A dead page

- **WHEN** an entry's page no longer exists
- **THEN** its brick is marked as dead with its stored path and carries no kind's colour
