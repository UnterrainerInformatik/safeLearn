## MODIFIED Requirements

### Requirement: The forecast is edited on a page like a plan

Each forecast SHALL have a page of its own, reached from its curriculum's page. The page SHALL carry the forecast's name and its curriculum's name. It SHALL show each semester's lessons numbered and in rows of the forecast's lessons a week, each lesson with its entries as a plan shows them: kind, name as a link, note, a dead page marked. The curriculum SHALL be shown beside it, each item ticked when this forecast holds an entry made from it or of the same page.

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

- **WHEN** a teacher sets the lessons a week of a forecast of 54 lessons from 3 to 2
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

### Requirement: The forecast shows through where nothing is planned
For a course that uses the forecast, an entry of the forecast SHALL count as covered:

- any entry, when the course's plan holds an entry taken over from it, on the page or over MCP (`mcp-planning-tools`). Such a plan entry SHALL cover that forecast entry only;
- a page, otherwise, when it is among the first *n* entries of that page in the forecast's order that are not covered by a take-over, *n* being the number of entries of that page the course's plan holds that were not taken over from the forecast;
- a planned homework (below) only when it was taken over.

For each semester the forecast lesson the course has reached SHALL be the last one that holds a covered entry, and none while no entry is covered.

The first entry of a page of the kind HW (`material-names`) in the forecast's order SHALL be a planned homework; every later entry of the same page SHALL be a page as any other. A planned homework whose page is the handout of a homework of the course (`homework-handout`) SHALL be handed out already: it SHALL NOT be shown, SHALL NOT be taken over and SHALL NOT count for the reached lesson.

The plan SHALL show, in each open lesson of a semester in order of date and period, the entries of the next forecast lesson of that semester after the one reached — the first open lesson the first after it, the second the next, and so on. A lesson SHALL be open when its date is today or later, it takes place, it holds no entry of the plan other than task bricks (`lesson-log-tasks`), held or not, and no sitting of a test of the course covers half of it or more. A forecast lesson without entries, or with only entries handed out already, SHALL take an open lesson and show nothing in it. Forecast lessons for which no open lesson of their semester is left SHALL NOT be shown.

A forecast entry SHALL be shown as the plan shows an entry — kind, name as a link, note — pale and marked as forecast, not by paleness alone, and SHALL say so in its accessible name. A planned homework SHALL be shown instead as a planned hand-out brick: in the look of a task brick (`planning-bricks`), pale and marked as planned in words, naming the homework by its handout's title and its due date, the lesson's date + 7 days. The last lesson of the course that takes place on or before that due date SHALL show a planned due brick after its entries, alike in look, or the Info of the week of the due date when there is no such lesson. A forecast entry and a planned brick SHALL NOT be stored in the course's plan, SHALL NOT be dragged, pushed or pulled, SHALL NOT be marked as held, and SHALL NOT count as an entry anywhere else: a lesson that shows forecast entries or a planned due brick SHALL still count as holding no entry.

Planned graded work of the other types (`planned-assessments`) SHALL be shown and handled as a planned homework is, with one planned brick in its lesson and its type in words. A short test, a test or a project SHALL also count as covered by an entry of its page in the course's plan, as any page does. One whose page is a handout of graded work of the course, or that the course created or took out, SHALL NOT be shown.

Because the forecast is laid out anew on every reading, it SHALL follow the plan by itself: when real entries are pushed, pulled, dragged, added, removed or marked as held, when a lesson is cancelled, when a homework is created, changed or deleted, and when the forecast or the curriculum's choice changes.

#### Scenario: Behind the planned weeks

- **WHEN** the plan of `WMC` of `4BHIF` holds real entries up to Monday 2026-12-21 that cover the forecast up to lesson 36, the lessons from Monday 2027-01-11 on are empty, and the forecast's lessons 37, 38 and 39 hold D, E and F
- **THEN** the three lessons of Monday 2027-01-11 show D, E and F as forecast, and the lessons of Monday 2027-01-18 show lessons 40 to 42

#### Scenario: The class is pushed back

- **WHEN** a teacher pushes the plan from Monday 2026-12-14, period 1 across all columns, so that the last real entry now stands in the first lesson of Monday 2027-01-11
- **THEN** that lesson shows its real entry, the second lesson of that Monday shows D as forecast, and nothing of the forecast was skipped or shown twice

#### Scenario: A page in three lessons

- **WHEN** the forecast holds `(03) First REST Service 1 (EXE)` in its lessons 5, 6 and 7, and the course's plan holds that page in two lessons, entered from the curriculum
- **THEN** the forecast is reached up to lesson 6 as far as that page goes, and lesson 7 is still to come

#### Scenario: A lesson taken over without one of its entries

- **WHEN** the forecast is reached up to lesson 38, the first lesson of Monday 2027-01-11 shows lesson 39 with `(05) SSE Chat (EXE)` and the planned homework `First Backend 3 - Queries`, and the lesson is written over MCP with `SSE Chat` by its forecast entry and without the homework
- **THEN** the forecast is reached up to lesson 39, the next open lesson shows lesson 40, no homework is created, and the planned homework is no longer shown

#### Scenario: The same page in an earlier lesson

- **WHEN** the forecast holds `(05) SSE Chat (EXE)` in lessons 37 and 39, is reached up to lesson 36, and an open lesson takes over `SSE Chat` by the forecast entry of lesson 39
- **THEN** the entry of lesson 39 is covered, the one of lesson 37 is not, and the forecast is reached up to lesson 39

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

- **WHEN** a lesson of last week holds no entry
- **THEN** it shows no forecast entry

#### Scenario: Today's lesson with a held entry

- **WHEN** today's first lesson holds one entry, marked as held
- **THEN** it shows no forecast entry, and the forecast continues in the next open lesson

#### Scenario: A homework is handed out

- **WHEN** the first lesson of Monday 2027-01-11 holds only the hand-out brick of a homework
- **THEN** it shows the next forecast lesson beside that brick, as an empty lesson would

#### Scenario: A planned homework

- **WHEN** the forecast's lesson 39 holds `(02) SSE Chat (EXE)` and `(03) First Backend 3 - Queries (HW)`, the page's first entry in the forecast, and lesson 39 is shown in the first lesson of Monday 2027-01-11
- **THEN** that lesson shows `SSE Chat` as forecast and a planned hand-out brick of `First Backend 3 - Queries`, due 18.01.2027, and the last lesson of Monday 2027-01-18 shows its planned due brick

#### Scenario: The homework page again for the correction

- **WHEN** the forecast holds `(03) First Backend 3 - Queries (HW)` again in lesson 42 with the note `Korrektur`
- **THEN** the lesson that shows lesson 42 shows it as a page entry, not as a planned homework

#### Scenario: Already handed out by hand

- **WHEN** the course has the homework `First Backend 3 - Queries` with that page as its handout, created in the gradebook, and the forecast is reached up to lesson 36
- **THEN** no lesson shows a planned homework of that page, lesson 39 shows `SSE Chat` only, and the forecast is still reached up to lesson 36

#### Scenario: A short test leaves the lesson open

- **WHEN** the lesson of Monday 2027-01-11, period 1, 08:00 to 08:50, holds no entry and a short test runs in it from 08:10 to 08:30
- **THEN** the lesson shows the next forecast lesson beside the test

#### Scenario: A short test's page in an older log

- **WHEN** the course's plan holds the page `(02) Quickie CDI (STST)` as an entry from before this change
- **THEN** the forecast's entry of that page counts as covered, and the reached lesson is what it was

### Requirement: The forecast is taken over, and a plan goes back to it
A lesson that shows forecast entries SHALL offer, to a user who may change the plan, to take them over: the lesson SHALL then hold them as entries of the plan, in their order and with their notes, each remembered as taken over from its forecast entry. A second action SHALL take over every lesson that shows forecast entries up to and including that lesson. Changing the note of a forecast entry in the cell SHALL take over its lesson first. Filling such a lesson from the curriculum or the picker SHALL add the new entry only; the forecast entries are no longer shown there, because the lesson now holds an entry.

Taking over a planned homework SHALL create a homework of the course (`gradebook-sheet`, `homework-handout`) instead of a page entry: its handout SHALL be the page, its handout SHALL be visible from the lesson's date, its due date SHALL be that date + 7 days and follow its hand-out day (`homework-handout`), its name SHALL follow its handout, and it SHALL have no maximum in points. Its hand-out brick (`lesson-log-tasks`) SHALL stand in that lesson in the planned homework's place, remembered as taken over from it, and its due brick where its due date places it. On a course bound to a classroom its assignment SHALL be created as for any new homework (`submission-platform`). The page SHALL say which homework was created, with its due date.

Taking over planned graded work of another type SHALL create it as `planned-assessments` says, or leave it waiting in the lesson when it cannot be created yet. The page SHALL name everything that was created and everything that waits.

Each lesson that takes place SHALL offer "Back to the forecast from here": it SHALL remove the plan's entries that are not held from that lesson to the end of the school year, after a confirmation that names the number of entries, so that the forecast shows there again where a lesson is left without entries. Held entries, task bricks, the graded work created by taking over and the weeks' notes SHALL stay.

Each of these SHALL be saved as one change and SHALL offer Undo as a move of the plan does. Undo of a take-over SHALL delete the homework it created while that homework has no result, no note and the same handout; otherwise Undo SHALL be refused and say why. The assignment of a deleted homework SHALL stay on the platform, as for any deleted column.

#### Scenario: Taking over one lesson

- **WHEN** the first lesson of Monday 2027-01-11 shows D as forecast and a teacher takes it over
- **THEN** the lesson holds D as an entry of the plan, shown as any entry, and the lessons after it show the forecast as before

#### Scenario: Taking over three weeks

- **WHEN** a teacher chooses "Take over up to here" on the last lesson of Monday 2027-01-25
- **THEN** every lesson from today to that lesson that showed forecast entries holds them as entries of the plan, and Undo makes them forecast again

#### Scenario: A note on a forecast entry

- **WHEN** a teacher types `up to Step 2` into the note of a forecast entry
- **THEN** its lesson's forecast entries are entries of the plan, and that one carries the note

#### Scenario: Taking over a planned homework

- **WHEN** the first lesson of Monday 2027-01-11 shows `SSE Chat` and the planned homework `First Backend 3 - Queries`, and a teacher takes it over
- **THEN** the lesson holds `SSE Chat` and the hand-out brick of the new homework `First Backend 3 - Queries`, visible from 2027-01-11 and due on 2027-01-18, the gradebook shows its column, the page names it with its due date, and no lesson shows the planned homework any more

#### Scenario: Undo of the take-over

- **WHEN** the teacher presses Undo right after that take-over
- **THEN** the lesson shows the forecast again with the planned homework, and the homework `First Backend 3 - Queries` is gone from the gradebook

#### Scenario: The forecast was rewritten

- **WHEN** the forecast's second semester was replaced, the plan holds taken-over entries from Monday 2027-03-08 on, and a teacher chooses "Back to the forecast from here" on the first lesson of that Monday and confirms
- **THEN** the lessons from that Monday on hold no entry and show the new forecast, and the lessons before it are unchanged

#### Scenario: Held entries stay

- **WHEN** today's first lesson holds A, held, and B, not held, the lessons after it hold planned entries, and a teacher chooses "Back to the forecast from here" on it and confirms
- **THEN** the confirmation does not count A, the lesson still holds A and shows no forecast, and the lessons after it hold no entry and show the forecast

#### Scenario: Back to the forecast keeps the homework

- **WHEN** a lesson holds the hand-out brick of a homework created by taking over, and a teacher chooses "Back to the forecast from here" on an earlier lesson and confirms
- **THEN** the homework and its bricks stay, and no lesson shows its planned homework again

### Requirement: A teacher is warned about an unprepared lesson

A lesson of a teacher SHALL count as unprepared when it starts within the next seven days, takes place, no sitting of a test of the course covers half of it or more, no project runs in it, it shows no forecast entry, and it holds no entry of the plan other than task bricks (`lesson-log-tasks`) or holds an entry whose page no longer exists. A project SHALL count as running in a lesson when the lesson is shown with the project as running (`lesson-log-tasks`) or holds the project's hand-out or due brick; the students work on it there under the teacher's supervision. Forecast entries the lesson shows SHALL make it prepared, as a text entry does; task bricks of a homework SHALL NOT. An entry whose page no longer exists SHALL be warned about also in a lesson in which a project runs.

A lesson that takes place within the next seven days and holds or shows an online test without usable questions (`planned-assessments`) SHALL count as unprepared whatever else it holds, and the warning SHALL say that the questions are missing and name the test.

The course's page SHALL show the warning at the teacher's next lesson (`lesson-plan`) when that lesson is unprepared. Where the next lesson shows forecast entries, the page SHALL show them, marked as forecast, with the action that takes them over, without a warning. The warning SHALL NOT rely on colour alone and SHALL name what is missing: nothing planned, a page that no longer exists, or a test's missing questions. A course without lessons of the teacher SHALL warn about nothing, and nothing SHALL be warned about in a closed school year.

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

#### Scenario: A project runs

- **WHEN** the course chose no forecast, the lesson of Monday 2026-12-21, period 1 holds no entry, and the project `Web Shop` runs in it
- **THEN** the lesson is not warned about, on the course's page nor on the start page, and it is not counted as unprepared

#### Scenario: Only a project's due brick

- **WHEN** that lesson holds only the due brick of `Web Shop`
- **THEN** the lesson is not warned about

#### Scenario: A dead page while a project runs

- **WHEN** `Web Shop` runs in that lesson and the lesson holds an entry whose page was moved
- **THEN** the warning says that a page no longer exists

#### Scenario: An online test without questions

- **WHEN** that lesson holds two pages and the waiting online test `JPA Queries`, whose unit has no questions
- **THEN** the start page and the course's page warn that the questions of `JPA Queries` are missing and lead to the lesson

### Requirement: A lesson plan always has a lesson that takes the keyboard

On a lesson plan's page with at least one lesson, exactly one lesson SHALL be the chosen lesson and the grid's stop of the Tab key at every time. When the page opens, it SHALL be the first lesson without entries; when every lesson holds an entry, it SHALL be the lesson that runs now or comes next by the dates of the bar's course when dates are shown, and the first lesson of the first semester that has lessons otherwise. After a lesson is removed, the choice SHALL go to the lesson that took its place, or to the one before it.

When the page opens, the keyboard focus SHALL be on the chosen lesson when it is in view after the page has scrolled to the current week (`A lesson plan's page shows a course's dates of this year`), and on the first lesson brought into view otherwise, without changing the choice. The tools of the chosen lesson and of its bricks SHALL be the only tools of the grid that are stops of the Tab key (`planning-bricks`).

"Add to the chosen lesson" on an item of the curriculum SHALL always find a chosen lesson to go into.

#### Scenario: A lesson plan filled to the end

- **WHEN** a teacher opens a lesson plan whose 36 lessons all hold entries, without a course in the bar, and presses Tab from the page's head until the grid is reached
- **THEN** the focus is on lesson 1 of the first semester, which is the chosen lesson, and the arrow keys move from there

#### Scenario: Filled, with dates

- **WHEN** the same lesson plan is opened with `4BHIF WMC` in the bar on Saturday 2026-12-19
- **THEN** the chosen lesson is the one dated Monday 2026-12-21, period 1, which says "Next lesson"

#### Scenario: The chosen lesson is removed

- **WHEN** lesson 12, the last of the first semester and without entries, is chosen and a teacher removes it
- **THEN** lesson 11 is the chosen lesson and holds the focus
