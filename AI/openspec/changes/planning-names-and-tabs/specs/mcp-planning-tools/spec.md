## ADDED Requirements

### Requirement: The planning tools carry the planning records' names

The tools of this capability SHALL be named after the names a reader sees (`exam-navigation`, "The planning records carry fixed names"):

- a course's plan (`lesson-plan`): `get_lesson_log` reads it, `set_lesson_log` writes its entries, notes and held marks, and `shift_lesson_log` shifts it;
- a curriculum's forecast (`lesson-forecast`): `get_lesson_plan` reads it and `set_lesson_plan` writes it;
- curricula: `list_curricula`, `get_curriculum`, `set_curriculum`, `delete_curriculum`, unchanged.

The field of the course tools that switches the forecast on SHALL be `showLessonPlan`, and the course's curriculum SHALL carry `hasLessonPlan`. In the answers, the fields that carry forecast entries, the forecast lesson reached and the deviation SHALL be named after the lesson plan, not the forecast. Every tool description and the server's instructions SHALL use the names Curriculum, Lesson plan and Lesson log. The tools `get_forecast` and `set_forecast` SHALL no longer exist. A call to `get_lesson_plan` or `set_lesson_plan` with a course's arguments, as an older client would make, SHALL be refused for the missing `curriculumId`, and SHALL change nothing.

The core skill that derives a forecast from a curriculum and earlier years' pace SHALL be named `generate-lesson-plan`.

#### Scenario: Reading a course's week

- **WHEN** an LLM calls `get_lesson_log` for `WMC` of `4BHIF` from 2026-12-21 to 2026-12-27
- **THEN** it gets what `get_lesson_plan` returned for that course and range before this change

#### Scenario: Reading a curriculum's lesson plan

- **WHEN** an LLM calls `get_lesson_plan` with the id of `WMC 4`
- **THEN** it gets the lessons a week and both semesters' lessons of the forecast of `WMC 4`

#### Scenario: An older client

- **WHEN** a client that still knows the old names calls `set_lesson_plan` with a `courseId` and a list of lessons
- **THEN** the call is refused because `curriculumId` is missing, and neither the course's plan nor any forecast changes

#### Scenario: The old name is gone

- **WHEN** a client lists the tools
- **THEN** neither `get_forecast` nor `set_forecast` is among them
