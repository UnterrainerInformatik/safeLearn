## ADDED Requirements

### Requirement: A lesson plan's page shows a course's dates of this year

When the page of a lesson plan is opened with a course in the bar that uses the lesson plan's curriculum, in a school year that is not closed, and that the reader may read, the page SHALL carry that course's dates: the n-th lesson of a semester of the lesson plan SHALL show the date, weekday and period of the n-th lesson of the course that takes place in that semester of the school year, cancelled lessons not counted. The page SHALL name the course whose dates it shows and SHALL say that the dates follow the lesson plan lesson by lesson, not what the lesson log holds. A row of the lesson plan SHALL show beside its number the dates its lessons span.

With dates the page SHALL bring the first lesson dated in the current week into view when it opens, and SHALL show its lessons in the lesson log's looks (`lesson-plan`): a lesson whose dated lesson has ended green; the one that runs now, or else the next one, with the plain tray, an orange outline and the words "Now" or "Next lesson"; the later ones grey. A row's date column SHALL take the colour of the weeks its lessons are dated in: green when they are all over, the orange tint when one lies in the current week, grey otherwise; an undated row keeps the plain look.

A lesson of the lesson plan beyond the last lesson the course has in that semester SHALL say that the course has no lesson left for it. When today lies outside the school year, no lesson SHALL be brought into view as this week's.

The dates SHALL be shown only: they SHALL NOT change the lesson plan, what its lessons hold, their numbers or what moving does, and other courses that chose the lesson plan SHALL NOT be affected. The dates SHALL follow the page's changes: after lessons are added, removed, pushed or pulled, every lesson SHALL show the date of its new number. The marks SHALL follow the clock while the page is open.

Without a course in the bar, with a course of another curriculum or of a closed year, or with a course without lessons or a school without periods, the page SHALL show the lesson plan counted in weeks and lessons as before, and SHALL say that choosing a course in the bar shows its dates.

#### Scenario: The dates of 4BHIF

- **WHEN** `WMC` of `4BHIF` uses the curriculum `WMC 4` and has lessons on Monday, periods 1, 4 and 5 from Monday 2026-09-14 on, and a teacher opens the lesson plan `WMC 4` with that course in the bar
- **THEN** lesson 1 of the first semester shows Monday 2026-09-14, period 1, lesson 3 shows period 5 of that day, lesson 4 shows Monday 2026-09-21, period 1, and the page names `4BHIF WMC` as the course of the dates

#### Scenario: A cancelled lesson is not counted

- **WHEN** period 4 of Monday 2026-09-21 is off for the school
- **THEN** lesson 5 shows Monday 2026-09-21, period 5, and lesson 6 shows Monday 2026-09-28, period 1

#### Scenario: The current week

- **WHEN** the teacher opens that page on Saturday 2026-12-19
- **THEN** the lessons dated Monday 2026-12-14 are in view and green like the lessons before them, the lesson dated Monday 2026-12-21, period 1 is outlined in orange and says "Next lesson", and the lessons after it are grey, as in the lesson log

#### Scenario: More lessons than the semester has

- **WHEN** the lesson plan holds 60 lessons in the first semester and the course has 54 lessons that take place in it
- **THEN** lessons 55 to 60 say that the course has no lesson left for them

#### Scenario: Pushing keeps the dates in place

- **WHEN** a teacher pushes from lesson 10
- **THEN** lesson 10 is empty and shows the date it showed before, and what it held stands in lesson 11 under lesson 11's date

#### Scenario: No course in the bar

- **WHEN** a teacher opens the lesson plan without a course in the bar
- **THEN** the lessons are numbered in weeks without dates, and the page says that a course chosen in the bar shows its dates

#### Scenario: A course of another curriculum

- **WHEN** the bar's course uses the curriculum `POSE 3` and the teacher opens a lesson plan of `WMC 4`
- **THEN** the page shows no dates
