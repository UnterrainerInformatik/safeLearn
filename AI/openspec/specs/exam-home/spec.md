# exam-home Specification

## Purpose
The exam module's start page for a teacher. It shows what needs the teacher now and this week, leads in one click to each of their own courses, and keeps the school year's administration below that.

## Requirements

### Requirement: The start page shows what is due now and this week

The module's start page `/exam/`, for the current school year, SHALL begin with a section "Now and this week" that lists, for the courses of the classes the session sees (`class-teachers`):

- every sitting that is running, with its test, class and course, the time it ends at the latest, and how many participants are writing, have submitted and are flagged. Each entry SHALL link to the sitting's live view and to its class screen.
- every sitting scheduled from now to the end of the seventh day ahead, earliest first, with its date and time, test, class and course, and a link to the test's page.
- for each course, the columns that hold at least one result and are not released (`column-grade-release`), as one entry that gives their number and the number of results the students do not see yet. It SHALL link to the course's gradebook.

Running sittings SHALL come first, then the scheduled ones, then the unreleased columns. When none of them exists, the section SHALL say that nothing is due this week, in one line.

#### Scenario: A test is running

- **WHEN** a teacher of `4AHIF` opens `/exam/` while a sitting of `WMC 4AHIF` runs, with 10 writing, 5 submitted and 3 flagged
- **THEN** the first entry names that test, `4AHIF` and `WMC`, the numbers 10, 5 and 3, and its end time, and one click on it opens the live view

#### Scenario: A sitting on Monday

- **WHEN** it is Thursday and a sitting of `WMC 4AHIF` is scheduled for Monday 09:00
- **THEN** the section lists it with Monday's date and time and a link to the test's page

#### Scenario: Unreleased results

- **WHEN** two test columns of `WMC 4AHIF` hold 28 results together and are not released
- **THEN** the section holds one entry for `4AHIF · WMC` that names 2 columns and 28 results and links to the gradebook

#### Scenario: Another teacher's class

- **WHEN** a sitting of `3BHIF` runs and the teacher is not entered in `3BHIF`
- **THEN** the section does not list it

#### Scenario: A quiet week

- **WHEN** nothing runs, nothing is scheduled in the next seven days and every column with results is released
- **THEN** the section is one line that says nothing is due this week

### Requirement: The start page lists the teacher's own courses as cards

Below "Now and this week", the start page SHALL list, as one card each, the courses of the school year shown in the classes the session is entered in, ordered by class and subject. A card SHALL name class and subject, how many students attend, and how many tests and projects the course holds, or that it holds no test yet. It SHALL carry the links **Gradebook** and **Tests**. A session acting as an admin SHALL see the cards of the classes it is entered in. When there is none, the start page SHALL say so and point to the classes of the year below.

#### Scenario: Into the gradebook in one click

- **WHEN** a teacher entered in `4AHIF`, which has `WMC` and `POS`, opens `/exam/`
- **THEN** it shows the cards `4AHIF · WMC` and `4AHIF · POS`, and Gradebook on the first opens the gradebook of `WMC 4AHIF`

#### Scenario: A course without tests

- **WHEN** `POS 4AHIF` holds no test
- **THEN** its card says that it holds no test yet and still offers Gradebook and Tests

#### Scenario: An admin entered in no class

- **WHEN** an admin entered in no class opens `/exam/`
- **THEN** the page shows no course card, says so, and the classes of the year are listed below

### Requirement: The school year's administration is below the courses

Below the course cards the start page SHALL carry the school year's administration, under a heading that names the year and its dates:

- the table of its classes,
- making it current,
- renaming and deleting it,
- the classes proposed for the next year,
- closing it,
- the removal of leavers' records.

Each part SHALL keep the conditions and refusals it has today. On the current school year the administration SHALL be folded until the teacher opens it. Whether it is open SHALL be remembered per user, as the module's help is. When a school year other than the current one is shown, which happens after choosing it in the bar, the page SHALL show no "Now and this week" section, the course cards of that year, and its administration open.

#### Scenario: Folded on the current year

- **WHEN** a teacher opens `/exam/` for the first time
- **THEN** the administration of `2026/27` is folded below the course cards, and opening it shows the table of classes

#### Scenario: Another year

- **WHEN** a teacher chooses `2025/26` in the bar
- **THEN** the page shows the course cards of `2025/26` and its administration open, and no "Now and this week"

#### Scenario: Retention

- **WHEN** leavers' records are past the retention period on the current year
- **THEN** their removal is offered inside the administration, as before, and not above the course cards
