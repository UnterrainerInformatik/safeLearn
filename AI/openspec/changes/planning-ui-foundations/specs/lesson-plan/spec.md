## ADDED Requirements

### Requirement: The lesson log takes the keyboard where it opens

When the teacher's lesson log opens, the keyboard focus SHALL be on a lesson that is in view: the chosen lesson when it lies in the week the page opens at, otherwise the first lesson of that week that takes place, otherwise that week's head. Putting the focus there SHALL NOT change the chosen lesson, and SHALL NOT scroll the page away from where it opened. From there the arrow keys SHALL move as before (`A lesson is filled by choosing from the curriculum`).

The grid SHALL have exactly one lesson that is a stop of the Tab key: the chosen lesson. When no lesson from today on takes place and holds no entry, the chosen lesson SHALL be the next lesson that takes place, and after the last lesson of the year the last lesson that takes place, so that a grid with lessons always has one. The tools of the chosen lesson, of its week and of its bricks SHALL be the only tools of the grid that are stops of the Tab key (`planning-bricks`); the grips, menus and fields of every other lesson and week SHALL be reached by moving the choice there.

The students' page and the page of a closed school year, which offer nothing to change, SHALL keep the focus at the top of the page.

#### Scenario: Opening on a Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, every entry of the last 14 days is held, and the first empty lesson from today on is Monday 2026-12-21, period 4
- **THEN** the page opens at the week of 2026-12-14, the focus is on the first lesson of that week that takes place, and the chosen lesson is still that of 2026-12-21, period 4

#### Scenario: Opening at a lesson to check off

- **WHEN** the lesson log opens at the lesson of Monday 2026-12-14, period 5, which still has to be checked off
- **THEN** that lesson is chosen and holds the focus, and the down arrow key moves to the lesson of 2026-12-21, period 5

#### Scenario: Every lesson is planned

- **WHEN** every lesson from today to the end of the school year holds an entry
- **THEN** the chosen lesson is the next lesson that takes place, and pressing Tab from the page's head reaches it

#### Scenario: Tools of another week

- **WHEN** the chosen lesson is in the week of 2026-12-14 and a teacher moves through the page with the Tab key
- **THEN** the focus does not land on a grip, a menu or a field of the week of 2026-11-30

### Requirement: A week's note and a lesson's new text are stored on leaving the field

The field for a new note of a week and the field for a new text of a lesson SHALL store what was typed when the teacher presses Enter and likewise when the focus leaves the field, by Tab or by a click elsewhere. Text that is only whitespace SHALL store nothing. Escape in the field SHALL empty it and store nothing. After storing, the field SHALL be empty and the note or entry SHALL stand at its place; when it was stored with Enter, the focus SHALL be in the field again, and when the focus left, the focus SHALL be where the teacher put it. A refusal SHALL keep the text in the field and SHALL be told as every refusal of the page (`exam-ui-conventions`).

#### Scenario: A note left by Tab

- **WHEN** a teacher types `End of grade entry: 5 Feb` into "Note for the week" of the week of 2027-02-01 and presses Tab
- **THEN** the note is stored, the Info of that week shows it, the save status confirms it, and it is still there after a reload

#### Scenario: A text left by a click

- **WHEN** a teacher types `Repetition` into "Add a text" of the chosen lesson and clicks another lesson
- **THEN** the first lesson holds the text entry `Repetition`, and the lesson clicked is the chosen one

#### Scenario: Changing one's mind

- **WHEN** a teacher types `Repe` into "Add a text" and presses Escape
- **THEN** the field is empty and the lesson holds no new entry

### Requirement: A drag reaches every week and a move by keyboard is announced

While an entry, a lesson or a week is dragged and the pointer nears the upper or lower edge of the grid's frame, or its left or right edge, the grid SHALL scroll in that direction, so that a drop can land on a week that was not in view when the drag began. The slot or mark of the drop SHALL follow what is under the pointer while the grid scrolls.

A move by keyboard (`Entries, lessons and weeks are moved by dragging`) SHALL be announced to assistive technology without taking the focus: what was moved and where it now stands, by date and period for an entry and a lesson and by the week's date for a week. A move by keyboard that is not possible, because no lesson lies in that direction, SHALL be announced as such.

#### Scenario: From October to December

- **WHEN** a teacher picks up an entry of Monday 2026-10-12 and holds the pointer at the lower edge of the grid's frame
- **THEN** the grid scrolls down, and releasing over a lesson of Monday 2026-12-14 puts the entry there

#### Scenario: An entry moved by key

- **WHEN** a teacher focuses the entry `Queries` (PRES) of Monday 2026-12-14, period 1 and presses the key for moving with the down arrow
- **THEN** the entry stands in the lesson of 2026-12-21, period 1, keeps the focus, and assistive technology is told that `Queries` now stands on Monday 2026-12-21, period 1

#### Scenario: Nowhere to go

- **WHEN** the teacher presses the key for moving with the down arrow on an entry of the last lesson of the school year
- **THEN** nothing moves, and assistive technology is told that there is no later lesson

### Requirement: The lesson log's columns fit beside the curriculum

At a window width of 1440 pixels, with the reader's navigation and the curriculum's panel open, the lesson log of a course with up to three lessons a week SHALL show every column, Info included, without scrolling sideways. With more lessons a week, or less room, the grid SHALL scroll sideways in its frame (`planning-bricks`).

#### Scenario: Three lessons a week

- **WHEN** a teacher opens the lesson log of `WMC` of `4BHIF`, taught on Monday in periods 1, 4 and 5, at 1440 pixels with the panel open
- **THEN** the week, the three lessons and Info are all in view, and the grid's frame has no bar for scrolling sideways
