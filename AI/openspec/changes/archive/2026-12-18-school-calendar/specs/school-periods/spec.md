## MODIFIED Requirements

### Requirement: A sitting is scheduled by date and periods

With periods configured, the form that schedules or changes a sitting of an online test SHALL ask for:

- a date;
- one period, offering every configured period (as a list of the day, see `course-timetable`);
- the minutes after the period's start at which the start window opens, a whole number from 0 up to, but not including, the period's length, defaulting to 5;
- the length of the start window in whole minutes, from 1 to 600, defaulting to 10;
- the duration of an attempt, as before.

The start window SHALL open at the chosen period's start plus the chosen minutes and SHALL close the chosen length later, on the chosen date in Vienna time. It SHALL close on that date; a start window across midnight SHALL NOT be offered. While the teacher chooses, the form SHALL show the resulting start window in clock times and the time at which the last attempt ends at the latest: the end of the start window plus the duration.

A new sitting SHALL default to today's date and to the first period of today whose default start window, from 5 to 15 minutes after the period's start, has not closed yet. When no such period of today is left, it SHALL default to the next day and its first period numbered 1 or higher, or its first period when there is none.

When the signed-in teacher has entered lessons in the test's course (`course-timetable`), a new sitting SHALL instead default to the first of those lessons, from today on, that is not cancelled (`school-calendar`) and whose default start window has not closed yet, with its date and period. Lessons that only colleagues have entered SHALL NOT change the default.

A sitting of an offline test SHALL be planned by its own form (see "An offline sitting is planned by date, start lesson and end lesson").

#### Scenario: Lesson 4, five minutes in, for ten minutes

- **WHEN** periods include `4=10:55-11:45`, and a teacher schedules a sitting for 2026-10-20 in period 4, 5 minutes after its start, with a 10-minute start window and a 20-minute duration
- **THEN** the start window runs from 2026-10-20 11:00 to 11:10 Vienna time, and the form shows that the last attempt ends at 11:30 at the latest

#### Scenario: At the start of the period

- **WHEN** a teacher schedules a sitting in period 3 (10:00–10:50) with 0 minutes and a 15-minute start window
- **THEN** the start window runs from 10:00 to 10:15

#### Scenario: An offset beyond the period

- **WHEN** a teacher enters 50 minutes after the start of a 50-minute period
- **THEN** the field is marked invalid and the form does not submit

#### Scenario: Two periods

- **WHEN** a teacher schedules a sitting for 2026-10-20 in period 3 (10:00–10:50) with 0 minutes and a 60-minute start window
- **THEN** the start window runs from 2026-10-20 10:00 to 11:00, Vienna time, past the end of period 3

#### Scenario: Reversed range

- **WHEN** a teacher opens the form for a sitting of an online test
- **THEN** it offers one period choice and no to period, so no range of periods can be reversed

#### Scenario: Defaults during a lesson

- **WHEN** a teacher opens the form for a new sitting on 2026-10-19 at 10:20
- **THEN** the form proposes 2026-10-19, period 4, 5 minutes and a 10-minute start window, since the default start window of period 3 (10:05–10:15) has closed

#### Scenario: Defaults early in a lesson

- **WHEN** a teacher opens the form for a new sitting on 2026-10-19 at 10:08
- **THEN** the form proposes 2026-10-19, period 3, 5 minutes and a 10-minute start window, so the start window runs from 10:05 to 10:15

#### Scenario: Defaults in the evening

- **WHEN** a teacher opens the form for a new sitting on 2026-10-19 at 22:30
- **THEN** the form proposes 2026-10-20 and period 1

#### Scenario: Defaults with lessons of the course

- **WHEN** the teacher has entered Monday, periods 2 and 3 in the test's course, and opens the form for a new sitting on Friday 2026-12-18 at 10:20
- **THEN** the form proposes Monday 2026-12-21, period 2, 5 minutes and a 10-minute start window

#### Scenario: Defaults during a lesson of the course

- **WHEN** that teacher opens the form on Monday 2026-12-21 at 09:05, in period 2 (08:55–09:45)
- **THEN** the form proposes 2026-12-21, period 2, 5 minutes and a 10-minute start window, from 09:00 to 09:10

#### Scenario: Defaults after the start window of a lesson

- **WHEN** that teacher opens the form on Monday 2026-12-21 at 09:20, after the default start window of period 2 (09:00–09:10) has closed
- **THEN** the form proposes 2026-12-21 and period 3

#### Scenario: Only a colleague has lessons

- **WHEN** only another teacher has entered lessons in the test's course, and the teacher opens the form on 2026-10-19 at 10:20
- **THEN** the form proposes 2026-10-19 and period 4, as without lessons

#### Scenario: Defaults across the holidays

- **WHEN** the teacher has entered Monday, periods 2 and 3 in the test's course, the Christmas break runs from 2026-12-24 to 2027-01-06, and the teacher opens the form for a new sitting on Tuesday 2026-12-22 at 10:20
- **THEN** the form proposes Monday 2027-01-11 and period 2, since the lessons of 2026-12-28 and 2027-01-04 are cancelled

#### Scenario: Defaults after a single cancelled lesson

- **WHEN** that teacher's lesson on Monday 2027-01-11, period 2 is cancelled for the course, and the teacher opens the form on Friday 2027-01-08
- **THEN** the form proposes Monday 2027-01-11 and period 3

### Requirement: An offline sitting is planned by date, start lesson and end lesson

With periods configured, the form that plans or changes a sitting of an offline test, a make-up included, SHALL ask for:

- a date;
- a start lesson, offering every configured period;
- the minutes after the start lesson's start at which the sitting is planned to begin, a whole number from 0 up to, but not including, the start lesson's length, defaulting to 0;
- an end lesson, offering every configured period from the start lesson on;
- the duration in whole minutes, from 1 to 600.

The planned start SHALL be the start lesson's start plus the minutes, on the chosen date in Vienna time. The minutes SHALL NOT move the end: whenever the teacher changes the start lesson, the minutes or the end lesson, the form SHALL set the duration to the end lesson's end minus the planned start and show it in the duration field. Choosing a start lesson after the end lesson SHALL move the end lesson to the start lesson. Changing the date SHALL leave the duration as it is. The teacher SHALL be able to type another duration afterwards; the form SHALL then keep it until a lesson or the minutes change again. A planned end after midnight SHALL NOT be offered. While the teacher chooses, the form SHALL show the planned start and end in clock times.

A new first sitting SHALL default to today and the lesson running now or else the next one starting today; once no lesson of today is left, to the next day and its first lesson numbered 1 or higher, or its first lesson when there is none; and to 0 minutes, to the same lesson as end lesson, and to the test's duration. A new make-up SHALL default the same way, with the duration of the test's first sitting. When the signed-in teacher has entered lessons in the test's course (`course-timetable`), a new first sitting and a new make-up SHALL instead default to the first of those lessons, from today on, that is not cancelled (`school-calendar`) and has not ended yet, with its date and its period as start lesson and end lesson; the minutes and the duration SHALL default as before. The duration SHALL be recomputed only when the teacher changes a lesson or the minutes.

When the form opens on a planned sitting, it SHALL show the lessons and minutes when the plan matches them: the start lies within a lesson, from its start up to but not including its end, on the date of the plan, and the planned end is the end of that lesson or a later one, or lies within the start lesson. The end lesson SHALL be the one whose end the plan ends at, or the start lesson when the plan ends within it. Any other plan SHALL open with the clock-time fields.

The form for a sitting of an online test SHALL NOT change by this requirement.

#### Scenario: A long test over lessons 4 to 6

- **WHEN** periods include `4=10:55-11:45`, `5=11:50-12:40` and `6=12:45-13:35`, and a teacher chooses 2026-11-30, start lesson 4, 0 minutes and end lesson 6
- **THEN** the duration field shows 160, and the form shows the plan from 10:55 to 13:35

#### Scenario: Starting five minutes in does not extend the end

- **WHEN** in that form the teacher changes the minutes to 5
- **THEN** the duration field shows 155, and the plan runs from 11:00 to 13:35

#### Scenario: A short test in one lesson

- **WHEN** a teacher plans a sitting of a 20-minute short test on 2026-11-30, start lesson 2 (08:55–09:45), and changes the minutes to 5
- **THEN** the duration field shows 45, and after the teacher types 20 into it, the plan runs from 09:00 to 09:20

#### Scenario: Proposed duration

- **WHEN** a teacher opens the form for the first sitting of a test with a duration of 20 minutes
- **THEN** the form proposes start lesson and end lesson the same, 0 minutes and 20 minutes, until the teacher changes a lesson or the minutes

#### Scenario: Proposed lesson of the course

- **WHEN** the teacher has entered Monday, periods 2 and 3 in the course of a test with a duration of 20 minutes, and opens the form for its first sitting on Friday 2026-12-18
- **THEN** the form proposes Monday 2026-12-21, start lesson 2, end lesson 2, 0 minutes and 20 minutes

#### Scenario: Start lesson after the end lesson

- **WHEN** the form shows start lesson 3 and end lesson 4, and the teacher chooses start lesson 5
- **THEN** the end lesson becomes 5, and the duration is the minutes from the planned start to the end of lesson 5

#### Scenario: Minutes beyond the lesson

- **WHEN** a teacher enters 50 minutes after the start of a 50-minute lesson
- **THEN** the field is marked invalid and the form does not submit

#### Scenario: Opening a plan that matches lessons

- **WHEN** a teacher changes a sitting planned on 2026-11-30 from 11:00 with 155 minutes, and lessons 4 to 6 run from 10:55 to 13:35
- **THEN** the form shows start lesson 4, 5 minutes, end lesson 6 and 155 minutes

#### Scenario: Opening a plan that matches no lesson

- **WHEN** a teacher changes a sitting planned from 07:58, while the first lesson starts at 08:00
- **THEN** the form shows the clock-time fields with the plan's date, 07:58, its end and its duration

#### Scenario: Proposed lesson after the class's week away

- **WHEN** the teacher has entered Monday, periods 2 and 3 in the course of a test of `4BHIF`, the class is away from 2027-03-01 to 2027-03-05, and the teacher opens the form for the first sitting on Friday 2027-02-26
- **THEN** the form proposes Monday 2027-03-08, start lesson 2 and end lesson 2
