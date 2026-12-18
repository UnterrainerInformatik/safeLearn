# lesson-forecast Specification

## Purpose

Lets a curriculum carry the expected course of a year as a row of lessons, and lets every course that teaches it show that forecast behind its own lesson plan — where nothing is planned yet, moving along with the class's pace — so that parallel classes are not planned three times, students can read ahead, and a teacher is told when a coming lesson is not prepared.

## Requirements

### Requirement: A curriculum carries a forecast as a row of lessons per semester

A curriculum (`curriculum`) SHALL be able to hold a forecast: for the first and for the second semester an ordered row of forecast lessons. A forecast lesson SHALL hold entries in an order, each a page of the corpus, stored by its path, with an optional note of up to 200 characters, or a text of 1 to 200 characters, as a lesson of a plan does (`lesson-plan`); a forecast lesson without entries SHALL be allowed and SHALL stand for a lesson kept free. A forecast SHALL hold no dates, no weekdays, no periods and no teachers. An entry whose path names no page of the corpus SHALL be kept and SHALL count as dead; the references page SHALL list its path with the curriculum's, counting the forecast's entries with the curriculum's items, and a correction there SHALL repair both (`corpus-references`).

A curriculum SHALL carry the number of lessons a teaching week of its forecast has, from 1 to 10 and 3 unless set; it SHALL change how the forecast is laid out for reading and nothing else.

Every teacher SHALL be able to read and to change the forecast of every curriculum; a student SHALL be refused. Deleting a curriculum SHALL remove its forecast. A curriculum without forecast lessons SHALL count as having no forecast.

#### Scenario: A forecast of three lessons a week

- **WHEN** a teacher gives the curriculum `WMC 4` a forecast whose first semester holds 54 lessons, with 3 lessons a week
- **THEN** the forecast is shown as 18 teaching weeks of three lessons each, and it holds no date

#### Scenario: A buffer

- **WHEN** the lesson before the one that holds the text `Test 1` is left without entries
- **THEN** the forecast keeps it as a lesson of its own

#### Scenario: A moved page

- **WHEN** `(04) Queries (PRES).md` is moved, and `WMC 4` holds it in one item and in two forecast entries
- **THEN** the references page lists the stored path once for `WMC 4` with three places, and applying the proposed path repairs the item and both forecast entries

#### Scenario: A student asks

- **WHEN** a student asks for the forecast of a curriculum
- **THEN** the request is refused

### Requirement: The forecast is edited on a page like a plan

A curriculum's page SHALL link to the page of its forecast. That page SHALL show each semester's lessons numbered and in rows of the curriculum's lessons a week, each lesson with its entries as a plan shows them — kind, name as a link, note, a dead page marked — and SHALL show the curriculum beside it, each item ticked when the forecast holds an entry made from it or of the same page.

A teacher SHALL be able to:

- fill a lesson by choosing it and clicking an item of the curriculum, after which the choice moves to the next lesson of the semester without entries, and to a new lesson at the semester's end when there is none; with Shift held the choice stays;
- add a page from the corpus picker or a text to a lesson, change an entry's note or text in a field that saves as it changes, reorder a lesson's entries, and remove an entry;
- drag an entry to another lesson, and drag a lesson onto another, the lessons between each taking their neighbour's entries as in a plan;
- push from a lesson on, which SHALL move every lesson's entries from that lesson to the semester's end one lesson on and add a lesson at the end, and pull back from a lesson without entries, which SHALL move them one lesson back and remove the last lesson;
- add a lesson at a semester's end and remove a lesson without entries;
- set the lessons a week.

Every change SHALL be saved as it is made, without a separate save button, with the page's save status telling the outcome; removing, dragging, pushing and pulling SHALL offer Undo (`exam-ui-conventions`). Everything SHALL be possible by keyboard as on the plan's page. A curriculum without a forecast SHALL lead to adding the first lesson and SHALL say that a forecast can be derived with an LLM over MCP.

#### Scenario: Filling by clicks

- **WHEN** a teacher chooses lesson 1 of the first semester of an empty forecast and clicks three items of the curriculum
- **THEN** lessons 1, 2 and 3 hold one entry each, the three items are ticked, and the chosen lesson is a new lesson 4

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
- **THEN** the first semester is shown as 27 teaching weeks, and no lesson changed

#### Scenario: An empty forecast

- **WHEN** a teacher opens the forecast page of a curriculum without forecast lessons
- **THEN** the page offers adding the first lesson and names the derivation over MCP

### Requirement: A course switches the forecast on

A course SHALL carry whether it uses the forecast, off for a new course. Every teacher who may see the course's class SHALL be able to switch it on the course's page and on the plan's page, saved as it is made; the switch SHALL be offered only while the course uses a curriculum that has a forecast, and SHALL say otherwise what is missing. In a closed school year it SHALL NOT be changeable. Copying a course into the class of the next school year SHALL NOT copy it. Switching SHALL change no entry of the course's plan and nothing in the forecast: the course SHALL hold only its real entries.

#### Scenario: Switching on

- **WHEN** a teacher of `4BHIF` switches the forecast on for the course `WMC`, which uses `WMC 4`
- **THEN** the plan shows forecast entries in its empty coming lessons, and the course's stored entries are what they were

#### Scenario: A curriculum without a forecast

- **WHEN** the course uses a curriculum that has no forecast lessons
- **THEN** the switch is not offered, and the page says that the curriculum has no forecast

#### Scenario: Switching off

- **WHEN** the teacher switches it off again
- **THEN** the plan shows the real entries only

### Requirement: The forecast shows through where nothing is planned

For a course that uses the forecast, an entry of the forecast SHALL count as covered: a text when the course's plan holds an entry taken over from it; a page when it is among the first *n* entries of that page in the forecast's order, *n* being the number of entries of that page the course's plan holds. For each semester the forecast lesson the course has reached SHALL be the last one that holds a covered entry, and none while no entry is covered.

The plan SHALL show, in each open lesson of a semester in order of date and period, the entries of the next forecast lesson of that semester after the one reached — the first open lesson the first after it, the second the next, and so on. A lesson SHALL be open when its date is today or later, it takes place, it was not held, it holds no entry of the plan, and no sitting of a test of the course overlaps it. A forecast lesson without entries SHALL take an open lesson and show nothing in it. Forecast lessons for which no open lesson of their semester is left SHALL NOT be shown.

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

### Requirement: The forecast is taken over, and a plan goes back to it

A lesson that shows forecast entries SHALL offer, to a user who may change the plan, to take them over: the lesson SHALL then hold them as entries of the plan, in their order and with their notes, each remembered as taken over from its forecast entry. A second action SHALL take over every lesson that shows forecast entries up to and including that lesson. Changing the note of a forecast entry in the cell SHALL take over its lesson first. Filling such a lesson from the curriculum or the picker SHALL add the new entry only; the forecast entries are no longer shown there, because the lesson now holds an entry.

Each lesson that takes place and was not held SHALL offer "Back to the forecast from here": it SHALL remove the plan's entries from that lesson to the end of the school year in every lesson that was not held, after a confirmation that names the number of entries, so that the forecast shows there again. Held lessons and the weeks' notes SHALL stay.

Each of these SHALL be saved as one change and SHALL offer Undo as a move of the plan does.

#### Scenario: Taking over one lesson

- **WHEN** the first lesson of Monday 2027-01-11 shows D as forecast and a teacher takes it over
- **THEN** the lesson holds D as an entry of the plan, shown as any entry, and the lessons after it show the forecast as before

#### Scenario: Taking over three weeks

- **WHEN** a teacher chooses "Take over up to here" on the last lesson of Monday 2027-01-25
- **THEN** every lesson from today to that lesson that showed forecast entries holds them as entries of the plan, and Undo makes them forecast again

#### Scenario: A note on a forecast entry

- **WHEN** a teacher types `up to Step 2` into the note of a forecast entry
- **THEN** its lesson's forecast entries are entries of the plan, and that one carries the note

#### Scenario: The forecast was rewritten

- **WHEN** the forecast's second semester was replaced, the plan holds taken-over entries from Monday 2027-03-08 on, and a teacher chooses "Back to the forecast from here" on the first lesson of that Monday and confirms
- **THEN** the lessons from that Monday on that were not held hold no entry and show the new forecast, and the lessons before it are unchanged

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

The students' page of a plan (`lesson-plan`) SHALL show the forecast entries of a course that uses the forecast as the teacher's page lays them out, pale and marked as forecast, with a line that explains the mark: a page as a link when the student may read it under the page's own permissions and as its name otherwise, a text as its text. It SHALL show no action on them. Students SHALL NOT be able to open the forecast's page.

#### Scenario: Reading ahead

- **WHEN** a student of `4BHIF` opens the plan of `WMC` on 2026-12-18, and the lessons of Monday 2027-01-11 show `(01) Kubernetes (PRES)` as forecast
- **THEN** the student reads `Kubernetes` there, marked as forecast, as a link if the page is open to the class

#### Scenario: The teacher plans the lesson

- **WHEN** the teacher then enters `(02) Docker Compose (TECH)` in that lesson
- **THEN** the student reads `Docker Compose` as an ordinary entry, and the forecast entry is shown in a later lesson

#### Scenario: The forecast's page

- **WHEN** a student asks for the forecast page of a curriculum
- **THEN** the request is refused

### Requirement: A teacher is warned about an unprepared lesson

A lesson of a teacher SHALL count as unprepared when it starts within the next seven days, takes place, was not held, no sitting of a test of the course overlaps it, and it holds no entry of the plan or holds an entry whose page no longer exists. Forecast entries SHALL NOT make a lesson prepared; a text entry SHALL.

The course's page SHALL show the warning at the teacher's next lesson (`lesson-plan`) when that lesson is unprepared, and SHALL show the forecast entries the lesson shows with the action that takes them over. The warning SHALL NOT rely on colour alone and SHALL name what is missing: nothing planned, only the forecast, or a page that no longer exists. A course without lessons of the teacher SHALL warn about nothing, and nothing SHALL be warned about in a closed school year.

#### Scenario: Only the forecast

- **WHEN** `amaier`'s lesson of Monday 2026-12-21, period 1 holds no entry and shows D as forecast, and `amaier` opens the course's page on Friday 2026-12-18
- **THEN** the next lesson is shown with D as forecast, a warning that only the forecast stands there, and "Take over", after which the warning is gone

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
