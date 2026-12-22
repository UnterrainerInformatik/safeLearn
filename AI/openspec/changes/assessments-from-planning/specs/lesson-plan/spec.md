## ADDED Requirements

### Requirement: Where an item of the curriculum is used

A click on an item of the curriculum's panel, or Enter with the focus on it, SHALL unfold below it the lessons that hold it, in order of date and period, each with its weekday, date and period. An item SHALL count as used in a lesson that holds an entry made from it or of the same page, and planned graded work in the lesson that holds its hand-out brick or its test's sitting; what only shows through from the lesson plan SHALL NOT be listed. An item used nowhere SHALL say so. At most one item SHALL be unfolded; a second click or Escape SHALL fold it.

A click on a lesson of that list SHALL scroll to it, make it the chosen lesson and highlight the item's brick there. Pointing at an item, or moving the keyboard focus onto it, SHALL highlight every brick of it the page shows, in the look a task's two bricks are highlighted in (`lesson-log-tasks`), and pointing at a lesson of the list only the brick there. The highlight SHALL go when the pointer or focus leaves.

#### Scenario: Finding a topic again

- **WHEN** `(02) In Depth (PRES)` stands in the lessons of Monday 2026-10-05, period 4 and Monday 2026-11-30, period 1, and a teacher clicks it in the panel and then the second date
- **THEN** both lessons were listed with their dates, the page scrolls to the week of 2026-11-30, the lesson of period 1 is the chosen one, and its brick `In Depth` is highlighted

#### Scenario: Pointing at an item

- **WHEN** the pointer rests on that item
- **THEN** its two bricks are highlighted until the pointer leaves

#### Scenario: Not used yet

- **WHEN** a teacher clicks an item no lesson holds
- **THEN** the list says that it is not used yet and offers "Add to the chosen lesson"

## MODIFIED Requirements

### Requirement: A lesson is filled by choosing from the curriculum

For a user who may change the plan, the page SHALL show the course's curriculum (`curriculum`) beside the grid: its blocks under their semesters with their items and dividers. An item SHALL be ticked when the plan holds an entry that was made from it or an entry of the same page; the number of lessons it is planned in SHALL be told, and in which (`Where an item of the curriculum is used`). The panel SHALL be foldable. Until the teacher has folded or opened it, the panel SHALL start open when a lesson from today on that takes place holds no entry, and folded otherwise; at a phone's width it SHALL start folded. Once the teacher folds or opens it, that choice SHALL be remembered per user and SHALL decide how the panel starts on wider screens. A course without a curriculum SHALL offer the choice of one there.

A click on a cell SHALL make its lesson the chosen lesson; when the page opens, the chosen lesson SHALL be the first lesson from today on that takes place and holds no entry. An item of the curriculum SHALL be added by dragging it from the panel into a lesson (`planning-bricks`): it SHALL become an entry at exactly the place it is dropped, a page item as that page with the item's note, a text item as its text, and that lesson SHALL become the chosen one. The item SHALL stay in the panel. Planned graded work SHALL be created instead (`planned-assessments`). A click on an item SHALL NOT add it. The list a click unfolds SHALL offer "Add to the chosen lesson", which SHALL add the item as the chosen lesson's last entry and SHALL then move the choice to the next lesson after it that takes place and holds no entry. A lesson that is cancelled SHALL NOT be filled in either way.

In a cell, a user who may change the plan SHALL also be able to add a page from the corpus picker, to type a text entry, to change an entry's note or text, which is shown as text and becomes a field that saves as it changes when worked on (`planning-bricks`), to reorder the cell's entries, and to remove an entry. In the Info of a week they SHALL be able to add, change and remove the week's notes. Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome, and removing SHALL offer Undo (`exam-ui-conventions`).

All of this SHALL be possible by keyboard: the arrow keys SHALL move the choice between cells, the items of the curriculum SHALL be reachable, SHALL unfold with Enter and SHALL be addable from there, and each cell SHALL carry an accessible name with its date, its lesson and whether it is cancelled.

#### Scenario: A semester in a row of clicks

- **WHEN** the lessons of Monday 2027-01-11, periods 1, 4 and 5, are empty, a teacher clicks the cell of period 1 and then chooses "Add to the chosen lesson" on the items `(01) Basics (PRES)`, `(02) Docker Compose (TECH)` and `(03) Database Containers for Quarkus (PRES)` of the block `Docker`
- **THEN** period 1 holds `Basics`, period 4 `Docker Compose` and period 5 `Database Containers for Quarkus`, the three items are ticked, and the chosen lesson is the first empty one of Monday 2027-01-18

#### Scenario: Two items in one lesson

- **WHEN** a teacher drags an item into a lesson and then a second item below it
- **THEN** the lesson holds both entries in that order and is still the chosen lesson

#### Scenario: Skipping the holidays

- **WHEN** the chosen lesson is the last one of Monday 2026-12-21 and the teacher chooses "Add to the chosen lesson" on an item
- **THEN** the item is entered there, and the chosen lesson is the first empty lesson of Monday 2027-01-11

#### Scenario: Filling a lesson with a held entry

- **WHEN** a teacher clicks the cell of today's first lesson, which holds a held entry, and chooses "Add to the chosen lesson" on an item
- **THEN** the item is the lesson's last entry, not held

#### Scenario: A note in the cell

- **WHEN** a teacher types `up to Inheritance` into the note of the entry `(02) In Depth (PRES)` and leaves the field
- **THEN** the note is stored, the save status confirms it, and the cell still reads it after a reload

#### Scenario: Removing an entry

- **WHEN** a teacher removes an entry and chooses Undo in the notice
- **THEN** the entry is back at its place in the lesson with its note

#### Scenario: A week's note

- **WHEN** a teacher adds the note `End of grade entry: 5 Feb` to the Info of the week of 2027-02-01
- **THEN** the Info of that week shows it below what was derived

#### Scenario: A read-only plan

- **WHEN** a teacher opens the plan of a course of a closed school year
- **THEN** the grid shows the entries, and the page offers no curriculum, no fields and no actions that change it

#### Scenario: The panel of a planned year

- **WHEN** a teacher who has never folded or opened the panel opens a lesson log in which every lesson from today to the end of the year holds an entry
- **THEN** the panel starts folded

#### Scenario: The panel with lessons to fill

- **WHEN** the same teacher opens a lesson log in which lessons of January are empty
- **THEN** the panel starts open

#### Scenario: The teacher's choice

- **WHEN** a teacher folds the panel and later opens a lesson log with empty lessons ahead at 1440 pixels
- **THEN** the panel starts folded

#### Scenario: On a phone

- **WHEN** a teacher opens a lesson log with empty lessons ahead at a width of 390 pixels
- **THEN** the panel starts folded

#### Scenario: Dropped between two entries

- **WHEN** a lesson of Monday 2027-01-11 holds `Basics` and `Exercise`, and a teacher drags the item `(02) Docker Compose (TECH)` from the panel between them
- **THEN** the lesson holds `Basics`, `Docker Compose` and `Exercise` in that order, whichever lesson was chosen before, and the item is still in the panel, ticked

#### Scenario: A click does not add

- **WHEN** a teacher clicks the item `(01) Basics (PRES)`
- **THEN** its lessons unfold below it, and no lesson has changed

#### Scenario: Dropped on a cancelled lesson

- **WHEN** a teacher drags an item over a cancelled lesson and releases it there
- **THEN** no slot was shown and nothing was added
