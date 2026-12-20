## MODIFIED Requirements

### Requirement: A teacher is warned about an unprepared lesson

A lesson of a teacher SHALL count as unprepared when it starts within the next seven days, takes place, no sitting of a test of the course overlaps it, no project runs in it, it shows no forecast entry, and it holds no entry of the plan other than task bricks (`lesson-log-tasks`) or holds an entry whose page no longer exists. A project SHALL count as running in a lesson when the lesson is shown with the project as running (`lesson-log-tasks`) or holds the project's hand-out or due brick; the students work on it there under the teacher's supervision. Forecast entries the lesson shows SHALL make it prepared, as a text entry does; task bricks of a homework SHALL NOT. An entry whose page no longer exists SHALL be warned about also in a lesson in which a project runs.

The course's page SHALL show the warning at the teacher's next lesson (`lesson-plan`) when that lesson is unprepared. Where the next lesson shows forecast entries, the page SHALL show them, marked as forecast, with the action that takes them over, without a warning. The warning SHALL NOT rely on colour alone and SHALL name what is missing: nothing planned, or a page that no longer exists. A course without lessons of the teacher SHALL warn about nothing, and nothing SHALL be warned about in a closed school year.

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
