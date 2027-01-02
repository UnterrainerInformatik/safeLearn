# mcp-planning-tools Specification

## Purpose

Lets a teacher's LLM read and write curricula and the lesson plans of courses over MCP with exactly the rights the browser pages give, so that an existing plan can be transferred into the instance and a semester can be planned or moved in a conversation.

## Requirements

### Requirement: Curricula over MCP

A read-only tool SHALL list the curricula with their names, the number of their items and the courses of the current school year that use each, as far as the calling teacher sees those courses' classes. A read-only tool SHALL return one curriculum: its name and its blocks in order, each with its semester, its title and its items in order — a page with its path, its kind, its note and whether it is dead, a text, or a divider.

A tool that changes data SHALL write a curriculum as a whole: without an id it SHALL create one, with an id it SHALL replace that curriculum's name, blocks and items by what is sent. It SHALL be all or nothing: with a name that is refused (`curriculum`), a block without a title or a semester, a text or note that is too long, or a page path that names no page of the corpus, nothing SHALL be stored and the answer SHALL name every refused part. A plan entry made from an item that the new content no longer holds SHALL stay as it is.

A tool that changes data SHALL delete a curriculum; its description and the server's instructions SHALL say that this cannot be undone, and its answer SHALL name the courses that used the curriculum.

The tools that read SHALL be open to every teacher and refused to anybody else. Creating and deleting a curriculum SHALL be open to a session acting as an admin alone. The tool that writes a curriculum as a whole SHALL also take and return the curriculum's full name; from a teacher who is not an admin it SHALL be accepted only for an existing curriculum and only when it leaves the name, the full name and the blocks, with their titles, grades, semesters and order, as they are and changes items alone, and it SHALL otherwise be refused, naming each part of the frame it would change (`curriculum`). The tools' descriptions and the server's instructions SHALL say which writes are an admin's.

#### Scenario: Transferring a curriculum

- **WHEN** an admin's LLM has read a Markdown curriculum from the corpus and calls the writing tool without an id, with the name `WMC 4`, two semesters of blocks and the paths of the linked pages
- **THEN** the curriculum exists with those blocks and items in that order, and the answer carries its id

#### Scenario: A path that names no page

- **WHEN** one of forty items carries a path the corpus does not hold
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing keeps the plans

- **WHEN** the writing tool replaces `WMC 4` with a content that no longer holds the page `(06) GraphQL (PRES)`, which the plan of `4BHIF` has in one lesson
- **THEN** the curriculum no longer holds the item, and the lesson still holds its entry

#### Scenario: Deleting

- **WHEN** an admin has agreed and the LLM deletes a curriculum that two courses use
- **THEN** the curriculum is gone, and the answer names the two courses

#### Scenario: A teacher writes items

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with the blocks as they are and one more page in `JPA`
- **THEN** the page is added

#### Scenario: A teacher writes the frame

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with `Kubernetes` in another grade and a new block `GraphQL`
- **THEN** nothing is stored, and the answer names the moved block and the new block as an admin's to change

### Requirement: A course's plan can be read over MCP
A read-only tool SHALL return the lesson plan of a course (`lesson-plan`), for the whole school year or for a range of dates: the course's weekly lessons with weekday, period, name and teachers; per week its Monday, its notes, the tasks without a lesson in it and the sittings of the course's tests in it; per dated lesson its date, period and name, whether it takes place and otherwise the name of the time off, and its entries in order — a page with its path, its kind, its note and whether it is dead, a text, or a task brick (`lesson-log-tasks`) with whether it is the hand-out or the due brick, whether it belongs to a homework or a project, the task's id, name and due date, and its handout's path (a project's: group 1's), none without a handout; for a page or a text also whether it is held, whether it is a continuation, its "up to" and "from" when it has them, and the forecast entry it was taken over from, when it was. A page whose path is the handout of a homework or one of a project's handouts of the course SHALL say so, naming that task's id, kind and name. Per dated lesson it SHALL also name the projects running in it (`lesson-log-tasks`), each with its name and due date, apart from the entries; the tool that writes the plan SHALL neither expect nor accept them as entries. A lesson SHALL NOT be answered as held. It SHALL also return the entries without a lesson and the course's curriculum and info page. The tool that returns a course SHALL carry the course's curriculum, its info page and the calling teacher's next lesson with its entries.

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

- **WHEN** the lesson of Monday 2026-10-05, period 1 holds the hand-out brick of `CDI 1`, due 2026-11-09, with the handout `WMC/(01) CDI 1 (HW).md`
- **THEN** that lesson's entries name a hand-out brick of the homework `CDI 1` with its id, the due date 2026-11-09 and that handout path

#### Scenario: A page that is a homework's handout

- **WHEN** the lesson of Monday 2026-10-05, period 4 holds the page `WMC/(01) CDI 1 (HW).md` as well
- **THEN** that page is answered as the handout of the homework `CDI 1`, with its id

#### Scenario: How far the class got, in the answer

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-11-30, period 1 is held and reads `up to: Chapter 4`, and its continuation in period 5 reads `from: Chapter 4`
- **THEN** the answer names the first as held with "up to" `Chapter 4`, and the second as a continuation, not held, with "from" `Chapter 4`

#### Scenario: A running project in the answer

- **WHEN** the project `Web Shop`, due 2027-01-18, runs in the lesson of Monday 2026-12-21, period 1, which holds no entry
- **THEN** that lesson is answered with no entries and with `Web Shop` as running, due 2027-01-18

### Requirement: A course's plan can be written and shifted over MCP
A tool that changes data SHALL write the entries of dated lessons of a course: for each lesson it names by date and period, the lesson's entries SHALL be replaced by the list sent, in its order, and a lesson it does not name SHALL be left as it is. A task brick (`lesson-log-tasks`) SHALL be sent by naming it as read; the list of a lesson MAY name a task brick that stood in another lesson, which SHALL move it there with the effects of a drag (`lesson-log-tasks`). A call that would leave a task brick in no lesson, or that names a task brick that does not exist, SHALL be refused. Each page or text entry sent SHALL say whether it is held, whether it is a continuation, and its "up to" and "from", each optional; an entry sent without them SHALL be neither held, nor a continuation, nor carry either text.

A page or text entry SHALL optionally name the entry of the course's lesson plan it is taken over from (`lesson-forecast`); it SHALL then count as taken over from it, as a take-over on the page does, also when other entries of that lesson plan lesson are left out. An entry that names a planned homework (`lesson-forecast`) SHALL take it over: the homework SHALL be created as a take-over on the page creates it, and its hand-out brick SHALL stand in that place. The answer SHALL name each homework created, with its id and due date.

It SHALL also be able to replace the notes of the weeks it names. It SHALL be all or nothing: with a date and period that is no lesson of the course, a page path that names no page of the corpus, a text, note, "up to" or "from" that is too long, an entry marked as held in a lesson in the future or in a cancelled lesson, a task brick marked as held or sent with either text, a task brick refused as above, a lesson plan entry that is not one of the course's chosen lesson plan or is sent twice, a planned homework that is handed out already (`lesson-forecast`), or a closed school year, nothing SHALL be stored and the answer SHALL name every refused part. A lesson that is cancelled SHALL be accepted, and the answer SHALL name it.

A tool that changes data SHALL shift a plan from a lesson on, pushing or pulling back, in that lesson's column or across all columns, with the rules and the refusals of the plan's page, and SHALL answer the lessons whose content changed and the homework whose dates changed.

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

#### Scenario: Taking over a shortened lesson

- **WHEN** the first lesson of Monday 2027-01-11 shows the lesson plan's lesson 39 with `SSE Chat` and the planned homework `First Backend 3 - Queries`, and the LLM writes that lesson with `SSE Chat` naming its lesson plan entry, and without the homework
- **THEN** the lesson holds `SSE Chat`, the lesson plan is reached up to lesson 39, the next open lesson shows lesson 40, and no homework is created

#### Scenario: Taking over the planned homework

- **WHEN** the LLM writes that lesson with `SSE Chat` and the planned homework, each naming its lesson plan entry
- **THEN** the lesson holds `SSE Chat` and the hand-out brick of the new homework `First Backend 3 - Queries`, due 2027-01-18, and the answer names the homework with its id

#### Scenario: A homework handed out already

- **WHEN** the course already has a homework with the handout `First Backend 3 - Queries`, and the LLM names that planned homework
- **THEN** nothing is stored, and the answer names the entry and the existing homework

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

### Requirement: Single entries of a lesson plan are edited over MCP
A tool that changes data SHALL change a lesson plan (`lesson-forecast`) by a list of operations, applied in order, all or nothing:

- add a page or a text, with an optional note, to a lesson given by semester and number, at a position or at its end;
- remove an entry by its id;
- move an entry by its id to a lesson and position;
- change an entry's note or a text;
- add an empty lesson to a semester at a position, or remove a lesson with its entries.

Every entry it does not remove SHALL keep its id, so that entries taken over into lesson logs keep counting as taken over. The rules and refusals SHALL be those of the lesson plan's page; with an entry or lesson that does not exist, or one refused part, nothing SHALL be stored and the answer SHALL name every refused part. The answer SHALL be the lesson plan as the tool that reads it returns it. It SHALL have the rights of the lesson plan's page.

The description of the tool that writes a lesson plan as a whole SHALL say that it gives every entry a new id: entries of lesson logs taken over from it stay, but no longer count as taken over, so the lesson reached can drop until the lesson logs take over anew; and it SHALL point to this tool for small corrections.

#### Scenario: Striking one page from a lesson

- **WHEN** the lesson plan `WMC 4`'s lesson 39 holds `SSE Chat` and `First Backend 3 - Queries`, and the LLM removes the entry of `First Backend 3 - Queries`
- **THEN** lesson 39 holds `SSE Chat` with its former id, and every course using `WMC 4` is reached as far as before

#### Scenario: One refused operation

- **WHEN** the LLM sends three operations, the second naming an entry id that does not exist
- **THEN** nothing is changed, and the answer names that operation

#### Scenario: A whole write in the description

- **WHEN** an LLM reads the description of the tool that writes a lesson plan as a whole
- **THEN** it says that every entry gets a new id, what that does to taken-over entries, and that single changes go through the editing tool

### Requirement: The plan's read names planned homework
Where the tool that returns a course's plan carries the forecast entries a lesson shows (`lesson-forecast`), a planned homework SHALL be answered as such, with its page's path, its lesson plan entry's id and the due date it would get; a lesson that shows a planned due brick SHALL name it apart from its entries, with the page's path and the due date. A planned homework handed out already SHALL NOT be answered.

#### Scenario: A planned homework in the answer

- **WHEN** an LLM reads the plan of `WMC` of `4BHIF` for the week of 2027-01-11, and its first lesson shows the lesson plan's lesson 39 with `SSE Chat` and the planned homework `First Backend 3 - Queries`
- **THEN** that lesson carries `SSE Chat` as forecast and `First Backend 3 - Queries` as planned homework with its entry's id and the due date 2027-01-18, and the last lesson of 2027-01-18 names its planned due brick

### Requirement: Due elements are read and written over MCP

`get_lesson_plan` SHALL give a due element as an entry with `dueOf` (the HW page's path) and its title, and without `path` as a page. `set_lesson_plan` SHALL accept an entry `{ dueOf: <path> }` and `edit_lesson_plan` an `add` operation with `dueOf`, both under the rules of `lesson-forecast` (a later lesson of the same semester than the planned homework, at most one per page), refused at the entry or operation with nothing stored. `get_lesson_log` SHALL give a shown due element as `{ dueOf, title, dueDate }` among a lesson's lesson plan entries, and a planned homework's `dueDate` from its due element. The descriptions SHALL say that a due element sets the due date of the homework taken over, and that the date then follows that lesson until set by hand.

#### Scenario: Set with the whole lesson plan

- **WHEN** Claude writes `WMC 4` with `{ path: "…/First Backend 3 - Queries (HW).md" }` in lesson 39 and `{ dueOf: "…/First Backend 3 - Queries (HW).md" }` in lesson 45
- **THEN** `get_lesson_plan` shows the due element in lesson 45, and `get_lesson_log` gives the planned homework the date of the lesson lesson 45 falls on

#### Scenario: A due element without its homework

- **WHEN** `edit_lesson_plan` adds `{ dueOf: "…/CDI 1 (HW).md" }` to a lesson plan without that page
- **THEN** it is refused at that operation, and nothing changes

### Requirement: The lesson log names columns a planned homework may belong to

`get_lesson_log` SHALL give each planned homework `candidates`: the course's homework columns without a handout whose name matches the page's title (ignoring case, spaces and punctuation), each `{ columnId, name, dueDate }`, an empty list when none matches. The description SHALL say that such a column is given the page as its handout with `update_column`'s `handout`, after which the planned homework is no longer shown.

#### Scenario: CDI 1

- **WHEN** 4BHIF's lesson log shows the planned homework of `CDI 1 (HW)` and the course has the homework column `CDI 1` without a handout
- **THEN** that planned homework carries `candidates: [{ columnId, name: "CDI 1", dueDate }]`

### Requirement: Planned graded work over MCP

The tools that read and write a curriculum SHALL carry online tests, each with its title and the categories of its units, and the settings of every planned item; settings a write does not send SHALL stay. A tool that changes data SHALL set the settings of one planned item. The lesson plan tools SHALL read and write online tests as entries by the curriculum's item. The tool that writes a course's plan SHALL create graded work of every type when an entry names its lesson plan entry, as it does for a homework, and SHALL answer what was created and what waits and why.

The tool that returns a course's plan SHALL give each planned, waiting or created piece of graded work its type, whether it is ready and what is missing, and for an online test its units with the number of usable questions each. Its description SHALL say that for an online test without questions the assistant asks the teacher for the scope before it writes questions.

#### Scenario: An online test without questions

- **WHEN** an LLM reads the lesson log for a week whose lesson holds the waiting online test `JPA Queries`
- **THEN** it gets the unit `WMC 4 / JPA / (04) Queries` with 0 usable questions and that the questions are missing

#### Scenario: Taking over a short test

- **WHEN** an LLM writes a lesson with the lesson plan entry of `(02) Quickie CDI (STST)`
- **THEN** the short test is created with its sitting in that lesson, and the answer names it

#### Scenario: Settings survive a rewrite

- **WHEN** an LLM writes `WMC 4` anew without settings, and `First Backend 3 - Queries` had a template
- **THEN** the item still has that template

### Requirement: Moving task bricks over MCP names the changed dates
The tools that write and shift a course's lesson log SHALL change the dates of homework and projects as moving their bricks on the page does (`lesson-log-tasks`). Their answers SHALL name in `moved` each homework and project whose dates changed, with its id, its kind, its name, its hand-out day (a project's planned start, null without one) and its due date. Their descriptions SHALL say that a moved brick sets the date, that the hand-out day is the date of its brick's lesson, that crossing dates move along by about 7 days, the hand-out onto a lesson that takes place, that a move without such a lesson is refused, and that the deadline on the submission platform follows.

#### Scenario: A project's due brick over MCP

- **WHEN** the LLM names the due brick of the project `AlpinNetz`, due on 2027-01-11, in a lesson of 2027-01-25 and in no other
- **THEN** the project is due on 2027-01-25, and `moved` names it with kind `project` and that date

#### Scenario: Refused over MCP

- **WHEN** the LLM names a homework's due brick in a lesson before which no lesson is left to hand it out
- **THEN** the call is refused with that reason and the homework's name, and nothing is stored

### Requirement: A write over MCP is recorded with its author

Every tool that changes entries of a curriculum, a lesson plan or a lesson log SHALL record the calling teacher, the time and that it was a tool, under the rules of a write on the page (`planning-change-marks`). A refused call SHALL record nothing. Reading through a tool SHALL NOT count as a visit of the page. What the tools expect and answer SHALL stay as it was.

#### Scenario: A lesson plan written over MCP

- **WHEN** `amaier` has an assistant add three entries to the lesson plan `WMC 4`, which `amaier` opened yesterday
- **THEN** the page marks the three as new, written by an assistant for `amaier`

#### Scenario: Rewritten with one difference

- **WHEN** an assistant replaces a lesson plan of 108 lessons as a whole and only one note differs
- **THEN** the page marks one entry

#### Scenario: A refused write

- **WHEN** a call is refused because one path names no page
- **THEN** no entry's author or time has changed

### Requirement: Competences over MCP

The read-only tool that returns one curriculum SHALL also return the competences of one line of it (`curriculum-lines`) - the line named by `lineId`, the line or the own copy of the class named by `classId`, else the curriculum's default line - and SHALL name that line; it SHALL return them in order, each with its id, number, name, description and semester (`first`, `second` or `year`), for each block the competences it covers in that line, and for each page item and each online test the competences ticked on it in that line, an online test's told apart into derived and its own (`competences`). The tool that lists the curricula SHALL answer the number of lines of each, its default line, and the number of competences of that line.

A tool that changes data SHALL write the competences of a line as a whole, in the order sent, for the line named by `lineId` or for the class named by `classId` and `curriculumId`, which cuts the class loose when it still follows a line (`curriculum-lines`): an entry with the id of a competence of that line SHALL change that competence and keep its ticks, an entry without an id SHALL add one, and a competence of the line that is not sent SHALL be removed from it with its links and its ticks on pages and online tests. It SHALL be all or nothing: with a name that is refused, a description that is too long, an unknown semester, an id that is no competence of the line or more than 24 entries of a grade, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the line, the competences with their ids and, for each removed one, its name and the number of ticks that went with it, those on gradebook columns and results counted apart; for a class it SHALL say whether the call cut the class loose. Its description and the server's instructions SHALL say that a competence left out is removed with its ticks, and that the teacher is asked first.

A tool that changes data, `set_block_competences`, SHALL replace the competences one block covers in a line, addressed as above, SHALL refuse a block of another curriculum and a competence the line does not hold, and SHALL answer the links and the number of ticks that went with a removed link.

A tool that changes data SHALL set the ticks of a line, addressed as above, for the pages and online tests it names: each entry SHALL name a page by its path or an online test by its title, and the list of competences, by id, that replaces that page's ticks or that online test's own ticks; pages and online tests not named SHALL stay as they are. It SHALL be all or nothing: with a path that is no page item of the curriculum, a title that is no online test of it, an id that is no competence of the line, or a competence none of the page's or the test's blocks covers in the line, nothing SHALL be stored and the answer SHALL name every refused part, for the last with the blocks. An online test's derived competences SHALL NOT be writable.

The tool that writes a curriculum as a whole SHALL leave the lines, their competences, links and ticks as they are; a block that goes SHALL take its links with it.

The tool that reads SHALL be open to every teacher and refused to anybody else. The tools that write competences, links and ticks SHALL be open to whoever may change the line or the class's planning (`curriculum-lines`, "Who may change a line"), and SHALL refuse anybody else, naming the line's owners. A write SHALL be recorded with its author as the other planning writes are.

#### Scenario: Entering the official competences

- **WHEN** an LLM has read the official curriculum's text for the 7th and 8th semester and, after an owner of the line `Standard` agreed, writes four competences to `Standard` of `WMC`, two for each semester
- **THEN** the line holds the four in that order, and the answer carries their ids

#### Scenario: Correcting a name keeps the ticks

- **WHEN** the LLM sends the four competences again with their ids and another name for the second, which is ticked on nine pages
- **THEN** the second has the new name and its nine ticks

#### Scenario: One left out

- **WHEN** the LLM sends three of the four, leaving out one that is ticked on five pages
- **THEN** that competence is removed, and the answer names it with its five ticks

#### Scenario: Ticking forty pages

- **WHEN** the LLM sets the ticks of forty pages in `Standard` of `WMC` in one call, and one path is no item of the curriculum
- **THEN** nothing is stored, and the answer names that path

#### Scenario: A tick the block does not cover

- **WHEN** the LLM ticks `4.1.4` on a page of `JPA`, and `JPA` does not cover `4.1.4` in `Standard`
- **THEN** nothing is stored, and the answer names the page, the competence and `JPA`

#### Scenario: What a block covers

- **WHEN** the LLM calls `set_block_competences` for `Docker` in `Standard` with `4.1.4` and `4.2.5`
- **THEN** `Docker` covers the two in `Standard`

#### Scenario: For a class that follows

- **WHEN** the teacher of `WMC` in `4AHIF` has agreed and the LLM writes the competences for `classId` of `4AHIF`, which follows `Standard`
- **THEN** `4AHIF` is planned for itself with those competences, `Standard` is unchanged, and the answer says that the class was cut loose

#### Scenario: Not an owner

- **WHEN** a teacher who does not own `Standard` calls the tool that writes its competences
- **THEN** the call is refused, and the answer names the owners

#### Scenario: Replacing the curriculum's content

- **WHEN** the LLM writes `WMC 4` as a whole with reordered blocks
- **THEN** its competences are unchanged, and every page that is still an item carries its ticks

#### Scenario: A student's token

- **WHEN** a student calls one of these tools
- **THEN** the call is refused

### Requirement: Legal competences over MCP

The read-only tool that returns one curriculum SHALL also return its legal competences in order, each with its id, number, name, description, subject matter, source and semester (`first`, `second` or `year`), and SHALL return each competence with the id of its legal competence, or null, and with its label (`competences`), in the competences' order; a competence's number SHALL stay a number, its place in that order. The tool that lists the curricula SHALL answer the number of legal competences of each.

Where a curriculum holds more than one regulation (`regulations`), the read SHALL return the legal competences of one: that of the line it shows, or the one named by its id; and it SHALL list all of them.

A tool that changes data SHALL write the legal competences of one regulation of a curriculum as a whole, in the order sent, and SHALL be told which by its id; left out, it SHALL be the only one, and for a curriculum that holds several the call SHALL be refused and SHALL name them: an entry with the id of a legal competence of that regulation SHALL change it and keep its competences, an entry without an id SHALL add one, and a legal competence of the regulation that is not sent SHALL be removed, which SHALL leave its competences and their ticks in place, without a legal competence. It SHALL be all or nothing: with a name that is refused, a text that is too long, an unknown semester, an id of another curriculum or regulation, or more than 24 entries in a grade, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the legal competences with their ids and, for each removed one, its name and the competences that lost it. Its description SHALL say that the description is the regulation's sentence word for word that no competence and no tick is removed, and that an entry keeps its id only while it is still the same legal competence, since two regulations are compared by it.

The tool that writes the competences of a curriculum SHALL take, per entry, an optional id of a legal competence: left out, a competence SHALL keep its legal competence and a new one SHALL have none; null SHALL take it away; an id that is no legal competence of the line's regulation SHALL refuse the whole call. A call that names no legal competence anywhere SHALL do what it did before. Its answer SHALL carry each competence's legal competence and label, in the competences' order.

The read SHALL be open to every teacher and refused to anybody else; the tool that writes legal competences SHALL be open to a session acting as an admin alone. A write SHALL be recorded with its author as the other planning writes are. The server's instructions SHALL list the new tool among those that change data, and SHALL say that an assistant proposes competences for a legal competence and writes them only after the teacher agreed.

#### Scenario: Reading both levels

- **WHEN** an LLM reads `WMC 4`
- **THEN** the answer carries the legal competences with sentence, subject matter and source, and each competence with `legalId` and a `label` such as `1.2`

#### Scenario: Completing the regulation's texts

- **WHEN** the LLM sends the legal competences of `WMC 4` again with their ids, adding subject matter and source to each
- **THEN** each has them, and every competence still belongs to its legal competence

#### Scenario: Splitting a legal competence

- **WHEN** the LLM, after the admin agreed, writes the competences of `WMC 4` with four entries naming legal competence 1, one of them with the id of the competence that existed
- **THEN** the existing one keeps its ticks, three are new, and the four are labelled `1.1` to `1.4`

#### Scenario: A legal competence left out

- **WHEN** the LLM sends two of the three legal competences, leaving out one with four competences
- **THEN** that one is removed, the answer names it with its four competences, and the four keep every tick

#### Scenario: An old call

- **WHEN** the LLM writes the competences with their ids and without any `legalId`
- **THEN** names, order within the groups and ticks follow the call, and every competence belongs to the legal competence it had

#### Scenario: Unlinking

- **WHEN** an entry carries `legalId: null`
- **THEN** that competence has no legal competence and keeps its ticks

#### Scenario: A legal competence of another curriculum

- **WHEN** an entry for `WMC 4` names a legal competence of `WMC 5`
- **THEN** nothing is stored, and the answer names that entry

#### Scenario: A student's token

- **WHEN** a student calls the tool that writes legal competences
- **THEN** the call is refused

#### Scenario: Which regulation

- **WHEN** the client writes legal competences of `WMC`, which holds two regulations, without naming one
- **THEN** nothing is stored, and the answer names both with their ids and starting years

### Requirement: Test slides over MCP

`get_curriculum` SHALL give each page item whose kind is `PRES` whether it requires a test and how many questions its question set holds (`slide-tests`). `set_curriculum` SHALL take, for a page item, whether it requires a test; an item that does not say SHALL keep what is stored, and a page of another kind that asks for it SHALL be refused with the reason. `get_lesson_plan` SHALL name the same for its presentation entries, and `get_lesson_log` SHALL name, on a presentation entry, the test the course created from that slide, if any. The tools SHALL create no test from a slide: an assistant uses the tools for tests and sittings.

#### Scenario: Reading

- **WHEN** an assistant reads `WMC 5`, whose presentation `ACID, BASE and Event Sourcing` requires a test and has 6 usable questions
- **THEN** the item says that it requires a test and holds 6 questions

#### Scenario: Writing without the field

- **WHEN** an assistant writes `WMC 5` anew and its items name no test requirement
- **THEN** every test slide is still a test slide

### Requirement: Done earlier over MCP

`get_lesson_log` SHALL list the pages and online tests that are done earlier in the course. A tool `set_done_earlier` SHALL mark and unmark pages and online tests of the course's curriculum, or all of a block, with the rights and refusals of the page (`course-done-earlier`), SHALL answer what is marked afterwards, and SHALL be listed among the tools that change data.

#### Scenario: A block

- **WHEN** an assistant calls `set_done_earlier` for the block `Kubernetes` in the course of `5AHIF`
- **THEN** every page and online test of the block is done earlier in that course, and the answer lists them

#### Scenario: A closed year

- **WHEN** the course's school year is closed
- **THEN** the call is refused with the reason

### Requirement: Grades over MCP

The planning tools SHALL carry what `curriculum-grades` adds, with the rights the pages give:

- `get_curriculum` SHALL return each block's `grade`; each legal competence's `grade` and `semester` as the regulation names them, its `number` (such as `4.1`) and `taughtGrade` and `taughtSemester`, null while it is not assigned elsewhere; each competence's `label` (such as `5.1.3`), its own `grade` or null, the grade it is taught in as `taughtGrade`, and `shift`: `forward`, `back` or null; and each lesson plan's `grade`. With `grade` it SHALL return the blocks, lesson plans and competences of that grade alone, as the grade's page shows them.
- `set_curriculum` SHALL take a `grade` for each block and SHALL refuse a block without one.
- `set_legal_competences` SHALL take `grade`, `taughtGrade` and `taughtSemester`, and `set_competences` SHALL take `grade`; each SHALL refuse what the pages refuse.
- `list_curricula` SHALL name the grades each curriculum holds blocks or legal competences in.
- `set_lesson_plan` SHALL take the `grade` of a new lesson plan, and `list_lesson_plans` SHALL return it.
- `get_course` SHALL return the course's `grade`, or null, and `get_lesson_log` the blocks of another grade that the course's class places in the course's grade (`class-curriculum`). There SHALL be no tool `set_course_blocks`.

Every answer that names a competence SHALL name it by its label, as the pages do.

#### Scenario: Reading one grade

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with `grade` 4
- **THEN** it returns the blocks and lesson plans of grade 4 and the competences taught in grade 4, among them `5.1.3` with `taughtGrade` 4 and `shift` `forward`

#### Scenario: The regulation, entered in one call

- **WHEN** a client calls `set_legal_competences` for `POSE` with twelve legal competences over the grades 1 to 5
- **THEN** each is stored under its grade and numbered within it

#### Scenario: A block without a grade

- **WHEN** a client calls `set_curriculum` with a block that has no `grade`
- **THEN** the call is refused and nothing is written

#### Scenario: Taking a block in

- **WHEN** a teacher's client calls `set_course_blocks` for `WMC` of `5AHIF` with the block `Kubernetes` of grade 4
- **THEN** the server knows no such tool, and nothing is stored

#### Scenario: A course the teacher does not see

- **WHEN** a teacher who is not entered in `5BHIF` calls `get_lesson_log` for its course
- **THEN** the course is answered as not found

#### Scenario: A block the class moved

- **WHEN** the class `5CHIF` places the grade 4 block `Kubernetes` in grade 5
- **THEN** `get_lesson_log` for `WMC` of `5CHIF` names `Kubernetes` among the blocks of another grade

### Requirement: Study programmes over MCP

A read-only tool `list_programmes` SHALL list the study programmes (`study-programmes`) with id, name, code, source and the number of their subjects. A read-only tool `get_programme` SHALL return one programme with its subjects in order, each with the curriculum's id, name and full name and the weekly lessons of each grade, and the classes of the current school year that belong to it, as far as the caller sees them. Both SHALL be open to every teacher and refused to anybody else.

Where a programme holds more than one table of lessons (`regulations`), `get_programme` SHALL return each with its id, starting year, source and subjects, and each class SHALL say which one holds for it.

A tool `set_programme` that changes data SHALL write a programme as a whole: without an id it SHALL create one, with an id it SHALL replace that programme's name and code and the source and subjects of one table by what is sent. It SHALL be told which table by its id; left out, it SHALL be the only one, and for a programme that holds several the call SHALL be refused and SHALL name them. The other tables SHALL stay. It SHALL be all or nothing and SHALL name every refused part. A tool `delete_programme` SHALL delete a programme and SHALL say in its description that no curriculum goes with it. Both SHALL be open to a session acting as an admin alone, SHALL be recorded with their author, and SHALL be listed among the tools that change data.

#### Scenario: The table of lessons, entered in one call

- **WHEN** an admin's client calls `set_programme` with the name `Informatik`, the code `hif` and fourteen subjects with their lessons per grade
- **THEN** the programme exists with the fourteen in that order, and the answer carries its id

#### Scenario: A curriculum that does not exist

- **WHEN** one of the subjects names a curriculum id that does not exist
- **THEN** nothing is stored, and the answer names that subject

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls `set_programme`
- **THEN** the call is refused

#### Scenario: The new lessons

- **WHEN** an admin's client calls `set_programme` for `Informatik` with the id of the table from 2028 on and the new lessons
- **THEN** that table holds them, and the first is unchanged

### Requirement: The class curriculum over MCP

A read-only tool `get_class_curriculum` SHALL return the board (`class-curriculum`) of a programme's school standard, with `lineId` of a line, or with `classId` of a class: the subjects in order with the grades they are taught in; each block with its id, title, the school's grade and semester and, for a line and for a class, the grade and semester it is taught in there when that departs from the school; for a class, per subject the line it follows, or that it is planned for itself, since when and copied from which line, and the lines proposed for it; the needs between blocks; the blocks that stand before what they need and those in the same semester; and, for a class, per block what is held and what is assessed by `date`, today when it is left out. With `curriculumId` it SHALL also return that subject's legal competences and the competences of the layer shown, each competence with its label, its name and the blocks that cover it, and for a class planned for itself whether its copy words it differently than the line it was copied from, with that line's name, or holds it alone; for the school's standard it SHALL return no competences and SHALL name the default line. It SHALL be open to every teacher for the school's standard, for every line and for the classes the caller sees; another class SHALL be answered as not found.

Tools that change data SHALL do what the board does, with the rights and refusals of `class-curriculum`, "Who may change what":

- `set_class_block` SHALL place a block for a class in a grade and semester, or return it to the school's place, which cuts the class loose when it still follows a line, and SHALL answer where the block then stands for the class, whether the call cut the class loose, and the blocks that then stand before what they need.
- `set_line_block` SHALL do the same for a line.
- `set_class_line` SHALL let a class follow a line of one curriculum. For a class planned for itself it SHALL answer, without `confirm`, what the class would lose - the competences only the class holds with the number of ticks on gradebook columns and results, and the places in which it differs - and SHALL change nothing; with `confirm` it SHALL drop the class's copy and let the class follow the line.
- `set_block_needs` SHALL replace the blocks a block needs, SHALL be open to a session acting as an admin alone, and SHALL refuse a circle with the blocks of the circle.

There SHALL be no tool `set_class_competences` any more: a class's competences are written by the tool of "Competences over MCP" with `classId`.

Each write SHALL be recorded with its author, SHALL be listed among the tools that change data, and its description SHALL say whose layer it changes and that a write for a class that follows a line cuts the class loose. `set_class_line` with `confirm` SHALL be listed among the tools that cannot be undone. Every answer SHALL write a semester as a grade and `WS` or `SS`, or as the two numbers `grade` and `semester`, and never as `4.1`.

#### Scenario: Reading a class

- **WHEN** a teacher's client calls `get_class_curriculum` for `5CHIF`
- **THEN** the answer holds the subjects of `Informatik`, `Kubernetes` with the school's `4 SS` and the class's `5 WS`, and what `5CHIF` has held of each block today

#### Scenario: Moving a block for a class

- **WHEN** the teacher of `WMC` in `5CHIF` has agreed and the client calls `set_class_block` for `Kubernetes` with grade 5 and the first semester
- **THEN** `5CHIF` teaches it there, and the school's standard and the line `5CHIF` followed are unchanged

#### Scenario: Not the caller's subject

- **WHEN** that client calls `set_class_block` for a block of `DBI` in `5CHIF`
- **THEN** the call is refused, and nothing is stored

#### Scenario: A class the caller does not see

- **WHEN** a teacher not entered in `3AHIF` calls `get_class_curriculum` for it
- **THEN** the class is answered as not found

#### Scenario: Striking a competence

- **WHEN** the teacher of `WMC` in `5CHIF` has agreed and the client writes the competences of `WMC` for the `classId` of `5CHIF` without `5.2.4`
- **THEN** `5CHIF` no longer owes `5.2.4`, the answer names it as removed, and the line `5CHIF` was copied from keeps it

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_class_curriculum` with the `lineId` of `Maier`
- **THEN** the answer holds the subjects of the programme, the blocks of `WMC` where `Maier` places them and every other subject as the school has it

#### Scenario: Back to a line, asked first

- **WHEN** the client calls `set_class_line` for `WMC` of `5CHIF`, planned for itself, with the line `Standard` and without `confirm`
- **THEN** nothing changes, and the answer names what `5CHIF` would lose

#### Scenario: Back to a line

- **WHEN** the teacher has agreed and the client calls it again with `confirm`
- **THEN** `5CHIF` follows `Standard` and holds no copy

### Requirement: Lines over MCP

A read-only tool `list_lines` SHALL list the lines (`curriculum-lines`) of one curriculum, or of all: each with its `id`, name, curriculum, owners, the line it was copied from, whether it is the default line, the numbers of its competences and of the blocks it places elsewhere than the school, and the classes that follow it, as far as the caller sees them. A class's own copy SHALL NOT be listed there; it is read through the class.

Tools that change data SHALL do what the pages do, with the rights and refusals of `curriculum-lines`, "Who may change a line":

- `create_line` SHALL create a line in a curriculum with a name, empty or, with `copyOf`, as a copy of a line of the same curriculum, and SHALL answer its id; the caller SHALL become its owner.
- `update_line` SHALL change a line's name and replace its owners.
- `delete_line` SHALL delete a line and SHALL refuse one a class follows or that is the default line, naming the classes.
- `set_default_line` SHALL set a curriculum's default line and SHALL be open to a session acting as an admin alone.

Each write SHALL be recorded with its author and SHALL be listed among the tools that change data; `delete_line` SHALL be listed among those that cannot be undone. The tools' descriptions and the server's instructions SHALL call a line "line (German Vorlage)" and SHALL say in one place how the layers read: regulation, school, line, class.

#### Scenario: A line for a new colleague

- **WHEN** `gunter` has agreed and the client calls `create_line` for `WMC` with the name `Maier` and `copyOf` the line `Standard`, then `update_line` with the owners `gunter` and `amaier`
- **THEN** `WMC` holds `Maier` with what `Standard` holds, owned by the two

#### Scenario: Listing

- **WHEN** a teacher's client calls `list_lines` for `WMC`
- **THEN** the answer holds `Standard` as the default line and `Maier`, each with its owners and the classes that follow it, and no class's own copy

#### Scenario: A line in use

- **WHEN** the client calls `delete_line` for `Maier`, which `4AHIF` follows
- **THEN** the call is refused and names `4AHIF`

#### Scenario: A student's token

- **WHEN** a student calls one of these tools
- **THEN** the call is refused

### Requirement: A curriculum's names are changed over MCP

A tool that changes data, `rename_curriculum`, SHALL change the name, the full name, or both of one curriculum and nothing else of it, with the limits and refusals of `curriculum` for the two, and SHALL be open to a session acting as an admin alone. It SHALL be recorded with its author and listed among the tools that change data. The description of the tool that writes a curriculum as a whole SHALL point to it for a change of the names alone.

#### Scenario: A full name

- **WHEN** an admin has agreed and the client calls `rename_curriculum` for `WMC` with the full name `Webprogrammierung und Mobile Computing`
- **THEN** `WMC` carries that full name, and its blocks, items, lines and ticks are untouched

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls it
- **THEN** the call is refused

### Requirement: Offered blocks and the choice of blocks over MCP

The reads SHALL say what `subject-blocks` holds:

- `get_curriculum` SHALL carry on each block `offered`, and for the line shown `used`, whether that line uses the block. For an offered block `grade` and `semester` SHALL be what it is meant for, and for a line that takes it in another place the answer SHALL also name that place. The answer SHALL carry `missing`: the competences of the line shown that no block it uses covers, each with its label and the blocks that cover it and are not used, each with `reason` (`left` or `notTaken`). With `grade`, the blocks SHALL be those of that grade, offered ones included.
- `get_class_curriculum` SHALL carry the same on each block for the layer shown, SHALL list per subject the offered blocks that layer does not take, and SHALL list the blocks the layer uses that need a block it does not use. With `curriculumId` it SHALL carry `missing` as above.
- Every tool that lists the blocks, the items or the planned graded work of a curriculum for a course SHALL list those of the blocks the course's class uses, as the lesson log's panel does.

Tools that change data SHALL do what the pages do, with the rights and refusals of `subject-blocks`:

- `create_block` SHALL add an offered block to a curriculum, with a title and the grade and semester it is meant for, and SHALL be open to every teacher.
- `update_block` SHALL change the title, the grade and semester an offered block is meant for, or both, for every teacher. With `offered` it SHALL move a block into or out of the school's standard and SHALL then be open to a session acting as an admin alone; out of the standard it SHALL answer, without `confirm`, the lines and classes that would stop teaching the block and SHALL change nothing.
- `delete_block` SHALL remove an offered block that no line and no class takes, and SHALL refuse with the lines and classes that take it. It SHALL refuse a block of the school's standard.
- `set_line_block` and `set_class_block` SHALL take `use`: `true` SHALL take an offered block, in the grade and semester sent or else where it is meant for, and SHALL teach a block left out again; `false` SHALL give an offered block back and SHALL leave a block of the school's standard out. The answer SHALL say whether the layer then uses the block, the competences missing by the call, and the needs it leaves open. `set_class_block` SHALL cut a class loose that still follows a line and SHALL say so.

The tool that writes a curriculum as a whole SHALL take and return `offered` on each block: left out, an existing block SHALL stay what it is and a new block SHALL stand in the school's standard. From a teacher who is not an admin it SHALL accept a new offered block and a changed title or place of an offered block, and SHALL go on refusing every change of a block of the school's standard and every change of `offered` on an existing block, naming the blocks. A block that is sent no more SHALL be removed with the refusals of `delete_block` for an offered one.

Each write SHALL be recorded with its author and listed among the tools that change data. `delete_block` SHALL be listed among the tools that cannot be undone, and so SHALL `update_block` with `offered` and `confirm`. The descriptions SHALL say that an offered block is every teacher's and the school's standard the admin's, and that `use` for a class that follows a line cuts the class loose.

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with the line `Maier`, which leaves `Docker` out and takes `Podman`
- **THEN** `Docker` carries `used: false`, `Podman` carries `offered: true` and `used: true`, and `missing` lists `4.1.4` with `Docker` and the reason `left`

#### Scenario: A teacher adds Podman

- **WHEN** a teacher has agreed and the client calls `create_block` for `WMC` with `Podman`, grade 4 and the first semester
- **THEN** `Podman` is an offered block of `WMC`

#### Scenario: Taking it for a line

- **WHEN** an owner of `Maier` has agreed and the client calls `set_line_block` for `Podman` with `use: true`
- **THEN** `Maier` teaches `Podman` in `4 WS`, and the answer says that `Maier` uses it

#### Scenario: Leaving out for a class

- **WHEN** the teacher of `WMC` in `4BHIF` has agreed and the client calls `set_class_block` for `Kubernetes` with `use: false`
- **THEN** `4BHIF` is not taught `Kubernetes`, and the answer says that the call cut the class loose and names the competences missing by it

#### Scenario: Deleting a block that is taken

- **WHEN** a client calls `delete_block` for `Podman`, which `Maier` takes
- **THEN** it is refused and names `Maier`

#### Scenario: Out of the standard without confirm

- **WHEN** an admin's client calls `update_block` for `Kubernetes` with `offered: true`
- **THEN** the answer names the lines and classes that would stop teaching it, and nothing is stored

#### Scenario: A teacher and the standard

- **WHEN** a teacher who is not an admin calls `update_block` for `Docker` with a new title, or for `Podman` with `offered: false`
- **THEN** each is refused as the admin's

#### Scenario: The whole write of a teacher

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with the blocks as they are and a new block `Bun` with `offered: true`
- **THEN** `Bun` is stored as an offered block, and the blocks of the school's standard are unchanged

### Requirement: A change of line with a day over MCP

`set_class_line` SHALL take an optional day `from`. With it the tool SHALL let the class follow the line from that day on (`line-takeover`, "A class's line holds from a day"): it SHALL need no `confirm`, SHALL refuse a day a change does not accept with the reason, and SHALL answer the stretches the class then holds in the subject and the numbers of the comparison: the blocks open, held already and not taught by the line, and the legal competences with something open. Without `from` it SHALL do what it did, for the stretch that holds today alone. Its description SHALL say that `from` keeps the line followed so far for the time before, and that without `from` the line of the whole stretch is replaced.

A read-only tool `compare_class_line` SHALL answer the comparison (`line-takeover`, "What a class had is compared with what a line expects") for a class and a curriculum: for a line and a day sent, before any change, or without them for the class's last change. It SHALL answer per legal competence what the class had and what the line expects, each competence with its id, label, name and state, and whether the legal competence is covered so far; and the blocks open, held already and not taught by the line, each with its id, title, the grade and semester the line teaches it in, and the numbers held. For a class with one stretch and no line sent it SHALL answer that there was no change.

`move_class_line_change` SHALL move the day of the last change of a class's line in a subject, and `take_back_class_line_change` SHALL take that change back (`line-takeover`, "The last change of line can be corrected"). The second SHALL answer, without `confirm`, what goes when the class has been planned for itself since the change, and SHALL change nothing; with `confirm`, or when nothing goes, it SHALL take the change back and answer what the class follows then.

`get_class_curriculum` for a class SHALL carry, per subject, the class's stretches: each with `from`, `until`, the line's id and name or that it is the class's own planning, the line a copy was made from, and whether the stretch has ended; per block, when an earlier line drew it, that line's name; and the blocks open from the takeover with what is held of each.

The three writes SHALL have the rights and refusals of `curriculum-lines`, "Who may change a line", SHALL be recorded with their author and SHALL be listed among the tools that change data; `take_back_class_line_change` SHALL be listed among those that cannot be undone. Every answer SHALL write a day as `YYYY-MM-DD`.

#### Scenario: Compared first

- **WHEN** a teacher's client calls `compare_class_line` for `WMC` of `5CHIF` with the line `Maier` and the day `2027-09-13`
- **THEN** the answer names `Podman` as open with `0/6`, `Kubernetes` as held already, `Docker` as not taught by the line, and per legal competence what `5CHIF` had and what `Maier` expects, and nothing has changed

#### Scenario: Changed from a day on

- **WHEN** the teacher has agreed and the client calls `set_class_line` for `WMC` of `5CHIF` with `Maier` and `from` `2027-09-13`
- **THEN** `5CHIF` follows `Maier` from that day, the answer holds the two stretches and says that one block is open, and the earlier stretch keeps what `Standard` was

#### Scenario: A class planned for itself, from a day on

- **WHEN** the client calls `set_class_line` with `from` for a class planned for itself, without `confirm`
- **THEN** the change is made, and the class's copy stays as its earlier stretch

#### Scenario: A day that is refused

- **WHEN** the client calls `set_class_line` with a `from` after today
- **THEN** the call is refused, the answer says that the day must not lie in the future, and nothing is stored

#### Scenario: Reading the history

- **WHEN** the client then calls `get_class_curriculum` for `5CHIF`
- **THEN** `WMC` carries the stretch of `Standard` until `2027-09-12`, ended, and that of `Maier` from `2027-09-13`, the blocks of grade 4 name `Standard`, and `Podman` is listed as open

#### Scenario: Taken back

- **WHEN** the teacher has agreed and the client calls `take_back_class_line_change` for `WMC` of `5CHIF`, which has changed nothing of its own since
- **THEN** `5CHIF` follows `Standard` again as one stretch

#### Scenario: Not the caller's subject

- **WHEN** a teacher with lessons in `AM` alone in `5CHIF` calls `set_class_line` for `WMC` with `from`
- **THEN** the call is refused, and `compare_class_line` for the same class is answered

### Requirement: Offers among the pages of a block over MCP

The reads SHALL say what `block-page-offers` holds:

- `get_curriculum` SHALL carry on each page and online test `offered`, and for the line shown `used`, whether that line uses it. Without a line `used` SHALL say what the school's standard uses.
- `get_class_curriculum` with `curriculumId` SHALL carry the same on the items of each block for the layer shown.
- `get_lesson_log` SHALL carry, on each item of the curriculum it lists for the course, `used`, and for an item that is not used `reason` (`left` or `notTaken`). Every number a tool tells of what is not planned yet, and of what a class held of a block, SHALL count as the pages do.
- `compare_class_line` SHALL count the pages and online tests the compared line uses.

Tools that change data SHALL do what the pages do, with the rights and refusals of `block-page-offers`:

- The tool that writes a curriculum as a whole SHALL take and return `offered` on each page and online test: left out, an item of a page the block holds already SHALL stay what it is, and a new one SHALL be part of the standard. It SHALL accept `offered` on items from every teacher. A line's choice for a page the block still holds SHALL stay, and the choices for a page the block holds no more SHALL stay stored and count for nothing.
- `set_line_pages` SHALL take a line, a block, a list of pages (`path`) and online tests (`setupId`) of that block and `use`: `true` SHALL take an offer and use a page left out again, `false` SHALL give an offer back and leave a page of the standard out. It SHALL be open to those who may change the line, SHALL be all or nothing, and SHALL refuse a page the block does not hold, naming it. The answer SHALL say for each item whether the line then uses it.
- `set_class_pages` SHALL do the same for a class's planning of a subject, SHALL cut a class loose that still follows a line, and SHALL say so in its answer.

Each write SHALL be recorded with its author and listed among the tools that change data. The descriptions SHALL say that an offer counts for a course only once its line takes it, that every teacher may add one, and that `set_class_pages` for a class that follows a line cuts the class loose.

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with the line `Maier`, which takes the offer `Docker Lernstrecke` and leaves `Images` out
- **THEN** the Lernstrecke carries `offered: true` and `used: true`, and `Images` carries `offered: false` and `used: false`

#### Scenario: Reading a lesson log

- **WHEN** the client calls `get_lesson_log` for `WMC` of `4BHIF`, which follows `Standard`
- **THEN** the Lernstrecke carries `used: false` with the reason `notTaken`, and it is not among what is not planned yet

#### Scenario: Adding an offer with the whole write

- **WHEN** a teacher who is not an admin has agreed and the client writes `WMC` with the blocks as they are and one more page in `Docker` with `offered: true`
- **THEN** the page is an offer in `Docker`, and no line uses it

#### Scenario: Taking for a line

- **WHEN** an owner of `Maier` has agreed and the client calls `set_line_pages` for `Docker` with the Lernstrecke and `use: true`
- **THEN** `Maier` uses it, and the answer says so

#### Scenario: Leaving out for a class

- **WHEN** the teacher of `WMC` in `4BHIF` has agreed and the client calls `set_class_pages` for `Kubernetes` with `(06) Complex Deployment (PRES)` and `use: false`
- **THEN** `4BHIF` does not count that page, and the answer says that the call cut the class loose

#### Scenario: A page of another block

- **WHEN** a client calls `set_line_pages` for `Docker` with a page only `Kubernetes` holds
- **THEN** nothing is stored, and the answer names the page

#### Scenario: Not the owner

- **WHEN** a teacher who neither owns `Maier` nor is an admin calls `set_line_pages` for `Maier`
- **THEN** it is refused and names the owners

### Requirement: Not done on purpose over MCP

`get_lesson_log` SHALL list the pages and online tests that are not done on purpose in the course (`course-not-done`), apart from those done earlier, and SHALL carry `offered` on each page and online test of the curriculum it lists for the course. Every number a tool tells of what is not planned yet, of what a class held of a block (`get_class_curriculum`) and of the blocks open in a comparison (`compare_class_line`) SHALL count as the pages do, and `get_class_curriculum` and `compare_class_line` SHALL name, per block, the pages and online tests the class did not do on purpose.

A tool `set_not_done` SHALL mark and unmark a list of pages (`path`) and online tests (`setupId`) of the course's curriculum, with the rights and refusals of the page, all or nothing. It SHALL take no block. It SHALL answer what is not done and what is done earlier afterwards, SHALL be recorded with its author, and SHALL be listed among the tools that change data. Its description SHALL say how it differs from `set_done_earlier` - the class did not have the matter, nothing counts as held or covered -, that it does not cut the class loose from its line as `set_class_pages` does, and that marking takes "done earlier" away from the same page.

#### Scenario: Reading a lesson log

- **WHEN** a teacher's client calls `get_lesson_log` for `WMC` of `4BHIF`, in which `(06) Complex Deployment (PRES)` is not done
- **THEN** the answer lists that page as not done, and it is not among what is not planned yet

#### Scenario: Marking

- **WHEN** the teacher has agreed and the client calls `set_not_done` for the course of `4BHIF` with `Complex Deployment`
- **THEN** the page is not done in that course, `4BHIF` follows its line as before, and the answer lists the page

#### Scenario: A page the line does not use

- **WHEN** the client calls `set_not_done` with a page the course's line leaves out
- **THEN** nothing is stored, and the answer names the page and the reason

#### Scenario: A closed year

- **WHEN** the course's school year is closed
- **THEN** the call is refused with the reason

### Requirement: The floor over MCP

A read-only tool `check_competence_floor` SHALL return what is below the floor (`legal-competence-floor`) for one study programme, named by its id, or for one curriculum, named by its id; a call that names neither or both SHALL be refused. For each curriculum it SHALL return its id and name, the number of its legal competences, whether it holds a line, and:

- its teachers' lines, each with `id`, name, owners, whether it is the default line, the classes that follow it as far as the caller sees them, and whether any class follows it;
- the classes planned for themselves in it today that have a class in the current school year, as far as the caller sees them, each with the class's id and name and the line it was copied from.

Each line and class SHALL carry `withoutCompetence`, the legal competences under which it holds no competence, and `notCarried`, those whose competences no block it uses covers, each legal competence with its id, number and name, and under `notCarried` its competences with label and name and, for each, the blocks that cover it and are not used with `left` or `notTaken`. Called for a programme it SHALL say, per legal competence listed, whether its grade is outside the programme's table of lessons, and SHALL return the same counts as the page's summary.

The tool SHALL be open to every teacher and refused to anybody else, SHALL change nothing, SHALL be listed among the tools that only read, and its description SHALL say what the floor is, that being below it refuses nothing, and that it says nothing of what a class has held or assessed.

#### Scenario: A programme

- **WHEN** a teacher's client calls `check_competence_floor` for `Informatik`, in which the line `Maier` of `WMC` holds no competence under `5.3`
- **THEN** the answer lists `WMC` with `Maier`, and `5.3` under `withoutCompetence` of `Maier`

#### Scenario: One curriculum

- **WHEN** the client calls it for the curriculum `WMC`
- **THEN** the answer holds `WMC` alone, with every line and the classes planned for themselves that the caller sees

#### Scenario: Done

- **WHEN** an assistant has given every legal competence of `POSE` a competence in `Standard` and let a used block cover one of each, and calls the tool for `POSE`
- **THEN** `Standard` carries an empty `withoutCompetence` and an empty `notCarried`

#### Scenario: Neither named

- **WHEN** the tool is called without a programme and without a curriculum
- **THEN** the call is refused and says what to name

#### Scenario: A student

- **WHEN** a student's client calls the tool
- **THEN** the call is refused

### Requirement: The coverage forecast over MCP

A read-only tool `check_coverage_forecast` SHALL return the forecast of `coverage-forecast` for the classes of the current school year of one study programme, named by its id, or for one class, named by its id; a call that names neither or both SHALL be refused. With a class it MAY name a curriculum to return that subject alone. Only classes the caller sees SHALL be returned or counted, and a class the caller does not see SHALL be refused as one that does not exist. A class of another school year SHALL be refused with the reason.

Per class and subject it SHALL return the class's and the curriculum's id and name; its courses, each with id, subject, the lesson plan chosen or none, and the lessons left; each legal competence of this year with id, number, name, its state, and its competences not assessed with label and name; for one not taught any more its blocks with their reason and semester and the blocks of later grades that cover it too; those open from earlier years with the school year and whether something was taught; and the grades nothing is known of. For a programme it SHALL return the same counts as the page's section.

The tool SHALL be open to every teacher and refused to anybody else, SHALL change nothing, and SHALL be listed among the tools that only read. Its description SHALL say what each state means, that the forecast reaches to the end of the current school year, that without a lesson plan nothing is forecast, and how it differs from `check_competence_floor`.

#### Scenario: A class

- **WHEN** a teacher's client calls `check_coverage_forecast` for `4BHIF`, in which `4.3` of `WMC` is not taught any more because `Android & Kotlin` finds no room in the second semester
- **THEN** the answer holds `WMC` with `4.3` in that state, and `Android & Kotlin` with the reason and the semester

#### Scenario: A programme

- **WHEN** the client calls it for `Informatik`
- **THEN** the answer holds the classes the caller sees, and the counts of the page Coverage for that caller

#### Scenario: Without a lesson plan

- **WHEN** the client calls it for `4AHIF`, whose course of `WMC` chose no lesson plan
- **THEN** the course names no lesson plan and the lessons left, and no legal competence of it is told as not taught any more

#### Scenario: Neither named

- **WHEN** the tool is called without a programme and without a class
- **THEN** the call is refused and says what to name

#### Scenario: A student

- **WHEN** a student's client calls the tool
- **THEN** the call is refused

### Requirement: Regulations over MCP

A tool `start_regulation` that changes data SHALL do what the step on the page does (`regulations`, "An admin starts a regulation in one step"): with a starting year, a programme whose table of lessons is to be copied, curricula whose legal competences are to be copied, or both. Without `confirm` it SHALL store nothing and SHALL answer what it would create, the programmes that share a curriculum and the classes it changes something for; with `confirm` it SHALL create them and SHALL answer their ids. A tool `update_regulation` SHALL change the starting year of one regulation or table and a tool `delete_regulation` SHALL delete one, with the refusals of the page and each answering without `confirm` what would change. The three SHALL be open to a session acting as an admin alone, SHALL be recorded with their author and SHALL be listed among the tools that change data; `delete_regulation` SHALL be listed among those that cannot be undone.

`list_curricula` and `get_curriculum` SHALL return each curriculum's regulations with id, starting year (null for the first), number of legal competences and default line. `list_lines` SHALL name the regulation of each line. `create_line` SHALL take the regulation the line is to belong to, also together with `copyOf`, and SHALL then name the competences that are left without a legal competence; for a curriculum with several regulations it SHALL be refused when it names neither a regulation nor a line to copy. `set_default_line` SHALL set the default line of the regulation the line belongs to; to take one away it SHALL be told the regulation where the curriculum holds several. `get_class_curriculum` SHALL take a starting year for the school's standard and for a line, and SHALL name for each subject the regulation shown. `check_competence_floor` SHALL name the regulation of each line and class and the number of legal competences of each.

For a curriculum with one regulation and a programme with one table, every call that worked before SHALL work as before, and every field it answered SHALL be there with its meaning.

#### Scenario: A package

- **WHEN** an admin's client calls `start_regulation` with 2028, `Informatik` and ten curricula without `confirm`, and again with `confirm` after the admin agreed
- **THEN** the first answer names what would be created and nothing is stored, and the second carries the ids of the table and the ten regulations

#### Scenario: A line for the new regulation

- **WHEN** the client calls `create_line` for `WMC` with `copyOf` `Default`, the name `Default 2028` and the regulation from 2028 on
- **THEN** the line belongs to that regulation, and the answer names the competences whose legal competence has no counterpart

#### Scenario: An old call

- **WHEN** a client calls `set_legal_competences` for `DBI`, which holds one regulation, without naming it
- **THEN** it does what it did before

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls `start_regulation`
- **THEN** the call is refused
