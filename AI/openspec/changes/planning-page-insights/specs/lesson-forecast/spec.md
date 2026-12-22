## ADDED Requirements

### Requirement: A lesson plan says whether it fits the year

While a course's dates are shown, each semester of a lesson plan SHALL say in its heading how many lessons are planned, how many lessons of the course take place in that semester of the school year, and either how many of these are left open, or by how many the lesson plan has too many, or that it fits exactly. Every lesson of the lesson plan SHALL count as planned, one kept free included, since each takes a lesson of the course. Too many SHALL be set apart as a warning, in words and not by colour alone. A semester of the lesson plan without lessons SHALL say so too.

The numbers SHALL follow every change of the lesson plan without a reload. Without dates the heading SHALL say how many lessons are planned and nothing about the year.

#### Scenario: The plan stops in November

- **WHEN** the first semester of `WMC 4` holds 30 lessons, the last dated 05.11., and `4BHIF WMC` has 58 lessons that take place in it
- **THEN** its heading says 30 planned, 58 take place, 28 open

#### Scenario: Too many

- **WHEN** the second semester holds 60 lessons and 54 take place
- **THEN** its heading says 60 planned, 54 take place, 6 too many, as a warning

#### Scenario: A lesson is added

- **WHEN** the teacher adds a lesson to the first semester
- **THEN** its heading says 31 planned and 27 open at once

### Requirement: A lesson plan says which courses use it

Below its name a lesson plan's page SHALL list the courses of school years that are not closed that chose it, by class and subject, with the year when it is not the current one, as far as the reader may see their classes; courses the reader may not see SHALL be told by their number. When no course chose it, the page SHALL say so.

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

### Requirement: A copied lesson plan says that it is the copy

When the page opens on a lesson plan just copied, it SHALL say once that this is the copy, of which lesson plan, with a link to it, and which course uses the copy now, or that no course does. The notice SHALL be told to assistive technology, SHALL NOT take the focus, SHALL stay until it is closed or the page is left, and SHALL NOT come back on a reload.

#### Scenario: Copied for 4BHIF

- **WHEN** a teacher copies `WMC 4` as `WMC 4 – Maier` with `4BHIF WMC` in the bar and leaves the offer to choose the copy ticked
- **THEN** the page of `WMC 4 – Maier` says that it is the copy of `WMC 4` and that `4BHIF WMC` now uses it

#### Scenario: Copied without a course

- **WHEN** the offer was unticked
- **THEN** the page says that it is the copy of `WMC 4` and that no course uses it yet

## MODIFIED Requirements

### Requirement: The forecast is edited on a page like a plan

Each forecast SHALL have a page of its own, reached from its curriculum's page. The page SHALL carry the forecast's name and its curriculum's name. It SHALL show each semester's lessons numbered, in rows of the forecast's lessons a week, or in the calendar weeks of a course while that course's dates are shown ("A lesson plan's page shows a course's dates of this year"), each lesson with its entries as a plan shows them: kind, name as a link, note, a dead page marked. The curriculum SHALL be shown beside it, each item ticked when this forecast holds an entry made from it or of the same page.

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

### Requirement: A lesson plan's page shows a course's dates of this year

When the page of a lesson plan is opened with a course chosen, in the bar or on the page ("A lesson plan says which courses use it"), that uses the lesson plan's curriculum, in a school year that is not closed, and that the reader may read, the page SHALL carry that course's dates: the n-th lesson of a semester of the lesson plan SHALL show the date, weekday and period of the n-th lesson of the course that takes place in that semester of the school year, cancelled lessons not counted. The page SHALL name the course whose dates it shows and SHALL say that the dates follow the lesson plan lesson by lesson, not what the lesson log holds.

With dates the lesson plan's rows SHALL be the calendar weeks of the course: a row SHALL hold the lessons dated in one week, SHALL name that week by its Monday's date and its number as the lesson log does (`lesson-plan`), and each lesson SHALL stand in the column of its weekday and period, the columns being the course's weekly lessons. A week in which no lesson of the lesson plan falls SHALL have no row. The lessons a week of the lesson plan SHALL then lay out nothing, and the page SHALL say so where they are set. Lessons for which the course has no lesson left SHALL follow the last week in rows as wide as the course's, under words that say so and not under a week.

With dates the page SHALL bring the first lesson dated in the current week into view when it opens; when none is, the next lesson dated after today, across semesters and holidays; and when none follows, the last dated lesson. It SHALL show its lessons in the lesson log's looks (`lesson-plan`): the one that runs now, or else the next one, on the light orange ground with the words "Now" or "Next lesson"; only the row that holds that lesson standing as a card; every other lesson, past or to come, on the plain ground, a past one said to be past for assistive technology. The row of the current week SHALL say "This week", and no other row SHALL.

Time off that cancels lessons of the course SHALL stand between the lessons it falls between, as a row on the lesson log's grey band with its days and its name, and with the periods when it covers only some of a day. Time off between two lessons of one row SHALL part the row there, the lessons keeping their columns and each part showing the dates it spans; the arrow keys SHALL move across it as within one row. Time off between two weeks SHALL stand between their rows. A break that a public holiday cuts SHALL stand once, with its whole span. Time off that cancels no lesson of the course SHALL NOT be shown.

A lesson of the lesson plan beyond the last lesson the course has in that semester SHALL say that the course has no lesson left for it. Before the school year starts the first lesson SHALL be the next one; after it has ended the page SHALL open at its top.

The dates SHALL be shown only: they SHALL NOT change the lesson plan, what its lessons hold, their numbers or what moving does, and other courses that chose the lesson plan SHALL NOT be affected. The dates SHALL follow the page's changes: after lessons are added, removed, pushed or pulled, every lesson SHALL show the date of its new number. The marks SHALL follow the clock while the page is open.

Without a course chosen, with a course of another curriculum or of a closed year, or with a course without lessons or a school without periods, the page SHALL show the lesson plan counted in weeks and lessons as before, and SHALL say that choosing a course shows its dates.

#### Scenario: The dates of 4BHIF

- **WHEN** `WMC` of `4BHIF` uses the curriculum `WMC 4` and has lessons on Monday, periods 1, 4 and 5 from Monday 2026-09-14 on, and a teacher opens the lesson plan `WMC 4` with that course in the bar
- **THEN** lesson 1 of the first semester shows Monday 2026-09-14, period 1, lesson 3 shows period 5 of that day, lesson 4 shows Monday 2026-09-21, period 1, and the page names `4BHIF WMC` as the course of the dates

#### Scenario: A cancelled lesson is not counted

- **WHEN** period 4 of Monday 2026-09-21 is off for the school
- **THEN** lesson 5 shows Monday 2026-09-21, period 5, and lesson 6 shows Monday 2026-09-28, period 1

#### Scenario: The current week

- **WHEN** the teacher opens that page on Saturday 2026-12-19
- **THEN** the lessons dated Monday 2026-12-14 are in view on the plain ground like the lessons before them, the lesson dated Monday 2026-12-21, period 1 stands on the orange ground and says "Next lesson", and the lessons after it stand on the plain ground, as in the lesson log

#### Scenario: Four lessons a week on a plan of three

- **WHEN** the lesson plan has 3 lessons a week and the course is taught on Monday, periods 1 and 2, and Thursday, periods 3 and 4
- **THEN** lessons 1 to 4 stand in the row of the first week in four columns, lesson 5 begins the next week, and no row runs from Thursday to Monday

#### Scenario: No lesson this week

- **WHEN** the teacher opens the page on Wednesday 2026-12-30 in the Christmas break, and lesson 44 is dated Monday 2027-01-11
- **THEN** lesson 44 is in view and says "Next lesson"

#### Scenario: The lesson plan ended

- **WHEN** no lesson of the lesson plan is dated after today, and its last is dated 2027-05-20
- **THEN** the page opens with that lesson in view

#### Scenario: More lessons than the semester has

- **WHEN** the lesson plan holds 60 lessons in the first semester and the course has 54 lessons that take place in it
- **THEN** lessons 55 to 60 say that the course has no lesson left for them

#### Scenario: Pushing keeps the dates in place

- **WHEN** a teacher pushes from lesson 10
- **THEN** lesson 10 is empty and shows the date it showed before, and what it held stands in lesson 11 under lesson 11's date

#### Scenario: No course in the bar

- **WHEN** a teacher opens the lesson plan without a course in the bar
- **THEN** the lessons are numbered in weeks of the lesson plan's lessons a week without dates, and the page says that choosing a course shows its dates

#### Scenario: A course of another curriculum

- **WHEN** the bar's course uses the curriculum `POSE 3` and the teacher opens a lesson plan of `WMC 4`
- **THEN** the page shows no dates

#### Scenario: The Christmas break within a row

- **WHEN** lesson 43 falls on Wednesday 2026-12-23, lesson 44 on Thursday 2027-01-07, and the school is off from 2026-12-24 to 2027-01-06 as `Weihnachtsferien`
- **THEN** a grey row `Weihnachtsferien` with `24.12. – 06.01.` stands between the row of 2026-12-21 and that of 2027-01-04, lesson 43 in Wednesday's column above it and lesson 44 in Thursday's below it

#### Scenario: A day off within a week

- **WHEN** the course is taught on Monday, Wednesday and Friday, and Wednesday 2026-10-28 is off as `Conference`
- **THEN** the row of that week is parted by a grey row `Conference` between Monday's and Friday's lesson, which keep their columns

#### Scenario: No dates, no time off

- **WHEN** the page is opened without a course in the bar
- **THEN** no time off is shown and every row stands whole
