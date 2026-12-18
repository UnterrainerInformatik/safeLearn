## MODIFIED Requirements

### Requirement: Time off is held for the school, a class or a course

A school year SHALL hold time off on three levels: of the school, of one of its classes, and of one of its courses. An entry of time off SHALL be either a range of whole days, from a first to a last date within the school year, or a range of periods on a single date, from a first to a last of the school's periods (`school-periods`). An entry SHALL be able to carry a name of 1 to 60 characters; a name that is empty or only whitespace SHALL count as none, and a longer one SHALL be refused. An entry SHALL have one of three kinds: a public holiday, school holidays, or free.

A level SHALL inherit the time off of the levels above it: a class is off when the school is, a course when its class or the school is. A lesson of a course (`course-timetable`) on a date SHALL be cancelled when an entry of the school, of the course's class or of the course covers that date and, for an entry of periods, that lesson's period. Time off of a level SHALL NOT be changeable on a level below, and a level below SHALL NOT be able to declare lessons on a day that is off above.

Without periods configured, time off SHALL be whole days only, and an entry of periods SHALL be refused.

Students SHALL NOT be shown the calendar. A student SHALL be shown time off only in the plan of a course of a class whose roster holds them (`lesson-plan`), and only as far as it cancels a lesson of that course: that the lesson is cancelled, and the name of the time off.

#### Scenario: A public holiday cancels a lesson

- **WHEN** 2026-10-26 is off for the school, and `amaier` has entered Monday, period 2 in `WMC` of `4BHIF`
- **THEN** that lesson is cancelled on Monday 2026-10-26 and takes place on Monday 2026-11-09

#### Scenario: A class is away

- **WHEN** 2027-03-01 to 2027-03-05 is off for `4BHIF` with the name `Ski course`
- **THEN** every lesson of every course of `4BHIF` in that week is cancelled, and the lessons of `4AHIF` take place

#### Scenario: A conference

- **WHEN** periods 5 to 8 of 2027-01-12 are off for the school with the name `Conference`
- **THEN** a lesson in period 6 of that day is cancelled, and a lesson in period 2 of that day takes place

#### Scenario: One lesson of one course

- **WHEN** period 2 of Monday 2027-01-11 is off for the course `WMC` of `4BHIF`
- **THEN** the lesson of `WMC` in that period is cancelled, and a lesson of `DBI` of the same class in that period takes place

#### Scenario: A student reads the plan

- **WHEN** 2027-03-01 to 2027-03-05 is off for `4BHIF` with the name `Ski course`, and a student of `4BHIF` opens the plan of `WMC`
- **THEN** the lessons of that week read as cancelled with `Ski course`, and the student's request for the calendar of `4BHIF` is refused

#### Scenario: Outside the school year

- **WHEN** time off from 2027-07-05 to 2027-07-16 is sent for a school year that ends on 2027-07-09
- **THEN** it is refused and nothing is stored

#### Scenario: Periods without configured periods

- **WHEN** time off for periods 5 to 8 of a day is sent on an instance without `SCHOOL_PERIODS`
- **THEN** it is refused

