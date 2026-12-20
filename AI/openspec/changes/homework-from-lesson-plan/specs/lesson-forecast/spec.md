## MODIFIED Requirements

### Requirement: The forecast shows through where nothing is planned

For a course that uses the forecast, an entry of the forecast SHALL count as covered:

- any entry, when the course's plan holds an entry taken over from it, on the page or over MCP (`mcp-planning-tools`). Such a plan entry SHALL cover that forecast entry only;
- a page, otherwise, when it is among the first *n* entries of that page in the forecast's order that are not covered by a take-over, *n* being the number of entries of that page the course's plan holds that were not taken over from the forecast;
- a planned homework (below) only when it was taken over.

For each semester the forecast lesson the course has reached SHALL be the last one that holds a covered entry, and none while no entry is covered.

The first entry of a page of the kind HW (`material-names`) in the forecast's order SHALL be a planned homework; every later entry of the same page SHALL be a page as any other. A planned homework whose page is the handout of a homework of the course (`homework-handout`) SHALL be handed out already: it SHALL NOT be shown, SHALL NOT be taken over and SHALL NOT count for the reached lesson.

The plan SHALL show, in each open lesson of a semester in order of date and period, the entries of the next forecast lesson of that semester after the one reached — the first open lesson the first after it, the second the next, and so on. A lesson SHALL be open when its date is today or later, it takes place, it holds no entry of the plan other than task bricks (`lesson-log-tasks`), held or not, and no sitting of a test of the course overlaps it. A forecast lesson without entries, or with only entries handed out already, SHALL take an open lesson and show nothing in it. Forecast lessons for which no open lesson of their semester is left SHALL NOT be shown.

A forecast entry SHALL be shown as the plan shows an entry — kind, name as a link, note — pale and marked as forecast, not by paleness alone, and SHALL say so in its accessible name. A planned homework SHALL be shown instead as a planned hand-out brick: in the look of a task brick (`planning-bricks`), pale and marked as planned in words, naming the homework by its handout's title and its due date, the lesson's date + 7 days. The last lesson of the course that takes place on or before that due date SHALL show a planned due brick after its entries, alike in look, or the Info of the week of the due date when there is no such lesson. A forecast entry and a planned brick SHALL NOT be stored in the course's plan, SHALL NOT be dragged, pushed or pulled, SHALL NOT be marked as held, and SHALL NOT count as an entry anywhere else: a lesson that shows forecast entries or a planned due brick SHALL still count as holding no entry.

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

### Requirement: The forecast is taken over, and a plan goes back to it

A lesson that shows forecast entries SHALL offer, to a user who may change the plan, to take them over: the lesson SHALL then hold them as entries of the plan, in their order and with their notes, each remembered as taken over from its forecast entry. A second action SHALL take over every lesson that shows forecast entries up to and including that lesson. Changing the note of a forecast entry in the cell SHALL take over its lesson first. Filling such a lesson from the curriculum or the picker SHALL add the new entry only; the forecast entries are no longer shown there, because the lesson now holds an entry.

Taking over a planned homework SHALL create a homework of the course (`gradebook-sheet`, `homework-handout`) instead of a page entry: its handout SHALL be the page, its handout SHALL be visible from the lesson's date, its due date SHALL be that date + 7 days and follow its hand-out day (`homework-handout`), its name SHALL follow its handout, and it SHALL have no maximum in points. Its hand-out brick (`lesson-log-tasks`) SHALL stand in that lesson in the planned homework's place, remembered as taken over from it, and its due brick where its due date places it. On a course bound to a classroom its assignment SHALL be created as for any new homework (`submission-platform`). The page SHALL say which homework was created, with its due date.

Each lesson that takes place SHALL offer "Back to the forecast from here": it SHALL remove the plan's entries that are not held from that lesson to the end of the school year, after a confirmation that names the number of entries, so that the forecast shows there again where a lesson is left without entries. Held entries, task bricks, the homework created by taking over and the weeks' notes SHALL stay.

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
