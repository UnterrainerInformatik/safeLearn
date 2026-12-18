## ADDED Requirements

### Requirement: The start page shows the teacher's next lessons

With periods configured, the module's start page SHALL show, for the current school year, a section "Your next lessons" after "Now and this week": the dated lessons the signed-in teacher teaches (`course-timetable`) that start from now to the end of the seventh day ahead and take place, earliest first and grouped by day, each with its date, period and clock times, its class and course, its name, and what is planned in it as the plan shows it (`lesson-plan`) — entries with their kind and a link to their page, forecast entries marked as forecast (`lesson-forecast`), a sitting of a test by the test's name. Each lesson SHALL link to its week in the course's plan.

A lesson that is unprepared (`lesson-forecast`) SHALL carry the warning with what is missing, not by colour alone, and, where it shows forecast entries, the action that takes them over, which SHALL be saved as it is made and SHALL offer Undo. The section's heading SHALL tell the number of unprepared lessons when there are any.

Lessons that are cancelled SHALL NOT be listed. A teacher who has entered no lesson in any course SHALL be shown the section with one line that leads to entering lessons on a course's page; a teacher whose lessons of the next seven days are all cancelled SHALL be shown one line that says so. Without periods configured the section SHALL NOT be shown.

#### Scenario: Monday's lessons on Friday

- **WHEN** `amaier` teaches Monday, periods 1 and 5 in `WMC` of `4BHIF` and Tuesday, period 3 in `WMC` of `5CHIF`, and opens the start page on Friday 2026-12-18
- **THEN** the section lists Monday 2026-12-21 with the two lessons of `4BHIF` and Tuesday 2026-12-22 with the lesson of `5CHIF`, each with its entries and a link to its plan

#### Scenario: One lesson is not prepared

- **WHEN** the lesson of Monday, period 5 holds no entry and shows `(02) Docker Compose (TECH)` as forecast
- **THEN** the lesson carries the warning that only the forecast stands there and "Take over", and the heading tells one unprepared lesson

#### Scenario: Taking over from the start page

- **WHEN** the teacher chooses "Take over" there
- **THEN** the lesson holds the entry in the course's plan, the warning is gone, and the notice offers Undo

#### Scenario: In the holidays

- **WHEN** the teacher opens the start page on Monday 2026-12-28, in the Christmas break that ends on 2027-01-06
- **THEN** the section says that no lesson takes place in the next seven days

#### Scenario: A teacher without lessons

- **WHEN** a teacher who has entered no lesson opens the start page
- **THEN** the section says so in one line and leads to a course's page

#### Scenario: Without periods

- **WHEN** a teacher opens the start page on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows no such section
