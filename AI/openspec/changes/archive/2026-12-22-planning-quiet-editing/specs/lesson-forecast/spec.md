## ADDED Requirements

### Requirement: A lesson plan's page carries its name as heading and one row of head

The page of a lesson plan SHALL have the lesson plan's name as its heading. Before its grid it SHALL show that heading and one row that holds the page's tools and notices, among them its curriculum's name as a link, the lessons a week, Copy and Delete, the course whose dates it shows or the hint that choosing a course shows its dates (`A lesson plan's page shows a course's dates of this year`), and the page's save status. Everything the page showed before its grid SHALL stay reachable from that row. At a phone's width the row SHALL wrap without the page scrolling sideways.

#### Scenario: The head of WMC 4

- **WHEN** a teacher opens the lesson plan `WMC 4` with `4BHIF WMC` in the bar
- **THEN** the page's heading reads `WMC 4`, and one row between it and the grid names the curriculum, the lessons a week and `4BHIF WMC` as the course of the dates, and offers Copy and Delete

### Requirement: A lesson's tools on a lesson plan stand apart and a menu of one action is a button

On a lesson plan's page a lesson's grip and menu SHALL stand apart from those of its first brick as in the lesson log (`lesson-plan`, "A lesson's tools stand apart from a brick's and its menu is grouped"), and its menu SHALL list push from here and pull back from here once each, without asking for a reach. A menu of a lesson or of a brick that would hold a single action SHALL instead be a button that does that action and names it, reachable by keyboard as the menu was.

#### Scenario: A lesson with one action

- **WHEN** the last lesson of a semester holds no entry and only removing it is offered besides moving it
- **THEN** its head shows a button that removes the lesson, named with the lesson's semester and number, and no menu

#### Scenario: Pushing on a lesson plan

- **WHEN** a teacher opens the menu of lesson 10 and chooses push from here
- **THEN** the push happens at once, without a question about columns

## MODIFIED Requirements

### Requirement: A forecast is copied, renamed and deleted

A forecast's page SHALL offer:

- **Copy**: it SHALL ask for a new name and create a forecast of the same curriculum with the same lessons a week, lessons and entries, notes included. When the bar's course chose the forecast copied and may be changed, the dialog SHALL offer, ticked, to choose the copy for that course, and the course SHALL then use the copy. The copy SHALL then be opened.
- **Rename**: in place, in the page's heading: a click on the heading, or Enter or F2 with the focus on it, SHALL turn it into a field holding the name (`planning-bricks`, "A text is shown as text and becomes a field when it is worked on"). Enter or the focus leaving the field SHALL store the name; Escape SHALL keep the old name. A stored rename SHALL be confirmed beside the name, in words, and SHALL offer Undo, which restores the old name. A name that is empty, too long or not unique within the curriculum SHALL be refused, told beside the field, and SHALL keep the field open with what was typed. Courses that chose it SHALL keep it.
- **Delete**: in the danger dialog of `exam-ui-conventions`. The dialog SHALL name the forecast, SHALL list as what is lost its lessons with their number and the courses that chose it, each by class and subject as far as the reader may see them and by their number otherwise, SHALL say that those courses use no lesson plan afterwards while their lesson logs stay as they are, and SHALL say that it cannot be undone. The focus SHALL start on Cancel, and the confirming button SHALL be in the danger style and name the action. A refusal SHALL be shown in the dialog. Once confirmed, those courses SHALL use none, and the forecast SHALL be gone, with its lessons and entries.

An entry of a copy SHALL count, for whether a plan's text entry covers it (`lesson-forecast`, "The forecast shows through where nothing is planned"), as the entry it was copied from, and so on back to the first original. So a course that took texts over from a forecast and then chooses a copy of it SHALL reach the same lesson of the copy as of the original.

#### Scenario: We do something different

- **WHEN** a teacher of `4BHIF` with `WMC` chosen in the bar copies `WMC 4`, which the course chose, as `WMC 4 – Maier` and leaves the offer ticked
- **THEN** `WMC 4 – Maier` holds the same lessons as `WMC 4`, the course `WMC` of `4BHIF` uses it, and `4AHIF` and `4IHIF` still use `WMC 4`

#### Scenario: Taken-over texts after copying

- **WHEN** the plan of `4BHIF` took over the text `Test 1` from lesson 18 of `WMC 4`, and the course then chooses its copy `WMC 4 – Maier`
- **THEN** the lesson reached in `WMC 4 – Maier` is lesson 18, as it was in `WMC 4`

#### Scenario: Renaming

- **WHEN** a teacher clicks the heading `WMC 4 – Maier`, types `WMC 4 – Docker first` and presses Enter
- **THEN** the heading reads `WMC 4 – Docker first`, beside it the rename is confirmed with Undo, and `4BHIF WMC` still uses it, under its new name

#### Scenario: Undoing a rename

- **WHEN** the teacher chooses Undo beside the name
- **THEN** the heading reads `WMC 4 – Maier` again, still after a reload

#### Scenario: A name that is taken

- **WHEN** a teacher renames `WMC 4 – Maier` to `WMC 4` while the curriculum holds `WMC 4`
- **THEN** the rename is refused and told beside the field, the field keeps `WMC 4`, and the lesson plan keeps its name

#### Scenario: Deleting a shared forecast

- **WHEN** a teacher deletes `WMC 4`, which `4AHIF WMC` and `4IHIF WMC` chose, and confirms the dialog that names both
- **THEN** the forecast is gone, and both courses use no forecast

#### Scenario: The dialog opens on Cancel

- **WHEN** a teacher chooses Delete for `WMC 4` with its 108 lessons and presses Enter at once
- **THEN** the dialog had named `WMC 4`, its 108 lessons, `4AHIF WMC` and `4IHIF WMC`, the focus was on Cancel, the dialog is closed, and the forecast is still there
