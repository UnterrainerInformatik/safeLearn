## ADDED Requirements

### Requirement: A week's Info names its events

The Info of a week in a course's lesson log SHALL name every event (`calendar-events`) the course sees that touches one of the week's days. Each event SHALL be shown with its kind's mark, its name and its dates, before the week's homework and sittings. This SHALL hold on the teacher's page and on the students' page alike. On the students' page, an event SHALL be shown without a link to the calendar.

#### Scenario: The teacher's lesson log

- **WHEN** the school holds a grade deadline on 2027-06-25, and a teacher opens the lesson log of `WMC` of `4BHIF`
- **THEN** the Info of the week of 2027-06-21 names the grade deadline with its date

#### Scenario: A student sees the Matura

- **WHEN** `5AHIF` holds Matura oral from 2027-06-14 to 2027-06-16, and a student of `5AHIF` opens the lesson log of a course of the class
- **THEN** the Info of the week of 2027-06-14 names Matura oral with its dates
