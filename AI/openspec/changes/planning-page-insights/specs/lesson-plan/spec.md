## ADDED Requirements

### Requirement: Every lesson of the lesson log shows its date

Every lesson of a lesson log SHALL show its weekday and its date, day and month, in its head, on the teacher's page and on the students' page, in every week and not only in the current one, a cancelled lesson included. At a phone's width the lesson's label SHALL carry its weekday, its date and its period. The date SHALL be part of the lesson's name for assistive technology once, not twice. A week shown as one band SHALL keep the band's name and the week's dates.

The week column SHALL name a week by the weekday and date of its Monday without the year; the heading of each semester SHALL name the year or years its weeks lie in.

The date SHALL NOT make a lesson's head look like a tool or a link, and SHALL NOT make the lesson log of a course with up to three lessons a week scroll sideways at 1440 pixels ("The lesson log's columns fit beside the curriculum").

#### Scenario: A lesson in March

- **WHEN** a teacher opens the lesson log of `4BHIF WMC` and looks at the week of 2027-03-01
- **THEN** its lesson of period 4 reads Monday and 1 March in its head, and the week column reads Monday and 1 March without a year

#### Scenario: A student on a phone

- **WHEN** a student opens the lesson log at a width of 390 pixels
- **THEN** each lesson's label reads its weekday, its date and its period, such as Thursday, 14 January, period 5

#### Scenario: The semester's heading

- **WHEN** the first semester runs from September 2026 to February 2027
- **THEN** its heading names 2026/27, and no week of it names a year

#### Scenario: A cancelled lesson

- **WHEN** the lesson of Monday 2027-01-11, period 5 is cancelled by `Conference`
- **THEN** its cell shows its date and `Conference`

### Requirement: This week and each semester are one step away

The bar that stays in view above the lesson log's grid SHALL lead, beside the months, to the current week and to the first week of each semester, on the teacher's and on the students' page. At a phone's width these controls SHALL stay in view while the page scrolls, without the page scrolling sideways and without being pushed out of view by the months.

The way to the current week SHALL be offered while today lies in the school year, in the holidays too, and SHALL say when the current week is already in view. Each control SHALL bring its week below the bars and heads that stay in view, SHALL be reachable by keyboard, and SHALL NOT change the chosen lesson. A reader who asked for reduced motion SHALL be taken there without an animation.

#### Scenario: Back from June on a phone

- **WHEN** a student at a width of 390 pixels has scrolled to June 2027 on 2027-01-12 and taps "This week"
- **THEN** the week of 2027-01-11 is in view below the bar

#### Scenario: To the second semester

- **WHEN** a teacher chooses the second semester in the bar
- **THEN** the heading and the first week of the second semester are in view, and the chosen lesson is the one chosen before

#### Scenario: After the school year

- **WHEN** a teacher opens the lesson log after the school year has ended
- **THEN** the bar offers the months and the semesters and no way to the current week

### Requirement: The lesson log explains its looks

The lesson log SHALL have a legend that shows each look with a real tray or brick beside its words: the running or next lesson, a past and a cancelled lesson, the chosen lesson, the check box of a held entry and the count not checked off, a continued entry with "up to" and "from", an entry of the lesson plan showing through and a planned brick, a hand-out and a due brick, a running project, a test's sitting, and each kind's tag with its kind in full.

On the teacher's page the legend SHALL be part of the page's help (`exam-ui-conventions`, "Explanations fold away"). On the students' page it SHALL stand above the grid as one line that unfolds, folded at first, its state remembered in that browser. The students' legend SHALL explain only what a student's page can show: neither the chosen lesson, nor held entries, nor the count. The looks of the lesson plan SHALL be explained only for a course that uses one.

The legend's bricks SHALL NOT be stops of the Tab key, SHALL offer no action, and SHALL read in light and in dark mode as the grid's do.

#### Scenario: A teacher asks what the dashed brick means

- **WHEN** a teacher opens the help of a lesson log whose course uses a lesson plan
- **THEN** it shows a dashed brick with the words that it comes from the lesson plan and is not an entry yet

#### Scenario: A student's legend

- **WHEN** a student opens the lesson log for the first time
- **THEN** one folded line offers the legend, and unfolding it shows the kinds in full, the next lesson, a cancelled lesson and the homework bricks, and nothing about held entries

#### Scenario: Without a lesson plan

- **WHEN** the course uses no lesson plan
- **THEN** the legend does not mention one
