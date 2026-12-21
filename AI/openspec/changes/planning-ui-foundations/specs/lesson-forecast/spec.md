## ADDED Requirements

### Requirement: A lesson plan always has a lesson that takes the keyboard

On a lesson plan's page with at least one lesson, exactly one lesson SHALL be the chosen lesson and the grid's stop of the Tab key at every time. When the page opens, it SHALL be the first lesson without entries; when every lesson holds an entry, it SHALL be the lesson that runs now or comes next by the dates of the bar's course when dates are shown, and the first lesson of the first semester that has lessons otherwise. After a lesson is removed, the choice SHALL go to the lesson that took its place, or to the one before it.

When the page opens, the keyboard focus SHALL be on the chosen lesson when it is in view after the page has scrolled to the current week (`A lesson plan's page shows a course's dates of this year`), and on the first lesson brought into view otherwise, without changing the choice. The tools of the chosen lesson and of its bricks SHALL be the only tools of the grid that are stops of the Tab key (`planning-bricks`).

A click on an item of the curriculum SHALL always find a chosen lesson to go into.

#### Scenario: A lesson plan filled to the end

- **WHEN** a teacher opens a lesson plan whose 36 lessons all hold entries, without a course in the bar, and presses Tab from the page's head until the grid is reached
- **THEN** the focus is on lesson 1 of the first semester, which is the chosen lesson, and the arrow keys move from there

#### Scenario: Filled, with dates

- **WHEN** the same lesson plan is opened with `4BHIF WMC` in the bar on Saturday 2026-12-19
- **THEN** the chosen lesson is the one dated Monday 2026-12-21, period 1, which says "Next lesson"

#### Scenario: The chosen lesson is removed

- **WHEN** lesson 12, the last of the first semester and without entries, is chosen and a teacher removes it
- **THEN** lesson 11 is the chosen lesson and holds the focus

### Requirement: The lesson plan's page moves and stores as the lesson log does

On a lesson plan's page, while an entry or a lesson is dragged and the pointer nears an edge of the grid's frame, the grid SHALL scroll in that direction, so that a drop can land on a lesson that was not in view. A move by keyboard SHALL be announced to assistive technology without taking the focus, with what was moved and the semester and number of the lesson it now stands in, and a move that is not possible SHALL be announced as such.

The field for a new text of a lesson SHALL store what was typed on Enter and when the focus leaves the field; text that is only whitespace SHALL store nothing, and Escape SHALL empty the field and store nothing (`lesson-plan`, "A week's note and a lesson's new text are stored on leaving the field").

#### Scenario: A drag to the second semester

- **WHEN** a teacher picks up an entry of lesson 3 of the first semester and holds the pointer at the lower edge of the grid's frame
- **THEN** the grid scrolls down, and releasing over lesson 2 of the second semester puts the entry there

#### Scenario: A text left by Tab

- **WHEN** a teacher types `Test 1` into the field for a new text of lesson 18 and presses Tab
- **THEN** lesson 18 holds the text entry `Test 1`, and the save status confirms it

#### Scenario: A lesson moved by key

- **WHEN** a teacher focuses the grip of lesson 6 and presses the key for moving with the left arrow
- **THEN** lesson 5 holds what lesson 6 held, and assistive technology is told that the lesson now stands at number 5 of the first semester

## MODIFIED Requirements

### Requirement: A forecast is copied, renamed and deleted

A forecast's page SHALL offer:

- **Copy**: it SHALL ask for a new name and create a forecast of the same curriculum with the same lessons a week, lessons and entries, notes included. When the bar's course chose the forecast copied and may be changed, the dialog SHALL offer, ticked, to choose the copy for that course, and the course SHALL then use the copy. The copy SHALL then be opened.
- **Rename**: under a name unique within the curriculum. Courses that chose it SHALL keep it.
- **Delete**: in the danger dialog of `exam-ui-conventions`. The dialog SHALL name the forecast, SHALL list as what is lost its lessons with their number and the courses that chose it, each by class and subject as far as the reader may see them and by their number otherwise, SHALL say that those courses use no lesson plan afterwards while their lesson logs stay as they are, and SHALL say that it cannot be undone. The focus SHALL start on Cancel, and the confirming button SHALL be in the danger style and name the action. A refusal SHALL be shown in the dialog. Once confirmed, those courses SHALL use none, and the forecast SHALL be gone, with its lessons and entries.

An entry of a copy SHALL count, for whether a plan's text entry covers it (`lesson-forecast`, "The forecast shows through where nothing is planned"), as the entry it was copied from, and so on back to the first original. So a course that took texts over from a forecast and then chooses a copy of it SHALL reach the same lesson of the copy as of the original.

#### Scenario: We do something different

- **WHEN** a teacher of `4BHIF` with `WMC` chosen in the bar copies `WMC 4`, which the course chose, as `WMC 4 – Maier` and leaves the offer ticked
- **THEN** `WMC 4 – Maier` holds the same lessons as `WMC 4`, the course `WMC` of `4BHIF` uses it, and `4AHIF` and `4IHIF` still use `WMC 4`

#### Scenario: Taken-over texts after copying

- **WHEN** the plan of `4BHIF` took over the text `Test 1` from lesson 18 of `WMC 4`, and the course then chooses its copy `WMC 4 – Maier`
- **THEN** the lesson reached in `WMC 4 – Maier` is lesson 18, as it was in `WMC 4`

#### Scenario: Renaming

- **WHEN** a teacher renames `WMC 4 – Maier` to `WMC 4 – Docker first`
- **THEN** `4BHIF WMC` still uses it, under its new name

#### Scenario: Deleting a shared forecast

- **WHEN** a teacher deletes `WMC 4`, which `4AHIF WMC` and `4IHIF WMC` chose, and confirms the dialog that names both
- **THEN** the forecast is gone, and both courses use no forecast

#### Scenario: The dialog opens on Cancel

- **WHEN** a teacher chooses Delete for `WMC 4` with its 108 lessons and presses Enter at once
- **THEN** the dialog had named `WMC 4`, its 108 lessons, `4AHIF WMC` and `4IHIF WMC`, the focus was on Cancel, the dialog is closed, and the forecast is still there
