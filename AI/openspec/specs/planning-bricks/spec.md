# planning-bricks Specification

## Purpose

The look and the handling that the planning pages share: a curriculum, a lesson plan and a lesson log show what they hold as bricks in trays, coloured by the kind of material, picked up anywhere and dropped into a slot that shows where they land.

## Requirements

### Requirement: The planning pages show what they hold as bricks in trays

On the page of a curriculum, of a lesson plan and of a lesson log, and on the students' page of a lesson log, each of the following SHALL be shown as a brick: an item of a curriculum, an entry of a lesson, an entry of a lesson plan showing through in a lesson log, a test's sitting in a lesson, and an item of the curriculum beside a grid. A brick SHALL be a tile with a border on all sides, slightly rounded corners, a translucent fill and a gloss, set apart from its neighbours by a gap, so that each reads as one thing. On the page of a lesson plan and of a lesson log, where a year of lessons is read, bricks SHALL lie flat: without fill or gloss, told by their tag and their gap, with a border only where a brick can be moved, is dead or is not an entry of the lesson yet (planned, running, from the lesson plan).

What holds bricks SHALL be shown as a tray with its own border: a curriculum's block and an open lesson. In a grid the lessons and the weeks SHALL be told apart as `lesson-plan` says. Bricks in a tray SHALL stand below each other in their order. A tray without bricks SHALL keep enough height to be recognised and to be dropped into. A divider of a curriculum SHALL stay a line between bricks and SHALL be moved like a brick.

The planning pages SHALL NOT lose anything they showed before: every name, link, note, mark, count and action SHALL remain reachable.

#### Scenario: A lesson with three entries

- **WHEN** a lesson of a lesson log holds `In Depth` (PRES), `First REST Service 2` (EXE) and the text `Repetition`
- **THEN** its cell shows three flat bricks below each other, on the teacher's page each with its own border and rounded corners

#### Scenario: An empty block

- **WHEN** a curriculum's block holds no item
- **THEN** the block is shown as a tray with its head and an empty area that an item can be dropped into

#### Scenario: The students' page

- **WHEN** a student opens the lesson log of their course
- **THEN** the entries are the teacher's page's bricks without a border, without anything that moves or changes them and without room kept for it

### Requirement: A brick takes the colour of its kind

A brick of a page SHALL be filled and bordered in the colour of the page's kind (`material-names`): one colour each for TECH, PRES and for EXE and ROUT together, and one for every other kind, the same colours as the kind tags of the pickers (`corpus-picker`). The brick SHALL keep the tag with the kind's letters, so that the colour is never the only carrier of the kind; the tags on bricks SHALL let the brick clearly show through (about two thirds of the tag's colour), taking darker tones of their colour where needed, while their letters keep a contrast of 4.5:1; outside bricks the tags stay opaque. On the flat bricks of a lesson log and a lesson plan the tag alone SHALL carry the kind's colour, as a light ground behind its letters. A page without a kind and a text SHALL be a neutral brick. A test's sitting SHALL be a brick in a colour that no kind uses, with the word that names it a test. A dead page's brick SHALL be marked as dead in words and SHALL NOT take a kind's colour.

An entry of a lesson plan that shows through in a lesson log SHALL be a brick in its kind's colour with a dashed border and a paler fill, and SHALL keep the words that mark it as lesson plan. A continued entry SHALL keep its mark.

The fills SHALL be translucent, so that what lies behind a brick (the orange of the running or next lesson, the chosen lesson) stays visible around and through it. Each colour SHALL have its own values in light and in dark mode. Text on every brick SHALL reach a contrast of at least 4.5:1 against the brick's fill over each of the backgrounds it can stand on, in light and in dark mode.

#### Scenario: A week by its colours

- **WHEN** a week's lessons hold two PRES pages, one EXE page, one TECH page and a text
- **THEN** the row shows two bricks whose tag has the colour of PRES, one with that of EXE, one with that of TECH and one without a tag, each tag with its kind's letters

#### Scenario: Showing through

- **WHEN** an open lesson of a lesson log shows the lesson plan's entry `Queries` (PRES)
- **THEN** its tag has the colour of PRES, and its brick a dashed border and the words that mark it as lesson plan

#### Scenario: Dark mode

- **WHEN** a teacher reading in dark mode opens a lesson log with bricks of every kind in plain, marked, chosen and cancelled lessons
- **THEN** every brick's text reads against its fill with a contrast of at least 4.5:1

#### Scenario: A dead page

- **WHEN** an entry's page no longer exists
- **THEN** its brick is marked as dead with its stored path and carries no kind's colour

### Requirement: A brick is picked up anywhere and lands in a slot

Where a page lets its reader move bricks, a brick SHALL be dragged by a press anywhere on it that is not a field, a link or a button of the brick; those SHALL keep working as before, and a click on a brick without a drag SHALL do what it did before. A brick that can be moved SHALL show so when the pointer is on it. A touch SHALL start a drag only after a press, so that a swipe still scrolls. The grips of a block, a lesson and a week SHALL stay, as SHALL every move by keyboard and by menu.

While a brick is dragged, it SHALL be shown lifted and following the pointer, its place of origin SHALL stay marked, and the place where it would land SHALL open as a slot of a brick's height between the bricks there or in the empty tray. A place that cannot take the drop SHALL show no slot. Dragging a lesson or a week SHALL mark the tray it would land on as a whole. Escape SHALL cancel the drag and leave everything as it was.

What a drop does, what it saves and the Undo it offers SHALL stay as the pages' own requirements say (`curriculum`, `lesson-plan`, `lesson-forecast`).

With reduced motion asked for by the reader's system, lifting, the slot and every other movement of these pages SHALL happen without animation.

#### Scenario: Grabbing the name

- **WHEN** a teacher presses on the fill of the brick `First REST Service 2` beside its name, moves to the first place of another lesson and releases
- **THEN** a slot opens at the first place while the pointer is there, and the entry is the first entry of that lesson afterwards

#### Scenario: The note still takes the cursor

- **WHEN** a teacher presses into the note field of a brick and moves the pointer while selecting text
- **THEN** the text is selected and no drag starts

#### Scenario: The link still opens

- **WHEN** a teacher clicks the name of a page's brick without moving
- **THEN** the page opens

#### Scenario: No slot where nothing lands

- **WHEN** a teacher drags a lesson of a lesson log over a cancelled lesson
- **THEN** the cancelled lesson shows no mark, and releasing there changes nothing

#### Scenario: Reduced motion

- **WHEN** a reader whose system asks for reduced motion drags a brick
- **THEN** the slot appears and the brick lands without any animation

### Requirement: A brick shows its note when there is one or when it is worked on

Where a reader may change a page's note, the brick of that page SHALL show the note's field when the note is not empty, and while the brick holds the focus. In a lesson log and a lesson plan the field SHALL read as plain text until the brick is pointed at or holds the focus, and a refused value SHALL keep its field marked. A click or tap on the brick that is no drag and hits none of its links, buttons or fields SHALL move the focus into the field. While the pointer is on a brick with an empty note, the brick SHALL hint where the note goes without moving anything on the page. Otherwise the brick SHALL show no empty field. The field SHALL be reachable by keyboard from the brick without the pointer, SHALL keep its name for assistive technology, and SHALL save as it changes as before. Where the reader may not change notes, a note SHALL be shown as text and an empty one not at all.

#### Scenario: A page without a note

- **WHEN** a lesson holds the page `In Depth` without a note and the focus is not on its brick
- **THEN** the brick shows the kind and the name, and no empty field

#### Scenario: Adding a note by keyboard

- **WHEN** a teacher moves the focus into that brick with Tab and types `until slide 20` into the note's field
- **THEN** the note is saved, and the brick keeps showing it after the focus has left

#### Scenario: Adding a note by pointer

- **WHEN** a teacher clicks on the brick of `In Depth` beside its name, without dragging
- **THEN** the note's field appears with the focus in it, the lesson stays where it was, and nothing else on the page moves

### Requirement: The planning pages fit a phone and read in both modes

The planning pages SHALL keep fitting a width of 390 pixels without scrolling sideways where they did before, with bricks as wide as their tray. Every brick's actions SHALL keep a target of the size `exam-ui-conventions` asks for. The look SHALL be the same in Chromium and in Firefox.

#### Scenario: A curriculum on a phone

- **WHEN** a teacher opens a curriculum at a width of 390 pixels
- **THEN** every block is a tray as wide as the page with its bricks below each other, and the page does not scroll sideways

#### Scenario: Firefox

- **WHEN** a teacher opens a lesson log in Firefox at 1440 pixels
- **THEN** bricks, trays and marks have the same sizes and places as in Chromium, within a pixel

### Requirement: Task bricks and a test's brick have looks of their own

A hand-out brick and a due brick of a homework or a project (`lesson-log-tasks`) SHALL be bricks like the others, in a colour that no kind and no test's sitting uses, the same for homework and projects, with values of its own in light and dark mode and the contrast of every brick. The two SHALL be told apart in words (handed out, due) and not by colour alone; the due brick MAY carry a mark of its own beside the words.

A brick that cannot be picked up (a test's sitting that may not be moved, any brick on the students' page) SHALL NOT show that it can be moved. A test's sitting brick that may be moved SHALL be picked up as every other brick (press anywhere, lifted, slot, Escape), its link keeping working on a click without a drag; dropping it SHALL ask for confirmation in the page before anything changes.

#### Scenario: Three looks in one lesson

- **WHEN** a lesson holds a PRES page, the hand-out brick of `CDI 1` and the sitting of `Quarkus REST Basics`
- **THEN** the three bricks have three different colours, and the hand-out brick reads handed out in words

#### Scenario: A sitting that is over

- **WHEN** the pointer rests on the brick of a sitting whose start window has closed
- **THEN** the brick does not show that it can be moved, and pressing it starts no drag
