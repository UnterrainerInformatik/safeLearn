# planning-bricks Specification

## Purpose

The look and the handling that the planning pages share: a curriculum, a lesson plan and a lesson log show what they hold as bricks in trays, coloured by the kind of material, picked up anywhere and dropped into a slot that shows where they land.

## Requirements

### Requirement: The planning pages show what they hold as bricks in trays

On the page of a curriculum, of a lesson plan and of a lesson log, and on the students' page of a lesson log, each of the following SHALL be shown as a brick: an item of a curriculum, an entry of a lesson, an entry of a lesson plan showing through in a lesson log, a test's sitting in a lesson, and an item of the curriculum beside a grid. A brick SHALL be a tile with a border on all sides, slightly rounded corners, a translucent fill and a gloss, set apart from its neighbours by a gap, so that each reads as one thing. On the page of a curriculum, of a lesson plan and of a lesson log bricks SHALL lie flat: without fill or gloss, told by their tag and their gap, with a border only where a brick can be moved, is dead or is not an entry of the lesson yet (planned, running, from the lesson plan).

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

A brick of a page SHALL be filled and bordered in the colour of the page's kind (`material-names`): one colour each for TECH, PRES and for EXE and ROUT together, and one for every other kind, the same colours as the kind tags of the pickers (`corpus-picker`). The brick SHALL keep the tag with the kind's letters, so that the colour is never the only carrier of the kind; the tags on bricks SHALL let the brick clearly show through (about two thirds of the tag's colour), taking darker tones of their colour where needed, while their letters keep a contrast of 4.5:1; outside bricks the tags stay opaque. On the flat bricks of a curriculum, a lesson log and a lesson plan the tag alone SHALL carry the kind's colour, as a light ground behind its letters. A page without a kind and a text SHALL be a neutral brick. A test's sitting SHALL be a brick in a colour that no kind uses, with the word that names it a test. A dead page's brick SHALL be marked as dead in words and SHALL NOT take a kind's colour.

An entry of a lesson plan that shows through in a lesson log SHALL be a brick in its kind's colour with a dashed border and a paler fill, and SHALL keep the words that mark it as lesson plan. A continued entry SHALL keep its mark.

The fills SHALL be translucent, so that what lies behind a brick (the orange of the running or next lesson, the chosen lesson) stays visible around and through it. Each colour SHALL have its own values in light and in dark mode. Text on every brick SHALL reach a contrast of at least 4.5:1 against the brick's fill over each of the backgrounds it can stand on, in light and in dark mode. This SHALL hold for the brick's quiet text (a note, "up to" and "from", the words that mark it, the offer of a note), for its links and for the placeholder of its fields as for its name.

A link on a brick SHALL be told as a link by its underline, not by colour alone. On the flat bricks of the planning pages it SHALL take the theme's link colour, with a contrast of at least 4.5:1; on a filled brick it SHALL take the brick's ink. It SHALL NOT take the browser's blue.

A brick's grip, its menu and its check box for held (`lesson-plan`) SHALL reach a contrast of at least 3:1 against the brick's fill whenever they are shown, while nothing points at them, in light and in dark mode.

#### Scenario: A week by its colours

- **WHEN** a week's lessons hold two PRES pages, one EXE page, one TECH page and a text
- **THEN** the row shows two bricks whose tag has the colour of PRES, one with that of EXE, one with that of TECH and one without a tag, each tag with its kind's letters

#### Scenario: Showing through

- **WHEN** an open lesson of a lesson log shows the lesson plan's entry `Queries` (PRES)
- **THEN** its tag has the colour of PRES, and its brick a dashed border and the words that mark it as lesson plan

#### Scenario: Dark mode

- **WHEN** a teacher reading in dark mode opens a lesson log with bricks of every kind in plain, marked, chosen and cancelled lessons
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

Where a reader may change a page's note, the brick of that page SHALL show the note's field when the note is not empty, and while the brick or one of its controls holds the focus. On the planning pages the field SHALL read as plain text until the brick is pointed at or holds the focus, and a refused value SHALL keep its field marked. A click or tap on the brick that is no drag and hits none of its links, buttons or fields SHALL move the focus into the field. While the pointer is on a brick with an empty note, the brick SHALL hint where the note goes without moving anything on the page. A brick with an empty note in the chosen lesson of a grid, and a brick with an empty note that holds the focus on a curriculum's page, SHALL offer the note in words ("Add a note"), not only by a symbol. In a grid the offer SHALL stand on a line of its own in the brick, below the page's name and never over it, where the note's field stands once the brick holds the focus. Otherwise the brick SHALL show no empty field. The field SHALL be reached by keyboard from the brick, with Enter or F2 (`A brick is one stop for the keyboard and names its controls`); a field that is not shown SHALL NOT be a stop of the Tab key. The field SHALL keep its name for assistive technology and SHALL save as it changes as before. Where the reader may not change notes, a note SHALL be shown as text and an empty one not at all.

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

### Requirement: The planning pages fit a phone and read in both modes

The planning pages SHALL keep fitting a width of 390 pixels without scrolling sideways where they did before, with bricks as wide as their tray. Every control of the planning pages that shows only a symbol (a grip, a menu, a button that removes) SHALL offer a pointer target of at least 32 × 32 CSS pixels, without its symbol growing, and the targets of two controls SHALL NOT overlap. A field's border on these pages SHALL reach a contrast of at least 3:1 against what it stands on, in light and in dark mode. The look SHALL be the same in Chromium and in Firefox.

#### Scenario: A curriculum on a phone

- **WHEN** a teacher opens a curriculum at a width of 390 pixels
- **THEN** every block is a tray as wide as the page with its bricks below each other, and the page does not scroll sideways

#### Scenario: Firefox

- **WHEN** a teacher opens a lesson log in Firefox at 1440 pixels
- **THEN** bricks, trays and marks have the same sizes and places as in Chromium, within a pixel

#### Scenario: The menu of a brick

- **WHEN** a teacher points 3 pixels beside the drawn edge of a brick's menu button, inside the brick
- **THEN** the pointer is on the menu's target, which measures at least 32 × 32 pixels and does not reach into the grip's

#### Scenario: A field's border in dark mode

- **WHEN** a teacher reading in dark mode looks at the field for a new text of a curriculum's block
- **THEN** the field's border reads against the block with a contrast of at least 3:1

### Requirement: Task bricks and a test's brick have looks of their own

A hand-out brick and a due brick of a homework or a project (`lesson-log-tasks`) SHALL be bricks like the others, in a colour that no kind and no test's sitting uses, the same for homework and projects, with values of its own in light and dark mode and the contrast of every brick. The two SHALL be told apart in words (handed out, due) and not by colour alone; the due brick MAY carry a mark of its own beside the words.

A brick that cannot be picked up (a test's sitting that may not be moved, any brick on the students' page) SHALL NOT show that it can be moved. A test's sitting brick that may be moved SHALL be picked up as every other brick (press anywhere, lifted, slot, Escape), its link keeping working on a click without a drag; dropping it SHALL ask for confirmation in the page before anything changes.

#### Scenario: Three looks in one lesson

- **WHEN** a lesson holds a PRES page, the hand-out brick of `CDI 1` and the sitting of `Quarkus REST Basics`
- **THEN** the three bricks have three different colours, and the hand-out brick reads handed out in words

#### Scenario: A sitting that is over

- **WHEN** the pointer rests on the brick of a sitting whose start window has closed
- **THEN** the brick does not show that it can be moved, and pressing it starts no drag

### Requirement: The planning grid keeps its head in place and takes the module's look

The grid of a lesson log and of a lesson plan, on the teacher's page and on the students' page, SHALL scroll with the page, and its column head SHALL stay in view below the page's bars while it does. Only when its lessons have too little room beside each other SHALL the grid stand in a frame of its own, no higher than the window: it SHALL then scroll in both directions inside that frame, its column head SHALL stay at the frame's upper edge, its first column (the week, or the row's number) SHALL stay at the frame's left edge except in the open week, whose head runs across its lessons, and the bar that scrolls it sideways SHALL be the frame's own, in view without scrolling to the grid's end. The grid SHALL NOT be a scrolling box of its own inside the frame.

The grid's cells and head SHALL take their borders, fills, text colour, alignment and letter case from the module's values in light and in dark mode, and SHALL take none of them from the reader's rules for tables in a page. A head SHALL be written as its text is, without capitalising each word.

A lesson's column SHALL shrink to about nine times the grid's text size before the grid scrolls sideways.

At a phone's width the grid SHALL keep its stacked layout (`The planning pages fit a phone and read in both modes`).

#### Scenario: Scrolling down a lesson log

- **WHEN** a teacher opens a lesson log at 1440 pixels and scrolls the page down by 600 pixels
- **THEN** the column head is directly below the page's bars, within a pixel

#### Scenario: A grid wider than its frame

- **WHEN** a course has six lessons a week and its lesson log is opened at 1024 pixels with the curriculum's panel open
- **THEN** the grid scrolls sideways inside its frame, the week column stays at the frame's left edge, and the bar that scrolls it is in view while the first week is in view

#### Scenario: The head's own look

- **WHEN** a teacher opens a lesson plan whose first semester's heading reads `First semester`, in light and in dark mode
- **THEN** the heading reads `First semester`, and the head's fill and the cells' borders are the module's, not the reader's grey

#### Scenario: Firefox

- **WHEN** the same lesson log is scrolled down by 600 pixels in Firefox
- **THEN** the column head is directly below the page's bars as in Chromium

### Requirement: A brick is one stop for the keyboard and names its controls

Where a reader may change a planning page, a brick SHALL take the focus as one stop. Its controls (its grip, its menu, its button that removes it, its note's field and every other field of the brick) SHALL be reached from the brick: the left and right arrow keys SHALL move the focus between the brick and its controls in their order, Enter or F2 on the brick SHALL put the focus into its first field, and Escape in a control SHALL put the focus back on the brick. None of these controls SHALL be a stop of the Tab key on its own. The key that moves a brick (`curriculum`, `lesson-plan`, `lesson-forecast`) SHALL work with the focus on the brick as on its grip. The brick with the focus SHALL show the module's focus ring. The pointer SHALL reach every control as before.

On a curriculum's page every brick SHALL be a stop of the Tab key. In a grid only the bricks of the chosen lesson SHALL be stops of the Tab key, together with the tools of that lesson and of its week; the bricks and tools of every other lesson SHALL be reached by choosing that lesson first, with the arrow keys or the pointer.

Every control of a brick SHALL have an accessible name that tells its brick apart from the others on the page: the name SHALL hold the entry's title and, for a page, its kind's letters; in a grid it SHALL also hold the lesson (its date and period in a lesson log, its semester and number in a lesson plan), and on a curriculum's page its block. The grip and the menu of a lesson and of a week SHALL name that lesson or week alike.

#### Scenario: Tab stops of a lesson log

- **WHEN** a teacher opens a seeded lesson log of 43 weeks with three lessons a week and counts the stops of the Tab key inside the grid
- **THEN** the stops are the chosen lesson, its own tools, its bricks and the tools of its week, and no brick or tool of another lesson

#### Scenario: From the brick to its menu

- **WHEN** the focus is on the brick `In Depth` of the chosen lesson and the teacher presses the right arrow key until the menu has the focus, and then Escape
- **THEN** the menu's button had the focus without being opened, and the focus is back on the brick

#### Scenario: Two pages with one title

- **WHEN** a lesson of Monday 2026-12-14, period 1 holds `(04) Queries (PRES)` and `(04) Queries (EXE)`
- **THEN** their grips are named with `Queries`, `PRES` or `EXE`, and that lesson's date and period, and no two controls of the page that do different things carry the same name

#### Scenario: A curriculum's block

- **WHEN** a teacher moves through a block of five pages on a curriculum's page with the Tab key
- **THEN** each page takes the focus once, and no folded note field is a stop

### Requirement: The planning pages have headings in order

On every planning page the headings SHALL follow each other without a skipped level, from the page's heading down. In a grid, the weeks or lessons of a semester SHALL form a group of rows of their own, and the semester's name SHALL be a heading of that group, announced as a heading and as the group's name. The curriculum's panel beside a grid SHALL have a heading of its own, with its semesters and blocks below it in order.

#### Scenario: Headings of a lesson log

- **WHEN** a screen reader lists the headings of a lesson log with the curriculum's panel open
- **THEN** it reads the page's heading at level 1, the two semesters of the grid and the panel at level 2, and the panel's semesters and blocks below that, with no level left out

#### Scenario: A week's group

- **WHEN** a screen reader enters the row of Monday 2027-03-01
- **THEN** the row belongs to the group named by the second semester's heading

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

### Requirement: An item of the panel is dragged as a copy

An item of the curriculum beside a grid SHALL be picked up by a press anywhere on it, also where it is a button, and dragged with the lifted look, slot, scrolling at the edges and Escape of every brick (`A brick is picked up anywhere and lands in a slot`). It SHALL stay at its place in the panel while dragged and after the drop. A click without a drag SHALL unfold it. A touch SHALL start the drag only after a press, so that a swipe still scrolls the panel.

#### Scenario: Dragged and dropped back

- **WHEN** a teacher picks up an item and releases it over the panel
- **THEN** nothing changes and the item does not unfold

#### Scenario: Swiping on a tablet

- **WHEN** a teacher swipes over the panel's items without holding still first
- **THEN** the panel scrolls and no drag starts

### Requirement: Graded work shows whether it is ready

Every brick and panel item of planned or created graded work SHALL, on the teacher's pages, show an icon that tells "ready" or "still to configure" (`planned-assessments`). The two SHALL differ in shape, not by colour alone, and SHALL reach a contrast of 3:1 against the brick in light and dark mode. The icon SHALL be a control with a name that holds the item's title and its state, SHALL be shown at rest, and SHALL be reached by keyboard as the brick's other controls are. The students' page SHALL NOT show it.

#### Scenario: Two states

- **WHEN** a lesson log shows the ready homework `CDI 1` and the project `Web Shop` without groups
- **THEN** their icons have different shapes, and assistive technology reads `CDI 1` as ready and `Web Shop` as still to configure

### Requirement: The panel beside a grid says what is not planned yet

The curriculum's panel beside a lesson log and beside a lesson plan SHALL say how many of its items are not planned yet in that lesson log or lesson plan, in all and for each block that has some, and SHALL offer to show only these. An item is planned when the panel ticks it (`lesson-plan`, `lesson-forecast`); a divider SHALL count nowhere, and what only shows through from the lesson plan SHALL NOT count as planned. When every item is planned the panel SHALL say so and SHALL offer no narrowing.

Narrowed, the panel SHALL hide planned items, dividers and the blocks and semesters left without an item, and SHALL say that it is narrowed. An item that becomes planned SHALL leave the narrowed panel, the focus going to the item after it, or before it, and Undo SHALL bring it back. The counts SHALL follow every change without a reload. Each opening of the page SHALL start with every item shown.

A planned item SHALL keep the ink of an unplanned one and SHALL be told by its tick and its number of lessons, not by being paler.

#### Scenario: What an assistant left out

- **WHEN** a curriculum holds 40 pages and texts and a lesson plan written over MCP holds 34 of them
- **THEN** the panel beside that lesson plan says that 6 are not planned yet, and "show only these" leaves the six under their blocks

#### Scenario: Planned while narrowed

- **WHEN** the panel is narrowed to six items and the teacher drags one into a lesson
- **THEN** the panel shows five and says 5

#### Scenario: All planned

- **WHEN** the lesson log holds every item of the curriculum
- **THEN** the panel says that everything is planned

### Requirement: A kind's tag names its kind in full

Wherever the module shows a kind's tag (`corpus-picker`), the tag SHALL keep its letters for the eye and SHALL give its kind in full words in the page's language, on pointing at it and to assistive technology. This SHALL hold for every kind the module gives a colour or a meaning of its own; any other kind SHALL be named by its letters.

#### Scenario: PRES

- **WHEN** the pointer rests on the tag `PRES` of a brick on an English page
- **THEN** it reads that the page is a presentation, and a screen reader reads the same

#### Scenario: A kind of the school's own

- **WHEN** a page is called `(03) Glossary (GLOS).md`
- **THEN** its tag shows `GLOS` and is named as the kind `GLOS`
