## MODIFIED Requirements

### Requirement: A teacher enters the lessons they teach in a course

With periods configured (`school-periods`), a course SHALL hold lessons. A lesson SHALL be a teacher, a weekday from Monday to Friday and one of the school's periods, and SHALL repeat every week of the course's school year. A teacher SHALL enter and remove only their own lessons, in every course they may see (`class-teachers`); a teacher SHALL be able to enter any number of lessons in a course, and several teachers SHALL be able to enter the same weekday and period in the same course. A course SHALL start without lessons.

A lesson SHALL be able to carry a display name: a free text of 1 to 40 characters, set and changed by the teacher who entered the lesson. A lesson without one SHALL be called by its course's subject. Wherever a lesson is named — on the course's page, in the sitting forms and over MCP — it SHALL be named by its display name. The display name SHALL change nothing but the lesson's name: the lesson stays a lesson of its course. A display name that is empty or only whitespace SHALL count as none, and one longer than 40 characters SHALL be refused.

A lesson whose period the deployment no longer configures SHALL be left out wherever lessons are shown, offered or returned. Without periods configured, no lessons SHALL be shown, offered or accepted.

A student SHALL be shown lessons only in the plan of a course of a class whose roster holds them (`lesson-plan`): each lesson's weekday, period, display name and teachers. The course's page, its timetable grid and the lessons of other classes SHALL stay closed to students.

#### Scenario: Two lessons on Monday

- **WHEN** the teacher `amaier` enters Monday, period 2 and Monday, period 3 in the course `WMC` of `4BHIF`
- **THEN** the course holds both lessons for `amaier`, every Monday

#### Scenario: A split group

- **WHEN** `amaier` has entered Monday, period 2 in `WMC` of `4BHIF`, and `mhuber` enters Tuesday, period 5 in the same course
- **THEN** the course holds one lesson of each teacher, and neither changed the other's

#### Scenario: The same lesson by two teachers

- **WHEN** `amaier` and `mhuber` both enter Monday, period 2 in the same course
- **THEN** the course holds that lesson once for each of them

#### Scenario: A lesson the timetable calls differently

- **WHEN** `amaier` enters Tuesday, period 1 in `WMC` of `4BHIF` with the display name `POSE`
- **THEN** the lesson belongs to `WMC`, and the course's page, the sitting forms of `WMC` tests and MCP name it `POSE`

#### Scenario: Removing the display name

- **WHEN** `amaier` empties the display name of that lesson
- **THEN** the lesson is named `WMC` again

#### Scenario: Two teachers, two names

- **WHEN** `amaier` has entered Tuesday, period 1 as `POSE` and `mhuber` enters the same weekday and period without a display name
- **THEN** `amaier`'s lesson is named `POSE` and `mhuber`'s `WMC`

#### Scenario: A student's own course

- **WHEN** a student on the roster of `4BHIF` opens the plan of `WMC` of `4BHIF`, in which `amaier` has entered Tuesday, period 1 as `POSE`
- **THEN** the plan names that lesson `POSE` with Tuesday, period 1 and `amaier`, and the student's request for the course's page is still refused

#### Scenario: A weekday outside the week

- **WHEN** a lesson on a Saturday, or in a period the deployment does not configure, is sent for a course
- **THEN** it is refused and the teacher's lessons stay as they were

#### Scenario: A course of a class the teacher does not see

- **WHEN** a teacher who is not entered in `4BHIF` and is not an admin sends lessons for its course `WMC`
- **THEN** the course is answered as not found

#### Scenario: A period that was removed

- **WHEN** a lesson was entered in period 16 and the deployment later configures periods 0 to 11 only
- **THEN** that lesson is not shown on the course's page, not offered by a sitting form and not returned over MCP

