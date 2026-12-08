# gradebook Specification

## Purpose
Defines how a course's results are recorded, how a semester grade is proposed from them, how a teacher overrides that proposal, and what teachers and students see of it.

## Requirements

### Requirement: Results are stored as fractions between 0 and 1

Every result the gradebook holds — an online test, a manually entered test, a participation grade, a homework, a presentation, a project's end grade — SHALL be computed as a fraction from 0 to 1. Points SHALL be derived from fractions for display and never stored in their place. A result entered as a grade - a participation result, a presentation or a project's end grade - SHALL keep the grade as entered, and its fraction SHALL be the middle of that grade's band on the grading scale as it is now: from the grade's own threshold up to the next better grade's, or up to 100 % for a 1. A change of the scale SHALL therefore move the fraction of every grade result with it, as it moves the band midpoint of an override (`year-grade`). Every online test SHALL count the same, whatever its number of questions.

#### Scenario: Tests of different length

- **WHEN** a student scores 3 of 4 in one online test and 9 of 12 in another
- **THEN** both count as 0.75 and weigh equally in the online-test category

#### Scenario: A presentation graded 2

- **WHEN** the scale is 88/75/63/50 and a student's presentation is graded 2
- **THEN** the result counts as 0.815, the middle of 75 % and 88 %, and is shown as the grade 2

#### Scenario: A participation check graded 1

- **WHEN** the scale is 88/75/63/50 and a student's participation check is graded 1
- **THEN** the result counts as 0.94, the middle of 88 % and 100 %, and is shown as the grade 1

#### Scenario: The scale changes under a grade

- **WHEN** a presentation is graded 2 and a teacher moves grade 2's threshold from 75 % to 77 %
- **THEN** the result counts as 0.825 from then on, and is still shown as the grade 2

### Requirement: Teachers enter manual results per student

A teacher SHALL be able to record, for a student of a course, a manual result of the kind `test`, `shorttest`, `plusminus`, `homework`, `presentation`, `project` or `projectmark`. A manual result SHALL be a result in one of the course's columns (`gradebook-sheet`): the column carries the kind, the name, the date and, for a test, a short test or a homework, an optional maximum, and a student has at most one result per column. A `test`, `shorttest` or `homework` result SHALL take its value as points out of the column's maximum, converted to a fraction, or as a percentage where the column has no maximum. A `plusminus` (participation), `presentation` or `project` result SHALL be a whole grade from 1 to 5. A `projectmark` result SHALL be either `+` (1) or `−` (0). A participation result MAY be given as one of the shortcuts `+`, `o` or `−` (also typed as `-`), which SHALL be recorded as the grade 1, 3 or 5 respectively; it is stored and shown as that grade, not as the shortcut. Results and columns SHALL be editable and deletable by any teacher.

#### Scenario: A participation mark

- **WHEN** a teacher records the grade 2 for a student in a participation column dated 2026-11-03
- **THEN** the student's participation category contains a result on that date, shown as the grade 2 and worth the middle of grade 2's band

#### Scenario: Shortcuts for a participation grade

- **WHEN** a teacher records `+`, `o` and `-` for three students in a participation column
- **THEN** the three results are the grades 1, 3 and 5, shown as 1, 3 and 5, each worth the middle of its grade's band

#### Scenario: Anything else is refused

- **WHEN** a teacher records `++`, `x` or 0 in a participation column
- **THEN** it is refused as neither a grade from 1 to 5 nor `+`, `o` or `−`, and the student's result in that column stays as it was

#### Scenario: A project's mark is still + or −

- **WHEN** a teacher records `+` for a student in a project's mark column
- **THEN** it is stored as `+` and counts in no category, as before

#### Scenario: A paper test in points

- **WHEN** a teacher records 17 points for a student in a test column out of 24
- **THEN** the result is stored as 17/24 and shown as 17/24 with its grade from the scale

#### Scenario: A grade out of range

- **WHEN** a teacher types 6, or 2.5, into a presentation's or a participation column's field
- **THEN** the field refuses it and the student's result in that column stays as it was

### Requirement: The semester proposal is the scale applied to the weighted mean of category fractions

For each student of a course and each semester, the gradebook SHALL compute one fraction per category (online tests, manual tests, short tests, presentations, projects, participation, homework) as the mean of that category's entries weighted by their columns' weights, then the mean of those category fractions weighted by the course's config sheet, and SHALL map the result through the grading scale. The projects category SHALL take only the projects' end grades as its entries; a project's `+`/`−` marks SHALL count in no category. A column's weight SHALL be a whole percentage from 0 to 200 and SHALL be 100 % unless a teacher changes it, for an online test's column as for every other. A category whose entries all weigh 0 % SHALL count as a category without entries. A category without entries, and a category weighted 0 %, SHALL be left out and the remaining weights SHALL be renormalized. A student without any entry that counts SHALL have no proposal. The winter-semester proposal SHALL use the entries dated in the winter semester. The summer-semester proposal is the grade for the whole year; how it combines the winter semester's result with the summer semester's own entries is defined by `year-grade`.

#### Scenario: All categories present

- **WHEN** the weights are 40/30/0/0/0/15/15 and the fractions of online tests, manual tests, participation and homework are 0.80, 0.70, 0.90, 1.00
- **THEN** the weighted mean is 0.815 and the proposal is grade 2

#### Scenario: A category is empty

- **WHEN** the weights are 40/30/0/0/0/15/15 and the student has no short-test and no homework entry
- **THEN** the proposal is computed from the other three categories with their weights scaled to sum to 100 %

#### Scenario: Two presentations

- **WHEN** the scale is 88/75/63/50, the weights give presentations 100 %, and a student's two presentations are graded 1 and 3
- **THEN** the presentations category is (0.94 + 0.69) / 2 = 0.815 and the proposal is grade 2

#### Scenario: Project marks do not count

- **WHEN** a project's end grade for a student is 2, and the same project holds three `−` marks for that student
- **THEN** the projects category for that student is 0.815, as without the marks

#### Scenario: A project without an end grade yet

- **WHEN** a project holds `+`/`−` marks for a student but no end grade
- **THEN** the student has no entry in the projects category, and the category is left out of their proposal

#### Scenario: The proposal follows new entries

- **WHEN** a teacher adds an entry for a student
- **THEN** the student's proposal reflects it the next time any page shows it

#### Scenario: One homework counts 90 %

- **WHEN** a student has 1.00 in the homework column `HÜ 1` weighing 100 % and 0.50 in the homework column `HÜ 2` weighing 90 %
- **THEN** the homework category is (1.00 × 100 + 0.50 × 90) / (100 + 90) = 0.763, not the plain mean 0.75

#### Scenario: Every column at 100 %

- **WHEN** every column of a course weighs 100 %
- **THEN** every category fraction and every proposal is the same as with the plain mean

#### Scenario: A column weighing 0 %

- **WHEN** a student's only homework result lies in a column weighing 0 %
- **THEN** the homework category is left out of the student's proposal and the remaining weights are scaled up, as without that result

#### Scenario: A weight above 100 %

- **WHEN** a student has 0.60 in a manual-test column weighing 200 % and 0.90 in one weighing 100 %
- **THEN** the manual-test category is (0.60 × 200 + 0.90 × 100) / 300 = 0.70

#### Scenario: A devalued online test

- **WHEN** a student has 0.80 in the online test `HTTP caching` weighing 50 % and 0.60 in another online test weighing 100 %
- **THEN** the online-test category is (0.80 × 50 + 0.60 × 100) / 150 = 0.667

### Requirement: An override replaces the proposal without erasing it

A teacher SHALL be able to set an override grade for a student's semester. The proposal SHALL continue to be computed and shown to teachers beside the override. Removing the override SHALL make the proposal the effective grade again. The reason for an override SHALL be written in the semester's private note or feedback ("A semester holds a private note and feedback").

#### Scenario: Override set

- **WHEN** the proposal is 3 and a teacher sets an override of 2 and the private note "strong oral exam"
- **THEN** the effective grade is 2, and teachers see proposal 3, override 2 and the private note

### Requirement: A semester holds a private note and feedback

For each student of a course and each semester, a teacher SHALL be able to keep two texts: a **private note**, which only teachers see, and **feedback**, which the student sees. Each text SHALL be kept as it was entered, line breaks included, without the white space at its start and end, and SHALL hold up to 2000 characters. A text longer than that SHALL be refused, and the stored text SHALL stay as it was. A text that is empty or consists only of white space SHALL remove it. The two texts SHALL be independent of each other and of the override: setting, changing or removing one SHALL leave the others as they were. Neither text SHALL count in any calculation. Both SHALL be editable and removable by every teacher who may set the override, in the sheet (`gradebook-sheet`) and on the teacher's page of the student. The private note SHALL NOT be part of any answer to a student, by any request.

Comments recorded before the two texts existed SHALL be kept: a comment the teacher had marked as visible to the student SHALL become that semester's feedback, and every other comment SHALL become its private note.

#### Scenario: Both texts on one semester

- **WHEN** a teacher sets, for a student's summer semester, the private note "Needs extra time, see the counsellor's letter" and the feedback "Streng Dich an!"
- **THEN** teachers see both texts on that semester, the student sees only "Streng Dich an!", and the student's proposal is the same as without them

#### Scenario: Removing the feedback keeps the private note

- **WHEN** a semester holds a private note and feedback, and a teacher empties the feedback
- **THEN** the feedback no longer exists, and the private note and the override are unchanged

#### Scenario: A text that is too long

- **WHEN** a teacher enters feedback of 2001 characters
- **THEN** it is refused with the reason, and the semester keeps the feedback it had

#### Scenario: A visible comment from before

- **WHEN** the module's database is migrated and a winter semester holds the comment "strong oral exam" marked as visible to the student
- **THEN** that semester's feedback is "strong oral exam", its private note is empty, and the student still sees the text

#### Scenario: A hidden comment from before

- **WHEN** the module's database is migrated and a winter semester holds the comment "talk to parents" not marked as visible
- **THEN** that semester's private note is "talk to parents", its feedback is empty, and the student still does not see the text

#### Scenario: A closed school year

- **WHEN** a teacher sets feedback for a semester of a course whose school year is closed
- **THEN** it is refused, as every change in a closed year is, and the stored texts stay as they were

### Requirement: Teachers see a course overview

A teacher SHALL be able to open a course's overview: one row per student on the roster, showing each category's fraction and grade, the proposal, the override if any, and the effective grade, for a chosen semester. Students who have left the roster SHALL be shown separately.

#### Scenario: Overview of a class

- **WHEN** a teacher opens the overview of `WMC 4BHIF 2026/27` for WS
- **THEN** every student on the roster appears once with their WS values

### Requirement: A student sees their own results live, and only their own

A student SHALL be able to see, for each of their courses, their own entries, category fractions and effective grade, except for the entries and categories of a category weighted 0 % (`gradebook-sheet`), and except for a column of a test, a short test or a homework that is not released, an offline test's column included (`gradebook-sheet`, `offline-test`). Each entry SHALL show the note a teacher set in its cell, where there is one, and a column holding only a note for the student SHALL be shown as defined by `gradebook-sheet`. Notes of a category weighted 0 % SHALL be hidden with its entries, and so SHALL the notes in a column that is not released. The category fractions, the proposal and the year grade the student sees SHALL be computed without the results of a column that is not released. A project's `+`/`−` marks SHALL be shown under their project, marked as not counting. The entry of an online test SHALL link to the review of the attempt once that review is open to the student (`exam-attempt-review`). While no override exists the student SHALL see the proposal. Once one exists, the student SHALL see the override and SHALL NOT see the proposal. The feedback of a semester SHALL be shown under that semester's grade where there is one, whether or not an override exists. The private note SHALL NOT be part of any answer a student receives (see "A semester holds a private note and feedback"). A student SHALL NOT be able to see any other student's data by any request, their notes included.

#### Scenario: Override appears

- **WHEN** a teacher sets an override for a student's semester
- **THEN** that student's page shows the override grade the next time it is loaded, and no longer shows the proposal

#### Scenario: Asking for someone else

- **WHEN** a student requests the results of another student through the module API
- **THEN** the request is refused

#### Scenario: A project with its marks

- **WHEN** a student has the end grade 2 and the marks `+`, `+`, `−` in the project `Webshop`
- **THEN** their results show `Webshop` with the grade 2, and below it the three marks with their dates, marked as for the record only

#### Scenario: A note appears

- **WHEN** a teacher sets a note in a student's cell of the presentation column `Referat Git`
- **THEN** that student's page shows the note beside the presentation's grade the next time it is loaded

#### Scenario: A note in a hidden category

- **WHEN** a student has a note in a homework column and the course's homework weight is set to 0 %
- **THEN** the student's page shows neither the homework column nor its note, and shows both again once the weight is above 0 %

#### Scenario: An online test to look back at

- **WHEN** the sitting of a student's online test `HTTP caching` is over
- **THEN** the student's row of `HTTP caching` links to the review of their attempt

#### Scenario: An offline test not released yet

- **WHEN** a student has the result 5 and a note in the column of the offline test `POS Langtest 1`, which is not released, and a 2 in every other test
- **THEN** their page shows neither `POS Langtest 1` nor the note, and their proposal is computed from the other tests alone
- **AND** the teacher's sheet shows the 5 and counts it in that student's proposal

#### Scenario: The same test once released

- **WHEN** the teacher releases `POS Langtest 1`
- **THEN** that student's page shows the 5 with its note the next time it is loaded, and their proposal counts it

#### Scenario: A homework not released yet

- **WHEN** a student has the grade 4 and a note in the homework column `Greeting service`, which is not released
- **THEN** their page shows neither `Greeting service` nor the note, and their proposal is computed without it
- **AND** once the teacher releases `Greeting service`, the student's page shows the 4 with its note the next time it is loaded, and their proposal counts it

#### Scenario: Participation is shown at once

- **WHEN** a teacher types a `+` into a participation column for a student
- **THEN** that student's page shows it the next time it is loaded, without a release

#### Scenario: Feedback appears, the private note does not

- **WHEN** a teacher sets, for a student's winter semester, the feedback "Gut gemacht, weiter so" and the private note "Parents called on 3 Dec"
- **THEN** that student's page shows "Gut gemacht, weiter so" under their winter grade the next time it is loaded, and no request the student can make answers "Parents called on 3 Dec"

### Requirement: The grading scale shows the grade colours

The grading scale's table SHALL colour its rows with the grade colours of the gradebook (`gradebook-sheet`): the row of grade 1 light green, of 2 dark green, of 3 yellow, of 4 orange and of 5 red. The scale thereby shows which grades the colours stand for wherever else they appear. The colours SHALL NOT depend on the thresholds entered.

#### Scenario: The scale's rows

- **WHEN** a teacher opens the grading scale
- **THEN** the rows for 1 to 5 are light green, dark green, yellow, orange and red

### Requirement: A teacher sees the notes on a student's page

A teacher's page of one student in a course SHALL show, beside each result, the note of its cell, and SHALL list the columns in which the student has a note but no result, with the note and no result. The page SHALL show the notes as text; they are written in the sheet.

#### Scenario: Going through the class

- **WHEN** a teacher opens the page of a student who has the note "You forgot GreetingService.java (-1)" in the homework column `Greeting service`
- **THEN** the page shows that note beside the student's result in `Greeting service`

### Requirement: Each course has its own grading scale

Each course SHALL hold its own grading scale, given as thresholds in percent, and every grade of that course (column results, paper-test results, the live view, the grade shown after submission, semester proposals, band midpoints of grade results and overrides) SHALL be computed on that course's scale. A new course SHALL start with the thresholds 88 → 1, 75 → 2, 63 → 3, 50 → 4, below → 5. A course copied into the next school year SHALL take the scale of the course it was copied from. A result exactly on a threshold SHALL receive the better grade. A teacher who sees the course SHALL be able to change its thresholds; a change SHALL apply to that course's grades from then on and SHALL NOT change the grades of any other course. A course of another class SHALL be answered as one that does not exist.

#### Scenario: On the threshold

- **WHEN** a student's fraction is exactly 0.75 and the course's scale is 88/75/63/50
- **THEN** the scale maps it to grade 2

#### Scenario: Just below

- **WHEN** a student's fraction is 0.7499 and the course's scale is 88/75/63/50
- **THEN** the scale maps it to grade 3

#### Scenario: Changing one course leaves the other alone

- **WHEN** a teacher sets the scale of course A to 87/74/62/50 and a student has 0.745 in both course A and course B
- **THEN** the student has grade 2 in course A and grade 3 in course B

#### Scenario: Upgrade keeps every grade

- **WHEN** an instance whose global scale was 85/70/60/50 is upgraded
- **THEN** every existing course has the scale 85/70/60/50, and no grade changes

#### Scenario: The next school year

- **WHEN** a course with the scale 87/74/62/50 is copied into a class of the next school year
- **THEN** the copy has the scale 87/74/62/50

#### Scenario: The scale page names its course

- **WHEN** a teacher opens the grading scale from a course's sheet
- **THEN** the page names the course and saving changes only that course's scale
