## MODIFIED Requirements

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
