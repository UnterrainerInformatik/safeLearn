# coverage-forecast Specification

## Purpose
Tells, during the school year and while something can still be done, which legal competences a class will not be taught any more or has not been assessed in yet: per class and subject, from its line, its lesson log and its lesson plan, for the teachers of the class and for whoever answers for the regulation in the school.

## Requirements

### Requirement: Each legal competence of the year has a state for the class

For a class of the current school year and a curriculum that at least one of its courses uses, the forecast SHALL tell the legal competences (`competences`) **of this year**: those under which the class's courses owe a competence (`curriculum-grades`, "A course works on the grade of its class") and of which a block the class is taught this year covers one in the line the class follows (`curriculum-lines`). A legal competence below the floor (`legal-competence-floor`) SHALL NOT be told here. Each legal competence of this year SHALL be in exactly one state, the first that holds:

- **covered**: one of its competences is assessed for the class, by a gradebook column that is no exam, dated today or earlier, with a result of anybody, in this or an earlier school year, each column read by the line that held for the class on its day (`line-takeover`); or one of them counts as covered earlier in one of the courses (`competences`, "A competence can be covered earlier in a course");
- **still to assess**: something of it is taught, or planned in a coming lesson ("What counts as taught and as planned");
- **open without a forecast**: one of the class's courses that use the curriculum chose no lesson plan (`lesson-forecast`), or the instance has no configured periods;
- **not taught any more**: none of these holds.

Of every legal competence of this year the forecast SHALL also name the competences the courses owe that are not assessed, apart from the state and never as a warning. One assessed competence SHALL be enough for covered, whatever the others are.

The class's courses that use the same curriculum SHALL be told as one: what one of them teaches, plans or assesses SHALL count for the class.

The forecast SHALL reach to the end of the current school year. Where a block of a later grade of the class also covers one of the competences of a legal competence not taught any more, the forecast SHALL say so and SHALL still tell the state. For a class of another school year, for a closed school year, for a class that follows no line in the curriculum and for a curriculum without legal competences, nothing SHALL be forecast.

The forecast SHALL be derived when it is shown, by today, SHALL be stored nowhere, and reading it SHALL change nothing. It SHALL refuse nothing, and nobody SHALL be sent a message.

#### Scenario: One competence is enough

- **WHEN** `4.1` has the competences `4.1.1` to `4.1.4` in the line of `4BHIF`, and a homework column with results assesses `4.1.1` alone
- **THEN** `4.1` is covered, and `4.1.2`, `4.1.3` and `4.1.4` are named as not assessed

#### Scenario: Planned for the summer

- **WHEN** nothing under `4.3` is assessed or held in `4BHIF`, and the lesson plan its course chose shows a page of `Android & Kotlin`, which covers `4.3.1`, in a lesson of March
- **THEN** `4.3` is still to assess

#### Scenario: Not taught any more

- **WHEN** nothing under `4.3` is assessed or held, and every lesson of the lesson plan that holds a page of a block covering one of its competences finds no open lesson
- **THEN** `4.3` is not taught any more

#### Scenario: No lesson plan

- **WHEN** the only course of `WMC` of `4AHIF` chose no lesson plan, nothing under `4.3` is assessed or held, and no coming lesson of its lesson log holds anything of it
- **THEN** `4.3` is open without a forecast, and is not told as not taught any more

#### Scenario: Planned by hand without a lesson plan

- **WHEN** the teacher of that course enters a page of `Android & Kotlin` in a lesson of next week
- **THEN** `4.3` is still to assess

#### Scenario: Assessed last year

- **WHEN** the line of `5CHIF` teaches `Kubernetes` in grade 5, which covers `4.1.4`, and `4.1.1` was assessed in `4CHIF` last year, a school year the instance holds
- **THEN** `4.1` is covered

#### Scenario: A later grade teaches it too

- **WHEN** `4.1` is not taught any more in `4BHIF`, and its line teaches `Kubernetes`, which covers `4.1.4`, in `5 WS`
- **THEN** `4.1` is told as not taught any more this year, and the forecast says that `Kubernetes` in `5 WS` covers it too

#### Scenario: Below the floor

- **WHEN** the line of `4BHIF` holds no competence under `4.5`
- **THEN** the forecast does not name `4.5`

#### Scenario: Two courses of one curriculum

- **WHEN** two courses of `3BHIF` use `POSE`, one of them chose no lesson plan, and the other holds a page of a block that covers `3.2.1` as held
- **THEN** `3.2` is still to assess, and a legal competence neither of them teaches or plans is open without a forecast

### Requirement: What counts as taught and as planned

A legal competence SHALL be taught or planned through the blocks the class is taught this year that cover one of its competences in its line, and through their pages and online tests the line uses (`block-page-offers`). One page or online test SHALL be enough.

**Taught** SHALL mean held as the board of the class reads it today (`class-curriculum`, "A key date tells what a class has held and assessed"), an item done earlier included.

**Planned** SHALL mean one of:

- a lesson of today or later that takes place holds it as an entry of the lesson log, with or without a lesson plan;
- an open lesson shows it from the lesson plan the course chose (`lesson-forecast`, "The forecast shows through where nothing is planned");
- a sitting of a test created from it is still to come, or a homework or project handed out from it stands on such a lesson;
- a gradebook column of a course, no exam, assesses one of the legal competence's competences and holds no result yet.

A lesson plan's lesson that finds no open lesson in its semester SHALL plan nothing, also when the other semester has room, until somebody enters it there. A page not done on purpose (`course-not-done`) SHALL count neither as taught nor as planned through its mark; a lesson that holds it all the same SHALL count as for any page.

#### Scenario: The winter's rest

- **WHEN** the lesson plan's last two lessons of the first semester hold the only pages of `Docker`, no open lesson of the first semester is left for them, and the second semester has ten open lessons
- **THEN** `Docker` is not planned, and it is once the teacher enters one of its pages in a lesson of March

#### Scenario: Cancelled

- **WHEN** the only coming lesson that holds a page of `Docker` is cancelled
- **THEN** `Docker` is not planned through that lesson

#### Scenario: Left out on purpose

- **WHEN** the course marks every page of `Parallel Algorithms` as not done, on purpose, and no lesson holds one
- **THEN** `Parallel Algorithms` is neither taught nor planned

#### Scenario: A homework without results

- **WHEN** nothing of a block covering `5.3.3` is held or planned, and a homework handed out last week assesses `5.3.3` and holds no result yet
- **THEN** `5.3` is still to assess

### Requirement: A warning says why the matter falls out

For a legal competence not taught any more the forecast SHALL name each block the class is taught this year that covers one of its competences, with the first reason that holds:

- **no room**: lessons of the lesson plan that hold something of it find no open lesson in their semester, or entries of it stand on a coming lesson that does not take place, with the semester;
- **over, not marked as held**: a past lesson holds something of it that is not marked as held, or the class is past the lessons of the lesson plan that hold it;
- **not done on purpose**: every page and online test of it the line uses is marked as not done;
- **planned nowhere**: none of these.

The forecast SHALL tell, per course, whether it chose a lesson plan and how many lessons still take place until the end of the school year, today's included.

#### Scenario: No room

- **WHEN** `4.3` is not taught any more in `4BHIF` and the lessons of `Android & Kotlin` find no open lesson in the second semester
- **THEN** the warning names `Android & Kotlin` with "no room" and the second semester

#### Scenario: Forgotten to mark

- **WHEN** a lesson of last week holds the only page of `IoT`, nobody marked it as held, nothing of `IoT` is still to come, and nothing else covers a competence of `5.4`
- **THEN** `5.4` is not taught any more, and the warning says that `IoT` stood in a lesson that is over and is not marked as held

#### Scenario: Missing in the lesson plan

- **WHEN** the lesson plan of `5CHIF` holds no page of `Parallel Algorithms`, and its lesson log holds none either
- **THEN** the warning names `Parallel Algorithms` as planned nowhere

#### Scenario: Lessons left

- **WHEN** 41 lessons of `WMC` of `4AHIF` still take place until the end of the school year and the course chose no lesson plan
- **THEN** the forecast says that there is no forecast because no lesson plan is chosen, names the legal competences still open, and says 41 lessons

### Requirement: What is open from earlier years stands apart

The forecast SHALL list apart the legal competences that are not of this year, that were of the year of a course of the same class in an earlier school year the instance holds (`study-programmes`), each read by the line that held for that course, and that are not covered for the class. Each SHALL say the school year and whether something of it was taught then. They SHALL be told as open from that year, not as a warning of this year, and SHALL be counted apart. Of an earlier grade for which the instance holds no course of the class in that curriculum the forecast SHALL tell nothing as open and SHALL say once which of them it knows nothing of, as far as the class's line teaches something there that covers a competence.

#### Scenario: Open from grade 4

- **WHEN** `4CHIF` of `2026/27` held pages of `Jetpack Compose`, which covers `4.3.1`, nothing under `4.3` was ever assessed, and a teacher reads the forecast of `5CHIF` in `2027/28`
- **THEN** `4.3` is listed as open from `2026/27`, taught and not assessed, apart from this year's

#### Scenario: A year the instance does not hold

- **WHEN** the instance holds no school year before `2026/27` and a teacher reads the forecast of `5CHIF` in `2026/27`
- **THEN** no legal competence is listed as open from grade 4, and the forecast says that it knows nothing of the grades before 5

### Requirement: Coverage tells the classes of this school year

The page Coverage of a programme (`legal-competence-floor`) SHALL hold a section **Classes this school year** (German *Klassen in diesem Schuljahr*), after the page's summary and before the subjects. It SHALL list the classes of the programme in the current school year that the session sees, by name, and in each the subjects that have a forecast, in the programme's order. The section SHALL begin with how many classes have a legal competence that is not taught any more and how many courses have no forecast, or that no legal competence falls out.

Each subject of a class SHALL list the legal competences not taught any more, with number, name and the reasons. It SHALL say in words how many are covered and how many are still to assess, and SHALL name the latter, those open without a forecast and those open from earlier years on demand. A subject whose course chose no lesson plan SHALL say so, with the lessons left. A class without a subject that has a forecast SHALL say so in one line. Each subject SHALL lead to the class's board with the subject chosen (`class-curriculum`), and each of its courses to its lesson log.

A class the session does not see SHALL be told in no way, not in a count either. The section SHALL change nothing, SHALL tell nothing by colour alone, and SHALL read in the light and the dark scheme and at 390 pixels without scrolling sideways, in the session's language (`ui-language`).

#### Scenario: The AV in January

- **WHEN** an admin opens Coverage of `Informatik`, `4.3` is not taught any more in `WMC` of `4BHIF`, and no other class has such a legal competence
- **THEN** the section says that one class has a legal competence that is not taught any more, and lists `4BHIF` with `WMC`, `4.3` and its reasons

#### Scenario: Nothing falls out

- **WHEN** every legal competence of this year of `WMC` of `5CHIF` is covered or still to assess
- **THEN** `WMC` of `5CHIF` is one line with the two numbers, and the ones still to assess are named on demand

#### Scenario: A class the teacher does not see

- **WHEN** a teacher who does not see `4BHIF` opens the page
- **THEN** neither the list nor a count tells anything of `4BHIF`

#### Scenario: No subject with a forecast

- **WHEN** no course of `1AHIF` uses a curriculum whose line it follows
- **THEN** `1AHIF` is one line that says that there is nothing to forecast

### Requirement: The board and the lesson log tell the teacher

On the board of a class of the current school year (`class-curriculum`), the sheet of a subject that has a forecast SHALL tell it above the subject's legal competences: those not taught any more with their reasons, the numbers covered and still to assess, those open without a forecast with the lessons left, and apart those open from earlier years. It SHALL say that it is told by today, whatever the key date of the board is. Each legal competence named SHALL open in the sheet. On the board of the school's standard, of a line and of a class of another school year no forecast SHALL be shown.

The teacher's lesson log of a course SHALL carry a notice in its row of head (`lesson-plan`, "The lesson log puts one row of head before its grid") when a legal competence is not taught any more: how many there are, in words, naming them with their reasons on demand without moving the grid, by pointer, touch and keyboard, with the way to the class's board where the class has one. Without one the notice SHALL NOT be shown. It SHALL follow every change of the lesson log without a reload. A course without a lesson plan SHALL show no such notice.

The page, the sheet, the notice and the tool SHALL tell the same. The forecast SHALL be told to teachers who see the class and to nobody else, and the preview as a student SHALL NOT show it.

#### Scenario: The sheet

- **WHEN** a teacher of `4BHIF` chooses `WMC` on its board and `4.3` is not taught any more
- **THEN** the sheet says so with the reasons, above the list of legal competences

#### Scenario: Another key date

- **WHEN** the teacher sets the key date to a day in November
- **THEN** the fillings follow the key date and the forecast still tells today

#### Scenario: Pushed out

- **WHEN** the teacher shifts the lesson log of `4BHIF` by a lesson, and the only lesson of the lesson plan with matter for `4.3` finds no room any more
- **THEN** the row of head says that one legal competence is not taught any more, and names `4.3` on demand

#### Scenario: Undone

- **WHEN** the teacher presses Undo
- **THEN** the notice is gone

#### Scenario: A quiet lesson log

- **WHEN** every legal competence of this year is covered or still to assess
- **THEN** the lesson log shows no notice of the forecast

#### Scenario: A student

- **WHEN** a student opens the course's plan or asks for the forecast's data
- **THEN** the plan says nothing of it, and the request is refused
