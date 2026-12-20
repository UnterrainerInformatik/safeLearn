# mcp-planning-tools Specification

## Purpose

Lets a teacher's LLM read and write curricula and the lesson plans of courses over MCP with exactly the rights the browser pages give, so that an existing plan can be transferred into the instance and a semester can be planned or moved in a conversation.

## Requirements

### Requirement: Curricula over MCP

A read-only tool SHALL list the curricula with their names, the number of their items and the courses of the current school year that use each, as far as the calling teacher sees those courses' classes. A read-only tool SHALL return one curriculum: its name and its blocks in order, each with its semester, its title and its items in order — a page with its path, its kind, its note and whether it is dead, a text, or a divider.

A tool that changes data SHALL write a curriculum as a whole: without an id it SHALL create one, with an id it SHALL replace that curriculum's name, blocks and items by what is sent. It SHALL be all or nothing: with a name that is refused (`curriculum`), a block without a title or a semester, a text or note that is too long, or a page path that names no page of the corpus, nothing SHALL be stored and the answer SHALL name every refused part. A plan entry made from an item that the new content no longer holds SHALL stay as it is.

A tool that changes data SHALL delete a curriculum; its description and the server's instructions SHALL say that this cannot be undone, and its answer SHALL name the courses that used the curriculum.

Each of these SHALL be open to every teacher and refused to anybody else, as the curricula's pages are.

#### Scenario: Transferring a curriculum

- **WHEN** an LLM has read a Markdown curriculum from the corpus and calls the writing tool without an id, with the name `WMC 4`, two semesters of blocks and the paths of the linked pages
- **THEN** the curriculum exists with those blocks and items in that order, and the answer carries its id

#### Scenario: A path that names no page

- **WHEN** one of forty items carries a path the corpus does not hold
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing keeps the plans

- **WHEN** the writing tool replaces `WMC 4` with a content that no longer holds the page `(06) GraphQL (PRES)`, which the plan of `4BHIF` has in one lesson
- **THEN** the curriculum no longer holds the item, and the lesson still holds its entry

#### Scenario: Deleting

- **WHEN** a teacher has agreed and the LLM deletes a curriculum that two courses use
- **THEN** the curriculum is gone, and the answer names the two courses

### Requirement: A course's plan can be read over MCP

A read-only tool SHALL return the lesson plan of a course (`lesson-plan`), for the whole school year or for a range of dates: the course's weekly lessons with weekday, period, name and teachers; per week its Monday, its notes, the tasks without a lesson in it and the sittings of the course's tests in it; per dated lesson its date, period and name, whether it takes place and otherwise the name of the time off, and its entries in order — a page with its path, its kind, its note and whether it is dead, a text, or a task brick (`lesson-log-tasks`) with whether it is the hand-out or the due brick, whether it belongs to a homework or a project, the task's name and its due date; for a page or a text also whether it is held, whether it is a continuation, and its "up to" and "from" when it has them. Per dated lesson it SHALL also name the projects running in it (`lesson-log-tasks`), each with its name and due date, apart from the entries; the tool that writes the plan SHALL neither expect nor accept them as entries. A lesson SHALL NOT be answered as held. It SHALL also return the entries without a lesson and the course's curriculum and info page. The tool that returns a course SHALL carry the course's curriculum, its info page and the calling teacher's next lesson with its entries.

It SHALL be answered for the courses of the classes the calling teacher sees, and as not found otherwise. Without periods configured it SHALL say that the instance has no lesson plans.

#### Scenario: What is planned next week

- **WHEN** an LLM asks for the plan of `WMC` of `4BHIF` from 2026-12-21 to 2026-12-27
- **THEN** the answer holds the three lessons of Monday 2026-12-21 with their entries, and nothing of other weeks

#### Scenario: The holidays in the answer

- **WHEN** the range covers 2026-12-28
- **THEN** the lessons of that Monday are answered as not taking place, with `Christmas break`

#### Scenario: A course the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin asks for that plan
- **THEN** the call is answered as for a course that does not exist

#### Scenario: A homework in the answer

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds the hand-out brick of `CDI 1`, due 2026-11-09
- **THEN** that lesson's entries name a hand-out brick of the homework `CDI 1` with the due date 2026-11-09

#### Scenario: How far the class got, in the answer

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-11-30, period 1 is held and reads `up to: Chapter 4`, and its continuation in period 5 reads `from: Chapter 4`
- **THEN** the answer names the first as held with "up to" `Chapter 4`, and the second as a continuation, not held, with "from" `Chapter 4`

#### Scenario: A running project in the answer

- **WHEN** the project `Web Shop`, due 2027-01-18, runs in the lesson of Monday 2026-12-21, period 1, which holds no entry
- **THEN** that lesson is answered with no entries and with `Web Shop` as running, due 2027-01-18

### Requirement: A course's plan can be written and shifted over MCP

A tool that changes data SHALL write the entries of dated lessons of a course: for each lesson it names by date and period, the lesson's entries SHALL be replaced by the list sent, in its order, and a lesson it does not name SHALL be left as it is. A task brick (`lesson-log-tasks`) SHALL be sent by naming it as read; the list of a lesson MAY name a task brick that stood in another lesson, which SHALL move it there. A call that would leave a task brick in no lesson, or that names a task brick that does not exist, SHALL be refused. Each page or text entry sent SHALL say whether it is held, whether it is a continuation, and its "up to" and "from", each optional; an entry sent without them SHALL be neither held, nor a continuation, nor carry either text. It SHALL also be able to replace the notes of the weeks it names. It SHALL be all or nothing: with a date and period that is no lesson of the course, a page path that names no page of the corpus, a text, note, "up to" or "from" that is too long, an entry marked as held in a lesson in the future or in a cancelled lesson, a task brick marked as held or sent with either text, a task brick refused as above, or a closed school year, nothing SHALL be stored and the answer SHALL name every refused part. A lesson that is cancelled SHALL be accepted, and the answer SHALL name it.

A tool that changes data SHALL shift a plan from a lesson on, pushing or pulling back, in that lesson's column or across all columns, with the rules and the refusals of the plan's page, and SHALL answer the lessons whose content changed.

The tool that changes a course SHALL accept the course's curriculum and its info page, each removable.

Each of these SHALL have the rights of the plan's page: a teacher within the classes they see, and an admin.

#### Scenario: Transferring a class's table

- **WHEN** an LLM has read a class's Markdown table and writes thirty-six lessons of `WMC` of `4BHIF` in one call, with their entries, notes and the entries of the lessons before today marked as held
- **THEN** the plan holds those entries, those before today held, and the lessons the call did not name are unchanged

#### Scenario: One wrong date

- **WHEN** one of the thirty-six lessons is dated on a Tuesday, on which the course has no lesson
- **THEN** nothing is stored, and the answer names that date and period

#### Scenario: Pushing over MCP

- **WHEN** a teacher says that Monday's first lesson fell out, and the LLM pushes from Monday 2026-12-14, period 1 in its column
- **THEN** the plan is as after the same push on the page, and the answer lists the lessons whose content changed

#### Scenario: Choosing the curriculum

- **WHEN** the LLM changes the course `WMC` of `4BHIF` to use the curriculum `WMC 4`
- **THEN** the course uses it, and its plan is unchanged

#### Scenario: A task brick left out

- **WHEN** the LLM writes the lesson of Monday 2026-11-09, period 5 without the due brick of `CDI 1` that stands there, and names it in no other lesson
- **THEN** nothing is stored, and the answer names the due brick of `CDI 1`

#### Scenario: Moving the due brick over MCP

- **WHEN** the LLM writes that lesson without the due brick and the lesson of Monday 2026-11-16, period 4 with it
- **THEN** the due brick stands in the lesson of 2026-11-16, and `CDI 1` is still due on 2026-11-09

#### Scenario: A held entry in the future

- **WHEN** the LLM sends an entry marked as held in a lesson of next week
- **THEN** nothing is stored, and the answer names that entry

### Requirement: A curriculum's forecast over MCP

A read-only tool SHALL list the forecasts (`lesson-forecast`), of one curriculum when it is given and of all curricula otherwise. For each it SHALL give its id, its name, its curriculum's id and name, the number of its lessons per semester, and the courses of the current school year that chose it, as far as the calling teacher sees those courses' classes.

A read-only tool SHALL return one forecast by its id: its name, its curriculum, its lessons a week and, per semester, its lessons in order, each with its entries in order. An entry SHALL be a page with its path, its kind, its note and whether it is dead, or a text.

A tool that changes data SHALL write a forecast as a whole:

- with the id of a forecast it SHALL replace that forecast's lessons a week and both semesters' lessons with their entries, and its name when a name is sent;
- with a curriculum and a name instead, it SHALL create a forecast of that curriculum and answer its id;
- a call with a curriculum but without a name, or with neither an id nor a curriculum, SHALL be refused and SHALL change nothing.

It SHALL be all or nothing. With a page path that names no page of the corpus, a text or note that is too long, a number of lessons a week outside 1 to 10, or a name that is refused, nothing SHALL be stored and the answer SHALL name every refused part. A semester sent without lessons SHALL leave that semester without lessons. Entries of a plan that were taken over from the forecast SHALL stay as they are. Neither tool SHALL copy or delete a forecast; that is done on the forecast's page.

All three SHALL be open to every teacher and refused to anybody else, as the forecast's page is.

The tool that changes a course SHALL accept the forecast the course chooses, by its id, or none. A forecast of another curriculum than the course's SHALL be refused. A call that changes the course's curriculum SHALL clear the choice unless it names a forecast of the new curriculum. The tool that returns a course SHALL carry the chosen forecast's id and name, or none, and with the course's curriculum the ids and names of that curriculum's forecasts. The tool that returns a course's plan SHALL carry, for a course that uses a forecast, the forecast entries each lesson shows, marked as forecast and apart from the lesson's entries, the forecast lesson reached per semester, and the deviation as the plan's page tells it.

#### Scenario: Writing a derived forecast

- **WHEN** a teacher has agreed to a forecast an LLM derived, and the LLM writes it for `WMC 4` under the name `WMC 4 – Maier` with 54 lessons for the first and 48 for the second semester and 3 lessons a week
- **THEN** `WMC 4` holds a new forecast `WMC 4 – Maier`, the answer carries its id, and the curriculum's other forecasts are unchanged

#### Scenario: Overwriting one forecast

- **WHEN** the LLM writes the forecast with the id of `WMC 4 – Maier`
- **THEN** that forecast holds what was sent, and every course that chose it shows it on the next reading

#### Scenario: An older client

- **WHEN** a client writes a forecast with the id of `WMC 4` as its curriculum and no name, as it did before this change
- **THEN** the call is refused and nothing changes

#### Scenario: Listing

- **WHEN** an LLM lists the forecasts of `WMC 4`
- **THEN** it gets `WMC 4` with `4AHIF WMC` and `4IHIF WMC`, and `WMC 4 – Maier` with `4BHIF WMC`, each with its lessons per semester

#### Scenario: A path that names no page

- **WHEN** one entry of the forecast carries a path the corpus does not hold
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing leaves the plans alone

- **WHEN** the forecast `WMC 4` is replaced while the plan of `4BHIF` holds twelve entries taken over from it
- **THEN** the twelve entries are still in the plan

#### Scenario: Reading a plan with its forecast

- **WHEN** an LLM asks for the plan of a course that uses a forecast, for the week of 2027-01-11
- **THEN** each lesson of that week carries its entries and, apart from them, the forecast entries it shows, and the answer tells the forecast lesson reached and the deviation

#### Scenario: Switching the forecast on

- **WHEN** the LLM changes the course `WMC` of `4BHIF` to use `WMC 4 – Maier`
- **THEN** the course uses it, and its stored entries are unchanged

#### Scenario: A forecast of another curriculum

- **WHEN** the LLM changes the course `WMC` of `4BHIF`, which uses `WMC 4`, to use a forecast of `POSE 3`
- **THEN** the call is refused and the course keeps its choice

### Requirement: The planning tools carry the planning records' names

The tools of this capability SHALL be named after the names a reader sees (`exam-navigation`, "The planning records carry fixed names"):

- a course's plan (`lesson-plan`): `get_lesson_log` reads it, `set_lesson_log` writes its entries, notes and held marks, and `shift_lesson_log` shifts it;
- a curriculum's forecasts (`lesson-forecast`): `list_lesson_plans` lists them, `get_lesson_plan` reads one by `lessonPlanId`, and `set_lesson_plan` writes one, by `lessonPlanId` or created from `curriculumId` and `name`;
- curricula: `list_curricula`, `get_curriculum`, `set_curriculum`, `delete_curriculum`, unchanged.

The field of the course tools that chooses the forecast SHALL be `lessonPlanId`. The course SHALL carry `lessonPlan`, its id and name or `null`, and its curriculum SHALL carry `lessonPlans`, the ids and names of the curriculum's forecasts. The fields `showLessonPlan` and `hasLessonPlan` SHALL no longer exist, and the course tools' descriptions SHALL no longer name them. In the answers, the fields that carry forecast entries, the forecast lesson reached and the deviation SHALL be named after the lesson plan, not the forecast. Every tool description and the server's instructions SHALL use the names Curriculum, Lesson plan and Lesson log. The tools `get_forecast` and `set_forecast` SHALL no longer exist. A call to `get_lesson_plan` or `set_lesson_plan` with a course's arguments, as an older client would make, SHALL be refused and SHALL change nothing.

The core skill that derives a forecast from a curriculum and earlier years' pace SHALL be named `generate-lesson-plan`. Before it writes, it SHALL ask whether to create a new lesson plan, under which name, or to overwrite one of the curriculum's lesson plans, and which one.

#### Scenario: Reading a course's week

- **WHEN** an LLM calls `get_lesson_log` for `WMC` of `4BHIF` from 2026-12-21 to 2026-12-27
- **THEN** it gets the course's lessons of that week with their entries and the lesson plan entries they show

#### Scenario: Reading a lesson plan

- **WHEN** an LLM calls `get_lesson_plan` with the id of the forecast `WMC 4 – Maier`
- **THEN** it gets that forecast's name, its curriculum, its lessons a week and both semesters' lessons

#### Scenario: An older client

- **WHEN** a client that still knows the old names calls `set_lesson_plan` with a `courseId` and a list of lessons
- **THEN** the call is refused, and neither the course's plan nor any forecast changes

#### Scenario: The old name is gone

- **WHEN** a client lists the tools
- **THEN** neither `get_forecast` nor `set_forecast` is among them, and `list_lesson_plans` is
