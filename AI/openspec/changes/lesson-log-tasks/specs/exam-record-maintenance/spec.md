## ADDED Requirements

### Requirement: A school year's dates can be corrected

A teacher SHALL be able to change the dates of a school year that is not closed — its first day, the first day of its summer semester and its last day — in the school year's administration, with the rights and the rules of creating a year: the three in that order, each a valid date. A closed year's dates SHALL NOT change.

Everything that is counted by semester or bounded by the year SHALL follow the new dates on its next reading, without anything stored being rewritten: the semester a gradebook column, a sitting or a project falls in, the semester grades proposed from them, the weeks and semester headings of every lesson log, the semesters of a lesson plan's dates, the calendar, and which lessons a course has in each semester. Semester grades already given by hand SHALL stay with the semester they were given for.

Before the change is saved, the page SHALL say what it moves: how many gradebook columns, sittings and projects change their semester. A change that moves something SHALL need a second click to apply.

A change of the first or the last day SHALL be refused when it would leave outside the year a gradebook column, a sitting, a project's date or planned start, an entry or held mark of a lesson log, or an event of a class or course of the year; the refusal SHALL name how many of each and the earliest or latest date, and SHALL change nothing. The school's time off that lies outside the new dates SHALL go with the change, and the public holidays and school holidays of days the year gains SHALL be filled in by rule as on creation (`school-calendar`).

#### Scenario: Moving the semester boundary

- **WHEN** the year 2026/27 runs from 2026-09-01 with its summer semester from 2027-02-06 to 2027-07-03, the homework `HÜ 5` of `5AHIF` is dated 2027-02-10, and a teacher changes the summer semester's first day to 2027-02-22
- **THEN** the page says that one gradebook column changes its semester, and after the second click `HÜ 5` counts in the winter semester, the lesson logs show the weeks up to 2027-02-15 under the first semester, and the lesson plans' dates count the lessons up to 2027-02-19 in the first semester

#### Scenario: Nothing moves

- **WHEN** no column, sitting or project lies between the old and the new first day of the summer semester
- **THEN** the change is saved at once

#### Scenario: The end too early

- **WHEN** a teacher changes the last day to 2027-06-20 while a sitting is planned on 2027-06-25
- **THEN** the change is refused, naming one sitting and 2027-06-25, and the year keeps its dates

#### Scenario: Out of order

- **WHEN** a teacher sets the summer semester's first day after the year's last day
- **THEN** it is refused at the field and nothing changes

#### Scenario: A closed year

- **WHEN** the year 2025/26 is closed
- **THEN** its dates are shown without a way to change them, and a request to change them is refused
