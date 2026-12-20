## MODIFIED Requirements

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

## ADDED Requirements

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
