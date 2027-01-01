# lesson-forecast Specification

## Purpose

Lets a curriculum carry the expected course of a year as a row of lessons, and lets every course that teaches it show that forecast behind its own lesson plan — where nothing is planned yet, moving along with the class's pace — so that parallel classes are not planned three times, students can read ahead, and a teacher is told when a coming lesson is not prepared.

## Requirements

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

### Requirement: The plan tells how far the class is from the forecast

For a course that uses the forecast, the plan's page SHALL say, for the current semester, how many lessons the class is behind or ahead of the forecast: the number of the course's lessons of the semester before today that took place, against the number of the forecast lesson reached. It SHALL say that the class is on course when both are equal. It SHALL also say how many forecast lessons with entries are still to come for which no open lesson of the semester is left, when there are any. Both SHALL be told in words, not by colour alone. Students SHALL NOT be shown either.

#### Scenario: Two lessons behind

- **WHEN** 38 lessons of the course took place in the first semester before today and the forecast is reached up to lesson 36
- **THEN** the page says that the class is 2 lessons behind the forecast

#### Scenario: It no longer fits

- **WHEN** 14 forecast lessons with entries are still to come and 11 open lessons are left in the semester
- **THEN** the page says that 3 lessons of the forecast do not fit into the semester

#### Scenario: On course

- **WHEN** as many lessons took place as the forecast is reached
- **THEN** the page says that the class is on course

### Requirement: Students see the forecast in their course's plan
The students' page of a plan (`lesson-plan`) SHALL show the forecast entries of a course that uses the forecast as the teacher's page lays them out, pale and marked as forecast, with a line that explains the mark: a page as a link when the student may read it under the page's own permissions and as its name otherwise, a text as its text. A planned hand-out brick and a planned due brick SHALL be shown alike, marked as planned, without a link. It SHALL show no action on them. Students SHALL NOT be able to open the forecast's page.

#### Scenario: Reading ahead

- **WHEN** a student of `4BHIF` opens the plan of `WMC` on 2026-12-18, and the lessons of Monday 2027-01-11 show `(01) Kubernetes (PRES)` as forecast
- **THEN** the student reads `Kubernetes` there, marked as forecast, as a link if the page is open to the class

#### Scenario: The teacher plans the lesson

- **WHEN** the teacher then enters `(02) Docker Compose (TECH)` in that lesson
- **THEN** the student reads `Docker Compose` as an ordinary entry, and the forecast entry is shown in a later lesson

#### Scenario: A planned homework for the student

- **WHEN** a lesson of Monday 2027-01-11 shows the planned homework `First Backend 3 - Queries`
- **THEN** the student reads a planned homework `First Backend 3 - Queries`, due 18.01.2027, without a link

#### Scenario: The forecast's page

- **WHEN** a student asks for the forecast page of a curriculum
- **THEN** the request is refused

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

### Requirement: A course chooses one forecast of its curriculum

A course SHALL use one forecast of the curriculum it uses, or none, and none for a new course. A course *uses the forecast* in the sense of this capability when it has chosen one, and then the forecast is the one it chose. Every teacher who may see the course's class SHALL be able to choose it on the course's page and on the plan's page, among the forecasts of the course's curriculum for the grade of the course (`curriculum-grades`) and "none", and the choice SHALL be saved as it is made. While the course uses no curriculum, or its curriculum has no forecast for that grade, the choice SHALL NOT be offered and the page SHALL say what is missing, with a link to the curriculum where it has one. Several courses SHALL be able to choose the same forecast. A forecast of another curriculum or of another grade SHALL be refused.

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

#### Scenario: A forecast of another grade

- **WHEN** a request chooses the forecast `WMC 5` of grade 5 for the course `WMC` of `4BHIF`
- **THEN** the request is refused, and the course keeps its choice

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

### Requirement: A lesson plan's row is clearly bounded

On a lesson plan's page, each row SHALL be set apart from the rows above and below it by a line, with none between the lessons within the row, so that a reader looking at one lesson perceives where its row begins and ends, as in the lesson log (`lesson-plan`). It SHALL hold with and without a course's dates, in light and in dark mode against every look of a lesson, in Chromium and in Firefox, and at a phone's width.

#### Scenario: A lesson plan with dates

- **WHEN** a teacher opens the lesson plan `WMC 4` with `4BHIF WMC` in the bar and looks at lesson 4
- **THEN** its row has a line above and below, and none between its lessons

#### Scenario: Without dates

- **WHEN** the teacher opens the lesson plan without a course in the bar
- **THEN** its rows are bounded alike

### Requirement: A planned homework can have a due element in the lesson plan

A lesson plan entry SHALL be able to be the due element of a planned homework. It names the HW page and stands in a later lesson of the same semester than the page's first occurrence. It SHALL read "Due: <title>" on the lesson plan's page, in the colour of a task brick, and never as a page. A planned homework SHALL have at most one due element. A due element SHALL be refused when the lesson plan has no planned homework of that page before it in the same semester, or when the page already has one. Removing the planned homework's page from the lesson plan SHALL remove its due element too.

On the lesson plan's page, a planned homework's page SHALL offer "Set due …", which asks for a later lesson of its semester and places the due element there, or moves the existing one. The due element SHALL be moved and removed like any entry, but never in front of its planned homework.

#### Scenario: Due two weeks later

- **WHEN** `First Backend 3 - Queries (HW)` is first planned in lesson 39 of `WMC 4` and the teacher sets its due element in lesson 45
- **THEN** lesson 45 shows "Due: First Backend 3 - Queries"

#### Scenario: Not before its homework

- **WHEN** a due element of that page is put into lesson 37
- **THEN** it is refused, naming the page, and nothing changes

#### Scenario: The homework page removed

- **WHEN** the teacher removes the page from lesson 39
- **THEN** its due element in lesson 45 goes with it

### Requirement: A due element sets where the planned due brick stands and what the homework follows

When a planned homework has a due element, its planned due brick SHALL stand in the open lesson the due element's lesson plan lesson falls on, with that lesson's date as the due date, instead of hand-out day + 7 days. A due element SHALL take its lesson's place in the lesson plan's count, like a planned homework, and SHALL never be shown as a page. When the due element's lesson plan lesson falls on no dated lesson of the year, the planned due brick SHALL stand on hand-out day + 7 days as without a due element.

A homework created by taking over a planned homework with a due element SHALL be due on the date its due element's lesson falls on, and SHALL follow that lesson (`homework-handout`). Taking over the lesson that holds the due element SHALL fix the homework's due date to that lesson's date, put its due brick there and count the due element as covered. A due element whose homework does not exist yet SHALL stay where it is when its lesson is taken over.

#### Scenario: The planned due brick in the due lesson

- **WHEN** lesson 39 falls on 2027-01-11 and lesson 45 on 2027-01-25
- **THEN** the planned hand-out brick stands on 2027-01-11 with "due 25.01.2027", and the planned due brick on 2027-01-25

#### Scenario: Taken over, then a lesson cancelled

- **WHEN** lesson 39 is taken over on 2027-01-11 and a lesson before 2027-01-25 is then cancelled, so lesson 45 falls on 2027-01-26
- **THEN** the homework is due on 2027-01-26, in the gradebook, on its due brick and on its assignment

#### Scenario: The due lesson taken over

- **WHEN** the teacher takes over the lesson lesson 45 falls on
- **THEN** the homework stays due on that day, and a later shift of the plan no longer moves it

### Requirement: A planned homework is matched to an existing homework column from the lesson log

A teacher SHALL be able to give a homework column of the course without a handout the page of a planned homework, from that planned homework's hand-out brick in the lesson log ("Belongs to an existing homework …"). The dialog SHALL list the course's homework columns of the school year without a handout, with their names and due dates; columns whose name matches the page's title (ignoring case, spaces and punctuation) SHALL stand first and be marked. Choosing one SHALL set that column's handout to the page, keep its name, due date and visible-from day, and offer Undo. The planned homework SHALL then no longer be shown, as for every homework that holds the page. The action SHALL be offered only to a teacher who may change the course, and SHALL be absent when the course has no homework column without a handout.

#### Scenario: CDI 1 gets its handout

- **WHEN** 4BHIF's lesson log shows the planned homework `CDI 1 (HW)` and the course has the homework column `CDI 1` without a handout, and the teacher chooses it
- **THEN** `CDI 1` has the page as its handout, the planned homework is gone, and Undo brings both back

#### Scenario: No column without a handout

- **WHEN** every homework column of the course has a handout
- **THEN** the planned brick offers no such action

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

### Requirement: The lesson plan's page moves and stores as the lesson log does

On a lesson plan's page, while an entry or a lesson is dragged and the pointer nears an edge of what is in view of the grid, the page, or the frame of a grid that scrolls sideways, SHALL scroll in that direction, so that a drop can land on a lesson that was not in view. A move by keyboard SHALL be announced to assistive technology without taking the focus, with what was moved and the semester and number of the lesson it now stands in, and a move that is not possible SHALL be announced as such.

The field for a new text of a lesson SHALL store what was typed on Enter and when the focus leaves the field; text that is only whitespace SHALL store nothing, and Escape SHALL empty the field and store nothing (`lesson-plan`, "A week's note and a lesson's new text are stored on leaving the field").

#### Scenario: A drag to the second semester

- **WHEN** a teacher picks up an entry of lesson 3 of the first semester and holds the pointer at the lower edge of the window
- **THEN** the page scrolls down, and releasing over lesson 2 of the second semester puts the entry there

#### Scenario: A text left by Tab

- **WHEN** a teacher types `Test 1` into the field for a new text of lesson 18 and presses Tab
- **THEN** lesson 18 holds the text entry `Test 1`, and the save status confirms it

#### Scenario: A lesson moved by key

- **WHEN** a teacher focuses the grip of lesson 6 and presses the key for moving with the left arrow
- **THEN** lesson 5 holds what lesson 6 held, and assistive technology is told that the lesson now stands at number 5 of the first semester

### Requirement: A lesson plan's page carries its name as heading and one row of head

The page of a lesson plan SHALL have the lesson plan's name as its heading. Before its grid it SHALL show that heading and one band, joined to the grid's frame as the board's is (`class-curriculum`), that holds the page's tools and notices, among them the subject's name on its colour, its curriculum's name as a link, the lessons a week, Copy and Delete, the course whose dates it shows or the hint that choosing a course shows its dates (`A lesson plan's page shows a course's dates of this year`), and the page's save status. The band SHALL also say which courses use the lesson plan ("A lesson plan says which courses use it"). Everything the page showed before its grid SHALL stay reachable from that band. At a phone's width the band SHALL wrap without the page scrolling sideways.

#### Scenario: The head of WMC 4

- **WHEN** a teacher opens the lesson plan `WMC 4` with `4BHIF WMC` in the bar
- **THEN** the page's heading reads `WMC 4`, and the band between it and the grid names the curriculum, the lessons a week and `4BHIF WMC` as the course of the dates, and offers Copy and Delete

### Requirement: A lesson's tools on a lesson plan stand apart and a menu of one action is a button

On a lesson plan's page a lesson's grip and menu SHALL stand apart from those of its first brick as in the lesson log (`lesson-plan`, "A lesson's tools stand apart from a brick's and its menu is grouped"), and its menu SHALL list push from here and pull back from here once each, without asking for a reach. A menu of a lesson or of a brick that would hold a single action SHALL instead be a button that does that action and names it, reachable by keyboard as the menu was.

#### Scenario: A lesson with one action

- **WHEN** the last lesson of a semester holds no entry and only removing it is offered besides moving it
- **THEN** its head shows a button that removes the lesson, named with the lesson's semester and number, and no menu

#### Scenario: Pushing on a lesson plan

- **WHEN** a teacher opens the menu of lesson 10 and chooses push from here
- **THEN** the push happens at once, without a question about columns

### Requirement: A lesson plan says when a homework is due and which entry hands it out

On the lesson plan's page a planned homework's brick SHALL say when it is due: with a due element the number of the lesson that holds it, without one that it is due 7 days after it is handed out. For a user who may change the lesson plan these words SHALL open "Set due …".

Every later entry of the same homework page SHALL say that the homework is handed out in another lesson, with that lesson's number and, when it lies in the other semester, its semester. Its menu SHALL show "Set due …" disabled, with the reason in words that assistive technology reads too. An entry of any other page SHALL show neither the words nor the disabled action.

The words SHALL follow at once when an entry, a due element or a lesson is added, moved or removed: when the first entry of the page goes, the next one becomes the planned homework.

#### Scenario: A due lesson is set

- **WHEN** `CDI 1 (HW)` is first planned in lesson 9 of the first semester and its due element stands in lesson 12
- **THEN** its brick in lesson 9 says that it is due in lesson 12, and a click on these words opens "Set due …" with lesson 12 chosen

#### Scenario: No due lesson

- **WHEN** a teacher drags `REST with DB (HW)`, which the lesson plan does not hold yet, into lesson 36
- **THEN** its brick says that it is due 7 days later, and its menu offers "Set due …"

#### Scenario: The same homework again

- **WHEN** the teacher drags `CDI 1 (HW)` from the panel into lesson 1 of the second semester as well
- **THEN** that brick says that the homework is handed out in lesson 9 of the first semester, and "Set due …" stands in its menu disabled with that reason

#### Scenario: The first entry is removed

- **WHEN** the teacher then removes `CDI 1 (HW)` from lesson 9
- **THEN** the entry in the second semester is the planned homework, says that it is due 7 days later, and offers "Set due …"

#### Scenario: A reader

- **WHEN** a user who may not change the lesson plan opens it
- **THEN** the words are shown as plain text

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

### Requirement: A copied lesson plan says that it is the copy

When the page opens on a lesson plan just copied, it SHALL say once that this is the copy, of which lesson plan, with a link to it, and which course uses the copy now, or that no course does. The notice SHALL be told to assistive technology, SHALL NOT take the focus, SHALL stay until it is closed or the page is left, and SHALL NOT come back on a reload.

#### Scenario: Copied for 4BHIF

- **WHEN** a teacher copies `WMC 4` as `WMC 4 – Maier` with `4BHIF WMC` in the bar and leaves the offer to choose the copy ticked
- **THEN** the page of `WMC 4 – Maier` says that it is the copy of `WMC 4` and that `4BHIF WMC` now uses it

#### Scenario: Copied without a course

- **WHEN** the offer was unticked
- **THEN** the page says that it is the copy of `WMC 4` and that no course uses it yet

### Requirement: A lesson plan belongs to a grade

A forecast SHALL belong to one grade of its curriculum (`curriculum-grades`), given when it is created and shown with its name wherever forecasts are listed. A copy SHALL belong to the grade of its original, and the grade SHALL be changeable only while no course uses the forecast. The panel beside a forecast's grid SHALL show the blocks of the forecast's grade and SHALL reach the blocks of the other grades from there; an entry SHALL be allowed to name an item of any grade of the curriculum.

#### Scenario: A new lesson plan

- **WHEN** a teacher creates a lesson plan on the grade 4 page of `WMC`
- **THEN** it belongs to grade 4, and its panel shows the blocks of grade 4

#### Scenario: A block of another grade

- **WHEN** a teacher opens the other grades in the panel of the lesson plan `WMC 5 – 2026/27` and drags `(01) Pods (PRES)` of the grade 4 block `Kubernetes` into lesson 12
- **THEN** the lesson holds that page, and the lesson plan still belongs to grade 5

#### Scenario: Another grade while in use

- **WHEN** a request moves a lesson plan that two courses use to another grade
- **THEN** it is refused
