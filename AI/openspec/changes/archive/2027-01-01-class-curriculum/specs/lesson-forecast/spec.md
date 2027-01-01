## MODIFIED Requirements

### Requirement: The forecast is edited on a page like a plan

Each forecast SHALL have a page of its own, reached from its curriculum's page. The page SHALL carry the forecast's name and its curriculum's name. It SHALL show each semester's lessons numbered, in rows of the forecast's lessons a week, or in the calendar weeks of a course while that course's dates are shown ("A lesson plan's page shows a course's dates of this year"), each lesson with its entries as a plan shows them: kind, name as a link, note, a dead page marked. The page SHALL be built as the board of a class's curriculum is (`class-curriculum`): the lessons in a grid that scrolls in a frame of its own under the heads of its columns, and the curriculum in a sheet at the right of the grid, which scrolls by itself and folds away, each block's title on the tint of the subject's colour and each item ticked when this forecast holds an entry made from it or of the same page. On a narrow screen the sheet SHALL stand below the grid.

A teacher SHALL be able to:

- fill a lesson by dragging an item of the curriculum to a place in it, or by "Add to the chosen lesson" in the list a click on the item unfolds, after which the choice moves to the next lesson of the semester without entries, and to a new lesson at the semester's end when there is none; the list and the highlight SHALL be those of the lesson log (`lesson-plan`, "Where an item of the curriculum is used"), each lesson named by its semester and number and by its date when dates are shown;
- add a page from the corpus picker or a text to a lesson, change an entry's note or text in a field that saves as it changes, reorder a lesson's entries, and remove an entry;
- drag an entry to another lesson, and drag a lesson onto another, the lessons between each taking their neighbour's entries as in a plan;
- push from a lesson on, which SHALL move every lesson's entries from that lesson to the semester's end one lesson on and add a lesson at the end, and pull back from a lesson without entries, which SHALL move them one lesson back and remove the last lesson;
- add a lesson at a semester's end and remove a lesson without entries;
- set the lessons a week.

Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome. Removing, dragging, pushing and pulling SHALL offer Undo (`exam-ui-conventions`), and an Undo SHALL restore only the forecast it was offered for. Everything SHALL be possible by keyboard as on the plan's page. A forecast without lessons SHALL lead to adding the first lesson and SHALL say that a forecast can be derived with an LLM over MCP.

The page that showed the forecast of a curriculum before (`/exam/curricula/:id/forecast`) SHALL lead to that curriculum's only forecast when it has exactly one, and to the curriculum's page otherwise.

#### Scenario: Filling by clicks

- **WHEN** a teacher chooses lesson 1 of the first semester of an empty forecast and chooses "Add to the chosen lesson" on three items of the curriculum
- **THEN** lessons 1, 2 and 3 hold one entry each, the three items are ticked, and the chosen lesson is a new lesson 4

#### Scenario: Ticks of this forecast only

- **WHEN** the forecast `WMC 4` holds an entry made from the item `Docker`, and a teacher opens the forecast `WMC 4 – Docker first`, which holds none
- **THEN** `Docker` is not ticked there

#### Scenario: Making room for a topic

- **WHEN** lessons 10 to 54 hold entries and a teacher pushes from lesson 10
- **THEN** lesson 10 is empty, lesson 11 holds what lesson 10 held, the semester has 55 lessons, and Undo brings the 54 back

#### Scenario: Taking a buffer out

- **WHEN** lesson 20 is empty and a teacher pulls back from it
- **THEN** lesson 20 holds what lesson 21 held, and the semester is one lesson shorter

#### Scenario: Dragging a lesson

- **WHEN** lessons 4, 5 and 6 hold A, B and C, and a teacher drags lesson 6 onto lesson 4
- **THEN** they hold C, A and B

#### Scenario: Lessons a week

- **WHEN** a teacher sets the lessons a week of a forecast of 54 lessons from 3 to 2 while no course's dates are shown
- **THEN** the first semester is shown as 27 teaching weeks, no lesson changed, and the other forecasts of the curriculum keep their lessons a week

#### Scenario: An empty forecast

- **WHEN** a teacher opens the page of a forecast without lessons
- **THEN** the page offers adding the first lesson and names the derivation over MCP

#### Scenario: An old link

- **WHEN** a teacher opens `/exam/curricula/7/forecast` and the curriculum 7 holds the forecasts `WMC 4` and `WMC 4 – Maier`
- **THEN** the curriculum's page opens with its list of forecasts

#### Scenario: Dropped into a lesson

- **WHEN** lesson 1 is chosen and a teacher drags an item to the first place of lesson 12
- **THEN** it is the first entry of lesson 12, and lesson 1 is unchanged

### Requirement: A lesson plan's page carries its name as heading and one row of head

The page of a lesson plan SHALL have the lesson plan's name as its heading. Before its grid it SHALL show that heading and one band, joined to the grid's frame as the board's is (`class-curriculum`), that holds the page's tools and notices, among them the subject's name on its colour, its curriculum's name as a link, the lessons a week, Copy and Delete, the course whose dates it shows or the hint that choosing a course shows its dates (`A lesson plan's page shows a course's dates of this year`), and the page's save status. The band SHALL also say which courses use the lesson plan ("A lesson plan says which courses use it"). Everything the page showed before its grid SHALL stay reachable from that band. At a phone's width the band SHALL wrap without the page scrolling sideways.

#### Scenario: The head of WMC 4

- **WHEN** a teacher opens the lesson plan `WMC 4` with `4BHIF WMC` in the bar
- **THEN** the page's heading reads `WMC 4`, and the band between it and the grid names the curriculum, the lessons a week and `4BHIF WMC` as the course of the dates, and offers Copy and Delete

### Requirement: A lesson plan says which courses use it

In the band above its grid a lesson plan's page SHALL list the courses of school years that are not closed that chose it, by class and subject, with the year when it is not the current one, as far as the reader may see their classes; courses the reader may not see SHALL be told by their number. When no course chose it, the page SHALL say so.

Each listed course SHALL be a link that shows this page with that course's dates, and SHALL choose the course in the bar as well, so that the page and the bar never name different courses. The course whose dates are shown SHALL be marked as such, in words for assistive technology. A course chosen in the bar that uses the curriculum but did not choose this lesson plan SHALL show its dates as before, and the page SHALL say that this course does not use the lesson plan. Choosing a course here SHALL NOT change which lesson plan any course uses.

#### Scenario: Three parallel classes

- **WHEN** `4AHIF WMC` and `4IHIF WMC` chose `WMC 4` and a teacher of both opens it without a course in the bar
- **THEN** the page lists both, and choosing `4IHIF WMC` shows its dates and `4IHIF` and `WMC` in the bar

#### Scenario: A class one may not see

- **WHEN** `4BHIF WMC` chose the lesson plan too and the reader is neither entered in `4BHIF` nor an admin
- **THEN** the page says that one more course uses it, without naming it

#### Scenario: Not this course's plan

- **WHEN** the bar shows `4BHIF WMC`, which uses the curriculum and chose `WMC 4 – Maier`, and the teacher opens `WMC 4`
- **THEN** the page shows the dates of `4BHIF WMC` and says that it does not use this lesson plan

#### Scenario: Used by nobody

- **WHEN** no course chose the lesson plan
- **THEN** the page says that no course uses it
