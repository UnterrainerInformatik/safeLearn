# gradebook Specification

## Purpose
Defines how a course's results are recorded, how a semester grade is proposed from them, how a teacher overrides that proposal, and what teachers and students see of it.

## Requirements

### Requirement: Results are stored as fractions between 0 and 1

Every result the gradebook holds — an online test, a manually entered test, a participation grade, a homework, a presentation, a project's end grade — SHALL be computed as a fraction from 0 to 1. Points SHALL be derived from fractions for display and never stored in their place. A result entered as a grade - a participation result, a presentation or a project's end grade - SHALL keep the grade as entered, and its own fraction SHALL be the grade curve at that grade on the grading scale as it is now: 100 % for a 1, the middle of the grade's band for a 2, a 3, a 4 and a 5. A change of the scale SHALL therefore move the fraction of every grade result with it. Every online test SHALL count the same, whatever its number of questions.

#### Scenario: Tests of different length

- **WHEN** a student scores 3 of 4 in one online test and 9 of 12 in another
- **THEN** both count as 0.75 and weigh equally in the online-test category

#### Scenario: A presentation graded 2

- **WHEN** the scale is 88/75/63/50 and a student's presentation is graded 2
- **THEN** the result counts as 0.815, the middle of 75 % and 88 %, and is shown as the grade 2

#### Scenario: A participation check graded 1

- **WHEN** the scale is 88/75/63/50 and a student's participation check is graded 1
- **THEN** the result counts as 1.00 and is shown as the grade 1

#### Scenario: A participation check graded 5

- **WHEN** the scale is 88/75/63/50 and a student's participation check is graded 5
- **THEN** the result counts as 0.25, the middle of 0 % and 50 %, and is shown as the grade 5

#### Scenario: The scale changes under a grade

- **WHEN** a presentation is graded 2 and a teacher moves grade 2's threshold from 75 % to 77 %
- **THEN** the result counts as 0.825 from then on, and is still shown as the grade 2

### Requirement: Teachers enter manual results per student

A teacher SHALL be able to record, for a student of a course, a manual result of the kind `test`, `shorttest`, `plusminus`, `homework`, `presentation`, `project`, `projectmark`, or of one of the two kinds of exam, a determination exam or an exam on request. A manual result SHALL be a result in one of the course's columns (`gradebook-sheet`): the column carries the kind, the name, the date and, for a test, a short test or a homework, an optional maximum, and a student has at most one result per column. A `test`, `shorttest` or `homework` result SHALL take its value as points out of the column's maximum, converted to a fraction, or as a percentage where the column has no maximum. A `plusminus` (participation), `presentation` or `project` result, and an exam's, SHALL be a whole grade from 1 to 5. A `projectmark` result SHALL be either `+` (1) or `−` (0). A participation result MAY be given as one of the shortcuts `+`, `o` or `−` (also typed as `-`), which SHALL be recorded as the grade 1, 3 or 5 respectively; it is stored and shown as that grade, not as the shortcut. Results and columns SHALL be editable and deletable by any teacher.

#### Scenario: A participation mark

- **WHEN** a teacher records the grade 2 for a student in a participation column dated 2026-11-03
- **THEN** the student's participation category contains a result on that date, shown as the grade 2 and worth the middle of grade 2's band

#### Scenario: Shortcuts for a participation grade

- **WHEN** a teacher records `+`, `o` and `-` for three students in a participation column
- **THEN** the three results are the grades 1, 3 and 5, shown as 1, 3 and 5, and count like those grades typed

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

For each student of a course and each semester, the gradebook SHALL compute one fraction per category (online tests, manual tests, short tests, presentations, projects, participation, homework), then the mean of those category fractions weighted by the course's config sheet, and SHALL map the result through the grading scale. The fraction of the online-test, manual-test, short-test and homework categories SHALL be the mean of the category's entries weighted by their columns' weights. The fraction of the presentations, projects and participation categories, whose entries are grades, SHALL be the mean of the category's grades weighted by their columns' weights, turned into a fraction on the grade curve; such a category's grade SHALL therefore be its mean grade rounded to a whole grade, a mean ending in .5 giving the better grade. An exam column SHALL add to or replace the categories it covers, as "An exam counts in the categories it covers" defines. The projects category SHALL take only the projects' end grades as its entries; a project's `+`/`−` marks SHALL count in no category. A column's weight SHALL be a whole percentage from 0 to 200 and SHALL be 100 % unless a teacher changes it, for an online test's column as for every other. A category whose entries all weigh 0 % SHALL count as a category without entries. A category without entries, and a category weighted 0 %, SHALL be left out and the remaining weights SHALL be renormalized. A student without any entry that counts SHALL have no proposal. The winter-semester proposal SHALL use the entries dated in the winter semester. The summer-semester proposal is the grade for the whole year; how it combines the winter semester's result with the summer semester's own entries is defined by `year-grade`.

#### Scenario: All categories present

- **WHEN** the weights are 40/30/0/0/0/15/15 and the fractions of online tests, manual tests, participation and homework are 0.80, 0.70, 0.90, 1.00
- **THEN** the weighted mean is 0.815 and the proposal is grade 2

#### Scenario: A category is empty

- **WHEN** the weights are 40/30/0/0/0/15/15 and the student has no short-test and no homework entry
- **THEN** the proposal is computed from the other three categories with their weights scaled to sum to 100 %

#### Scenario: Two presentations

- **WHEN** the scale is 88/75/63/50, the weights give presentations 100 %, and a student's two presentations are graded 1 and 3
- **THEN** the mean grade is 2.0, the presentations category is 0.815 and the proposal is grade 2

#### Scenario: Only ones

- **WHEN** the scale is 88/75/63/50 and a student's participation grades are 1, 1 and 1
- **THEN** the participation category is 1.00, and it pulls no other category's result down

#### Scenario: A one and a two

- **WHEN** the scale is 88/75/63/50 and a student's participation grades are 1 and 2
- **THEN** the mean grade is 1.5, the participation category is 0.88 and its grade is 1

#### Scenario: A five among better grades

- **WHEN** the scale is 88/75/63/50 and a student's participation grades are 3 and 5
- **THEN** the mean grade is 4.0, the participation category is 0.565 and its grade is 4, not 5

#### Scenario: A four and a five

- **WHEN** the scale is 88/75/63/50 and a student's participation grades are 4 and 5
- **THEN** the mean grade is 4.5, the participation category is 0.50 and its grade is 4

#### Scenario: Grades in columns of different weight

- **WHEN** the scale is 88/75/63/50 and a student has the grade 1 in a participation column weighing 100 % and the grade 3 in one weighing 50 %
- **THEN** the mean grade is (1 × 100 + 3 × 50) / 150 = 1.667, the participation category is 0.858 and its grade is 2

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
- **THEN** every category fraction and every proposal is the same as with the plain mean, of the entries or, in a category of grades, of the grades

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

Each course SHALL hold its own grading scale, given as thresholds in percent, and every grade of that course (column results, paper-test results, the live view, the grade shown after submission, semester proposals, the grade curve of grade results and of categories of grades, and the band midpoints of overrides) SHALL be computed on that course's scale. A new course SHALL start with the thresholds 88 → 1, 75 → 2, 63 → 3, 50 → 4, below → 5. A course copied into the next school year SHALL take the scale of the course it was copied from. A result exactly on a threshold SHALL receive the better grade. A teacher who sees the course SHALL be able to change its thresholds; a change SHALL apply to that course's grades from then on and SHALL NOT change the grades of any other course. A course of another class SHALL be answered as one that does not exist.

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

### Requirement: A mean grade becomes a fraction on the grade curve

The gradebook SHALL turn a grade from 1 to 5, whole or a mean of grades, into a fraction on one curve per course, taken from the course's grading scale as it is now. The curve SHALL pass through these points and SHALL be linear between neighbouring ones: the grade 1.0 at 100 %, 1.5 at the threshold of the grade 1, 2.5 at the threshold of the grade 2, 3.5 at the threshold of the grade 3, 4.5 at the threshold of the grade 4, and 5.0 at half the threshold of the grade 4, the middle of the 5's band. A mean grade ending in .5 SHALL therefore lie exactly on a threshold and receive the better grade, as every result on a threshold does. A change of the scale SHALL move the curve with it.

#### Scenario: The points of the curve

- **WHEN** the scale is 88/75/63/50
- **THEN** the mean grades 1.0, 1.5, 2.5, 3.5, 4.5 and 5.0 count as 1.00, 0.88, 0.75, 0.63, 0.50 and 0.25

#### Scenario: Between two points

- **WHEN** the scale is 88/75/63/50 and a mean grade is 1.25
- **THEN** it counts as 0.94, halfway between 1.00 and 0.88

#### Scenario: A whole grade

- **WHEN** the scale is 88/75/63/50
- **THEN** the grades 2, 3 and 4 count as 0.815, 0.69 and 0.565, the middles of their bands

#### Scenario: A half grade gets the better grade

- **WHEN** the scale is 88/75/63/50 and a mean grade is 3.5
- **THEN** it counts as 0.63 and the scale grades it 3

#### Scenario: Another scale

- **WHEN** the scale is 90/80/65/50 and a mean grade is 2.0
- **THEN** it counts as 0.85, halfway between 0.90 and 0.80

### Requirement: An exam counts in the categories it covers

A course SHALL be able to hold exam columns of three kinds, a determination exam, an exam on request and an oral exam required by the teacher, whatever its category weights. An exam result SHALL be a whole grade from 1 to 5. An exam column SHALL belong to no category. It SHALL carry the list of categories it covers, at least one, and a mode, **counts with** or **replaces**. A new exam column of any kind SHALL cover all seven categories and SHALL count with. A single student's result in an exam column SHALL be able to carry a list of covered categories and a mode of its own, which SHALL apply to that student in place of the column's; a result without its own SHALL follow the column's, also when the column's change later. A teacher SHALL be able to change the column's list and mode and a result's own at any time, to give a result its own and to take them away again, and every proposal SHALL follow at once. Wherever this requirement speaks of what an exam covers and of its mode, it means the ones that apply to the student in question.

An exam SHALL touch only the students who have a result in it, in the semester its date falls in, and only the covered categories the course uses (weighted above 0 %):

- **Counts with:** the exam's grade SHALL be one more entry of each covered category, with the exam column's weight. In a category of grades it SHALL join the mean of the grades; in every other category it SHALL be an entry worth the grade curve at the exam's grade.
- **Replaces:** each covered category SHALL be, for that student, the grade curve at the exam's grade - with several replacing exams covering the category, at the mean of their grades weighted by their columns' weights. The student's other entries in that category, exams that count with included, SHALL stay stored and shown and SHALL NOT count.

A covered category in which the student has no other entry SHALL count as a category with entries. An exam column weighing 0 % SHALL count nowhere. An exam's result SHALL reach its student as soon as it is saved, like a presentation's, and the student's own results SHALL show it with its column's name, date and grade.

#### Scenario: Nothing but a determination exam

- **WHEN** the scale is 88/75/63/50, a student has no result in the winter semester, and a determination exam dated in it, left as it was created, is graded 3 for them
- **THEN** the exam is the only entry of every category the course uses, each is 0.69 for them, and their winter proposal is 0.69, grade 3

#### Scenario: A determination exam over poor results

- **WHEN** a student has 0.40 in manual tests and 0.30 in homework, and a determination exam set to replace every category is graded 4 for them
- **THEN** their proposal is 0.565, grade 4, and the two earlier results are still shown

#### Scenario: Replacing one category

- **WHEN** the weights give manual tests 60 % and homework 40 %, a student has 0.40 in manual tests and 0.90 in homework, and an exam replacing manual tests alone is graded 2 for them
- **THEN** their manual-test category is 0.815, their homework category 0.90, and their proposal 0.6 × 0.815 + 0.4 × 0.90 = 0.849, grade 2

#### Scenario: An exam on request counts with the tests

- **WHEN** a student has 0.60 in one manual-test column, and an exam on request that counts with manual tests alone is graded 2 for them, both columns weighing 100 %
- **THEN** their manual-test category is (0.60 + 0.815) / 2 = 0.7075

#### Scenario: An exam on request counts with participation

- **WHEN** a student's participation grades are 2 and 3, and an exam on request that counts with participation is graded 1 for them, every column weighing 100 %
- **THEN** their participation category is the grade curve at the mean grade 2.0, which is 0.815

#### Scenario: Two replacing exams

- **WHEN** two exams replacing every category are graded 3 and 5 for a student in one semester, both weighing 100 %
- **THEN** every category is the grade curve at 4.0 for them, 0.565, and their proposal is grade 4

#### Scenario: One exam, different categories per student

- **WHEN** an exam column replaces every category, student A's result in it is set to replace manual tests and short tests alone, and student B's to replace short tests, participation and homework alone
- **THEN** for A only manual tests and short tests are the exam's grade, for B only short tests, participation and homework, and each one's other categories are computed from their own entries

#### Scenario: A result follows its column

- **WHEN** a student's result in an exam column has no list of its own, and a teacher narrows the column's list to manual tests
- **THEN** the exam covers only manual tests for that student from then on, while a classmate's result with a list of its own is unchanged

#### Scenario: Back to the column's

- **WHEN** a teacher takes a result's own list and mode away
- **THEN** the exam covers for that student what the column says

#### Scenario: The classmates

- **WHEN** an exam column holds a grade for one student of a class
- **THEN** every other student's categories and proposal are the same as without that column

#### Scenario: A category the course does not use

- **WHEN** a course weighs presentations 0 % and an exam covers every category
- **THEN** presentations stay out of every proposal, with and without the exam

#### Scenario: Changing the mode

- **WHEN** a teacher changes an exam on request from counting with to replacing
- **THEN** the proposals of the students graded in it are recomputed the next time any page shows them, and no result is changed

#### Scenario: An oral exam required by the teacher

- **WHEN** a student has 0.60 in one manual-test column, and an oral exam required by the teacher that counts with manual tests alone is graded 4 for them, both columns weighing 100 %
- **THEN** their manual-test category is (0.60 + 0.565) / 2 = 0.5825, as it would be with an exam on request
