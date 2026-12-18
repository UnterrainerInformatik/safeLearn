## ADDED Requirements

### Requirement: The next lessons name the coming events

With periods configured, the start page's section "Your next lessons" SHALL name the events (`calendar-events`) of its seven days that the teacher sees: those of the school, of the classes they are entered in, and of their courses. Each event SHALL appear under its day, with its kind's mark, its name and, for a class's or a course's event, the class or the course. A day that holds an event but none of the teacher's lessons SHALL be listed with its events alone. An event that spans several days SHALL be named once, under the first of its days within the seven, with its dates. Events SHALL NOT count as lessons for the line that says no lesson takes place.

#### Scenario: The written Matura next week

- **WHEN** `5AHIF` holds Matura written from 2027-05-03 to 2027-05-07, and its teacher opens the start page on Friday 2027-04-30
- **THEN** the section names Matura written of `5AHIF` from 2027-05-03 to 2027-05-07 under Monday 2027-05-03, above that day's lessons

#### Scenario: A grade deadline on a day without lessons

- **WHEN** the school holds a grade deadline on Friday 2027-06-25, on which the teacher has no lesson, and the teacher opens the start page on 2027-06-21
- **THEN** the section lists Friday 2027-06-25 with the grade deadline alone
