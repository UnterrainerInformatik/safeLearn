## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: An override replaces the proposal without erasing it

A teacher SHALL be able to set an override grade for a student's semester. The proposal SHALL continue to be computed and shown to teachers beside the override. Removing the override SHALL make the proposal the effective grade again. The reason for an override SHALL be written in the semester's private note or feedback ("A semester holds a private note and feedback").

#### Scenario: Override set

- **WHEN** the proposal is 3 and a teacher sets an override of 2 and the private note "strong oral exam"
- **THEN** the effective grade is 2, and teachers see proposal 3, override 2 and the private note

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
