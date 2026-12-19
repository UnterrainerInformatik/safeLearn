## MODIFIED Requirements

### Requirement: A curriculum carries a forecast as a row of lessons per semester

A curriculum (`curriculum`) SHALL be able to hold any number of forecasts. Each forecast SHALL be a record of its own with a name of 1 to 80 characters, unique within its curriculum regardless of case. For the first and for the second semester it SHALL hold an ordered row of forecast lessons. A forecast SHALL belong to exactly one curriculum and SHALL draw only on that curriculum: an entry made from a curriculum item SHALL name an item of that curriculum. A forecast lesson SHALL hold entries in an order, each a page of the corpus, stored by its path, with an optional note of up to 200 characters, or a text of 1 to 200 characters, as a lesson of a plan does (`lesson-plan`). A forecast lesson without entries SHALL be allowed and SHALL stand for a lesson kept free. A forecast SHALL hold no dates, no weekdays, no periods and no teachers. An entry whose path names no page of the corpus SHALL be kept and SHALL count as dead. The references page SHALL list its path with the curriculum's, counting the entries of all the curriculum's forecasts with the curriculum's items, and a correction there SHALL repair all of them (`corpus-references`).

Each forecast SHALL carry the number of lessons a teaching week of it has, from 1 to 10 and 3 unless set. That number SHALL change how the forecast is laid out for reading and nothing else.

Every teacher SHALL be able to read, create and change every forecast of every curriculum. A student SHALL be refused. Deleting a curriculum SHALL remove its forecasts. A forecast without lessons SHALL be allowed and SHALL show nothing in any course.

#### Scenario: A forecast of three lessons a week

- **WHEN** a teacher gives the curriculum `WMC 4` a forecast `WMC 4 – Maier` whose first semester holds 54 lessons, with 3 lessons a week
- **THEN** the forecast is shown as 18 teaching weeks of three lessons each, and it holds no date

#### Scenario: Two forecasts of one curriculum

- **WHEN** `WMC 4` holds the forecasts `WMC 4` with 3 lessons a week and `WMC 4 – Docker first` with 2
- **THEN** both are kept apart, and changing a lesson of one changes nothing in the other

#### Scenario: A name used twice

- **WHEN** a teacher names a second forecast of `WMC 4` `wmc 4 – maier` while `WMC 4 – Maier` exists
- **THEN** the name is refused, and a forecast of another curriculum may carry it

#### Scenario: A buffer

- **WHEN** the lesson before the one that holds the text `Test 1` is left without entries
- **THEN** the forecast keeps it as a lesson of its own

#### Scenario: A moved page

- **WHEN** `(04) Queries (PRES).md` is moved, and `WMC 4` holds it in one item and in one entry each of its two forecasts
- **THEN** the references page lists the stored path once for `WMC 4` with three places, and applying the proposed path repairs the item and both forecast entries

#### Scenario: A student asks

- **WHEN** a student asks for a forecast of a curriculum
- **THEN** the request is refused

### Requirement: The forecast is edited on a page like a plan

Each forecast SHALL have a page of its own, reached from its curriculum's page. The page SHALL carry the forecast's name and its curriculum's name. It SHALL show each semester's lessons numbered and in rows of the forecast's lessons a week, each lesson with its entries as a plan shows them: kind, name as a link, note, a dead page marked. The curriculum SHALL be shown beside it, each item ticked when this forecast holds an entry made from it or of the same page.

A teacher SHALL be able to:

- fill a lesson by choosing it and clicking an item of the curriculum, after which the choice moves to the next lesson of the semester without entries, and to a new lesson at the semester's end when there is none; with Shift held the choice stays;
- add a page from the corpus picker or a text to a lesson, change an entry's note or text in a field that saves as it changes, reorder a lesson's entries, and remove an entry;
- drag an entry to another lesson, and drag a lesson onto another, the lessons between each taking their neighbour's entries as in a plan;
- push from a lesson on, which SHALL move every lesson's entries from that lesson to the semester's end one lesson on and add a lesson at the end, and pull back from a lesson without entries, which SHALL move them one lesson back and remove the last lesson;
- add a lesson at a semester's end and remove a lesson without entries;
- set the lessons a week.

Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome. Removing, dragging, pushing and pulling SHALL offer Undo (`exam-ui-conventions`), and an Undo SHALL restore only the forecast it was offered for. Everything SHALL be possible by keyboard as on the plan's page. A forecast without lessons SHALL lead to adding the first lesson and SHALL say that a forecast can be derived with an LLM over MCP.

The page that showed the forecast of a curriculum before (`/exam/curricula/:id/forecast`) SHALL lead to that curriculum's only forecast when it has exactly one, and to the curriculum's page otherwise.

#### Scenario: Filling by clicks

- **WHEN** a teacher chooses lesson 1 of the first semester of an empty forecast and clicks three items of the curriculum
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

- **WHEN** a teacher sets the lessons a week of a forecast of 54 lessons from 3 to 2
- **THEN** the first semester is shown as 27 teaching weeks, no lesson changed, and the other forecasts of the curriculum keep their lessons a week

#### Scenario: An empty forecast

- **WHEN** a teacher opens the page of a forecast without lessons
- **THEN** the page offers adding the first lesson and names the derivation over MCP

#### Scenario: An old link

- **WHEN** a teacher opens `/exam/curricula/7/forecast` and the curriculum 7 holds the forecasts `WMC 4` and `WMC 4 – Maier`
- **THEN** the curriculum's page opens with its list of forecasts

## REMOVED Requirements

### Requirement: A course switches the forecast on

**Reason**: A curriculum holds several forecasts now. A switch cannot say which of them a course shows.

**Migration**: "A course chooses one forecast of its curriculum" replaces it. Migration 048 points every course that had the forecast switched on to the forecast its curriculum had, which becomes the curriculum's first named forecast.

## ADDED Requirements

### Requirement: A course chooses one forecast of its curriculum

A course SHALL use one forecast of the curriculum it uses, or none, and none for a new course. A course *uses the forecast* in the sense of this capability when it has chosen one, and then the forecast is the one it chose. Every teacher who may see the course's class SHALL be able to choose it on the course's page and on the plan's page, among the forecasts of the course's curriculum and "none", and the choice SHALL be saved as it is made. While the course uses no curriculum, or its curriculum has no forecast, the choice SHALL NOT be offered and the page SHALL say what is missing, with a link to the curriculum where it has one. Several courses SHALL be able to choose the same forecast. A forecast of another curriculum SHALL be refused.

In a closed school year the choice SHALL be shown and SHALL NOT be changeable. Copying a course into the class of the next school year SHALL NOT copy it. Changing the choice SHALL change no entry of the course's plan and nothing in any forecast: the course SHALL hold only its real entries. Deleting a forecast SHALL leave the courses of open years that chose it with none.

#### Scenario: Choosing a forecast

- **WHEN** a teacher of `4BHIF` chooses the forecast `WMC 4 – Maier` for the course `WMC`, which uses `WMC 4`
- **THEN** the plan shows entries of `WMC 4 – Maier` in its empty coming lessons, and the course's stored entries are what they were

#### Scenario: Parallel classes share one

- **WHEN** `WMC` of `4AHIF` and `WMC` of `4BHIF` both choose `WMC 4`, and a teacher changes lesson 40 of `WMC 4`
- **THEN** both plans show the change on their next reading

#### Scenario: A curriculum without forecasts

- **WHEN** the course uses a curriculum that has no forecast
- **THEN** no choice is offered, and the page says that the curriculum has no lesson plan and links to it

#### Scenario: Choosing none

- **WHEN** the teacher chooses none
- **THEN** the plan shows the real entries only

#### Scenario: A forecast of another curriculum

- **WHEN** a request chooses a forecast of `POSE 3` for a course that uses `WMC 4`
- **THEN** the request is refused, and the course keeps its choice

#### Scenario: A closed year

- **WHEN** a teacher opens the course page of `WMC` of `4BHIF 2025/26`, a closed year
- **THEN** the chosen forecast is named and cannot be changed

### Requirement: A curriculum's page lists its forecasts

A curriculum's page SHALL list its forecasts by name, in the order of their names. With each forecast it SHALL name the courses of the current school year that chose it, by class and subject, as far as the reader may see their classes, and each entry SHALL link to the forecast's page. The page SHALL offer to create a forecast under a new name, which SHALL start without lessons and with 3 lessons a week.

Opening a forecast from this list SHALL choose a course in the bar when exactly one of the reader's own courses chose that forecast: a course of the current school year in a class the reader is entered in. The bar SHALL then show that course's year, class and course. Otherwise the bar SHALL keep its choice.

#### Scenario: Two forecasts and three classes

- **WHEN** `WMC 4` holds `WMC 4`, chosen by `4AHIF` and `4IHIF`, and `WMC 4 – Maier`, chosen by `4BHIF`
- **THEN** the curriculum's page lists both, `WMC 4` with `4AHIF WMC` and `4IHIF WMC`, and `WMC 4 – Maier` with `4BHIF WMC`

#### Scenario: One own course

- **WHEN** `amaier`, entered in `4BHIF` only, opens `WMC 4 – Maier` from the list with no course chosen in the bar
- **THEN** the forecast's page opens with `4BHIF` and `WMC` chosen in the bar, and Planning offers its lesson log

#### Scenario: Several own courses

- **WHEN** a teacher entered in `4AHIF` and `4IHIF` opens `WMC 4` from the list while the bar shows `4BHIF`
- **THEN** the forecast's page opens, and the bar still shows `4BHIF`

#### Scenario: A new forecast

- **WHEN** a teacher creates the forecast `WMC 4 – Projects` on the page of `WMC 4`
- **THEN** it is listed without courses, and its page offers adding the first lesson

### Requirement: A forecast is copied, renamed and deleted

A forecast's page SHALL offer:

- **Copy**: it SHALL ask for a new name and create a forecast of the same curriculum with the same lessons a week, lessons and entries, notes included. When the bar's course chose the forecast copied and may be changed, the dialog SHALL offer, ticked, to choose the copy for that course, and the course SHALL then use the copy. The copy SHALL then be opened.
- **Rename**: under a name unique within the curriculum. Courses that chose it SHALL keep it.
- **Delete**: after a confirmation that names the courses that chose it, as far as the reader may see them, and their number otherwise. Those courses SHALL then use none. The forecast SHALL be gone, with its lessons and entries.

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
