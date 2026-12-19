## MODIFIED Requirements

### Requirement: The forecast shows through where nothing is planned

For a course that uses the forecast, an entry of the forecast SHALL count as covered: a text when the course's plan holds an entry taken over from it; a page when it is among the first *n* entries of that page in the forecast's order, *n* being the number of entries of that page the course's plan holds. For each semester the forecast lesson the course has reached SHALL be the last one that holds a covered entry, and none while no entry is covered.

The plan SHALL show, in each open lesson of a semester in order of date and period, the entries of the next forecast lesson of that semester after the one reached — the first open lesson the first after it, the second the next, and so on. A lesson SHALL be open when its date is today or later, it takes place, it was not held, it holds no entry of the plan other than task bricks (`lesson-log-tasks`), and no sitting of a test of the course overlaps it. A forecast lesson without entries SHALL take an open lesson and show nothing in it. Forecast lessons for which no open lesson of their semester is left SHALL NOT be shown.

A forecast entry SHALL be shown as the plan shows an entry — kind, name as a link, note — pale and marked as forecast, not by paleness alone, and SHALL say so in its accessible name. It SHALL NOT be stored in the course's plan, SHALL NOT be dragged, pushed or pulled, and SHALL NOT count as an entry anywhere else: a lesson that shows forecast entries SHALL still count as holding no entry.

Because the forecast is laid out anew on every reading, it SHALL follow the plan by itself: when real entries are pushed, pulled, dragged, added or removed, when a lesson is cancelled or held, and when the forecast or the curriculum's choice changes.

#### Scenario: Behind the planned weeks

- **WHEN** the plan of `WMC` of `4BHIF` holds real entries up to Monday 2026-12-21 that cover the forecast up to lesson 36, the lessons from Monday 2027-01-11 on are empty, and the forecast's lessons 37, 38 and 39 hold D, E and F
- **THEN** the three lessons of Monday 2027-01-11 show D, E and F as forecast, and the lessons of Monday 2027-01-18 show lessons 40 to 42

#### Scenario: The class is pushed back

- **WHEN** a teacher pushes the plan from Monday 2026-12-14, period 1 across all columns, so that the last real entry now stands in the first lesson of Monday 2027-01-11
- **THEN** that lesson shows its real entry, the second lesson of that Monday shows D as forecast, and nothing of the forecast was skipped or shown twice

#### Scenario: A page in three lessons

- **WHEN** the forecast holds `(03) First REST Service 1 (EXE)` in its lessons 5, 6 and 7, and the course's plan holds that page in two lessons
- **THEN** the forecast is reached up to lesson 6 as far as that page goes, and lesson 7 is still to come

#### Scenario: Across the holidays and a test

- **WHEN** the Mondays 2026-12-28 and 2027-01-04 are in the Christmas break and a sitting covers periods 4 and 5 of Monday 2027-01-11
- **THEN** no forecast entry is shown in the break or in the two lessons of the test, and the forecast continues in the next open lesson

#### Scenario: An open lesson between planned ones

- **WHEN** the first lesson of Monday 2027-01-11 is empty while the lessons after it hold real entries
- **THEN** that lesson shows the next forecast lesson after the one reached, and the planned lessons show their real entries only

#### Scenario: The semester ends first

- **WHEN** six forecast lessons of the first semester are still to come and only four open lessons are left before the summer semester starts
- **THEN** four are shown, none of the first semester's forecast is shown in the summer semester, and the summer semester shows its own forecast from its first lesson

#### Scenario: The past

- **WHEN** a lesson of last week holds no entry and was not held
- **THEN** it shows no forecast entry

#### Scenario: A homework is handed out

- **WHEN** the first lesson of Monday 2027-01-11 holds only the hand-out brick of a homework
- **THEN** it shows the next forecast lesson beside that brick, as an empty lesson would

### Requirement: A teacher is warned about an unprepared lesson

A lesson of a teacher SHALL count as unprepared when it starts within the next seven days, takes place, was not held, no sitting of a test of the course overlaps it, it shows no forecast entry, and it holds no entry of the plan other than task bricks (`lesson-log-tasks`) or holds an entry whose page no longer exists. Forecast entries the lesson shows SHALL make it prepared, as a text entry does; task bricks SHALL NOT.

The course's page SHALL show the warning at the teacher's next lesson (`lesson-plan`) when that lesson is unprepared. Where the next lesson shows forecast entries, the page SHALL show them, marked as forecast, with the action that takes them over, without a warning. The warning SHALL NOT rely on colour alone and SHALL name what is missing: nothing planned, or a page that no longer exists. A course without lessons of the teacher SHALL warn about nothing, and nothing SHALL be warned about in a closed school year.

#### Scenario: Only the forecast

- **WHEN** `amaier`'s lesson of Monday 2026-12-21, period 1 holds no entry and shows D as forecast, and `amaier` opens the course's page on Friday 2026-12-18
- **THEN** the next lesson is shown with D as forecast and "Take over", without a warning, and it is not counted as unprepared

#### Scenario: A text is enough

- **WHEN** that lesson holds the text entry `Revision for the test`
- **THEN** the lesson is not warned about

#### Scenario: A dead page

- **WHEN** that lesson holds an entry whose page was moved
- **THEN** the warning says that a page no longer exists and links to the plan

#### Scenario: A test

- **WHEN** a sitting of a test of the course covers that lesson
- **THEN** the lesson is not warned about

#### Scenario: Beyond a week

- **WHEN** the teacher's next lesson that takes place is on Monday 2027-01-11 and today is Tuesday 2026-12-22
- **THEN** the course's page names the lesson without a warning

#### Scenario: Only a due brick

- **WHEN** that lesson holds only the due brick of a homework and the course chose no forecast
- **THEN** the lesson is warned about as holding nothing planned

#### Scenario: No forecast chosen

- **WHEN** the course `WMC` of `4AHIF` chose no forecast and its lesson of Monday 2026-12-21, period 1 holds no entry
- **THEN** the lesson is warned about as holding nothing planned

## ADDED Requirements

### Requirement: A lesson plan's row is clearly bounded

On a lesson plan's page, each row SHALL be set apart from the rows above and below it by a boundary that is clearly stronger than the borders between the lessons within the row, so that a reader looking at one lesson perceives where its row begins and ends, as in the lesson log (`lesson-plan`). It SHALL hold with and without a course's dates, in light and in dark mode against every look of a lesson, in Chromium and in Firefox, and at a phone's width.

#### Scenario: A lesson plan with dates

- **WHEN** a teacher opens the lesson plan `WMC 4` with `4BHIF WMC` in the bar and looks at lesson 4
- **THEN** its row has a boundary above and below that is clearly stronger than the lines between its lessons

#### Scenario: Without dates

- **WHEN** the teacher opens the lesson plan without a course in the bar
- **THEN** its rows are bounded alike
