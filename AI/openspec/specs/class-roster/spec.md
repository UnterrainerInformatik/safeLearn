# class-roster Specification

## Purpose
Defines school years, the classes that belong to them, who actually attends a class, and the courses (class × subject × school year) that tests and grades are kept in.

## Requirements

### Requirement: A school year holds classes and has one current year

The module SHALL keep school years (e.g. `2026/27`), each with a start date, the date the second semester begins, and an end date. The two semesters are the winter semester (WS) and the summer semester (SS). Exactly one school year SHALL be current at a time. Classes, rosters and courses SHALL belong to one school year. A teacher SHALL be able to create the next school year in advance.

#### Scenario: Two years exist

- **WHEN** both `2026/27` and `2027/28` exist and `2026/27` is current
- **THEN** course lists and student pages show `2026/27` unless another year is chosen explicitly

### Requirement: A roster is chosen from the class's directory unit, not copied from it

Only a session acting as an admin SHALL create a class. When it creates a class for a school year, the module SHALL offer every member of the class's directory unit (its LDAP OU, as held by the directory service) as a checklist, with nobody ticked in advance, and SHALL offer the directory's teachers to enter in the class (`class-teachers`). Only the ticked people SHALL become the class's roster. The directory SHALL NOT change a roster afterwards on its own. A session acting as a teacher but not as an admin SHALL receive `403` from the route that creates a class.

#### Scenario: A 5th-year class with former students

- **WHEN** an admin creates `5AHIF` and the directory unit holds 70 members, of whom 25 attend this year
- **THEN** the checklist shows all 70, the admin ticks 25, and the roster holds exactly those 25

#### Scenario: The directory changes later

- **WHEN** a student is added to the class's directory unit after the roster was created
- **THEN** the roster is unchanged until a teacher of the class adds that student

#### Scenario: A teacher tries to create a class

- **WHEN** a session acting as a teacher but not as an admin calls the route that creates a class
- **THEN** the answer is `403` and no class is created

### Requirement: A roster can be maintained during the year

A teacher entered in a class, or an admin, SHALL be able to add a student to the class's roster (from the class's directory unit or from the whole directory) and to remove one. Removing a student SHALL keep the grades and attempts already recorded for them in that class's courses, marked as belonging to a student who has left the roster. Removing a student SHALL take effect at once and SHALL be offered to be undone (`exam-ui-conventions`). Undoing SHALL put the student back as they were: on the roster since the same day, and a participant of the same sittings ahead, a retake included.

#### Scenario: A student changes class mid-year

- **WHEN** a teacher entered in `3AHIF` and `3BHIF` removes a student from `3AHIF` and adds them to `3BHIF`
- **THEN** their grades in `3AHIF`'s courses remain visible to the teachers of `3AHIF`, marked as left
- **AND** they appear in `3BHIF`'s courses from then on

#### Scenario: A teacher of another class

- **WHEN** a teacher not entered in `3AHIF` tries to add a student to its roster
- **THEN** the answer is `404` and the roster is unchanged

#### Scenario: Removed by mistake

- **WHEN** a teacher removes a student who is a participant of a make-up ahead as a retake, and chooses Undo
- **THEN** the student is on the roster with the same joining date and is a participant of that make-up again

### Requirement: A course is a class, a subject and a school year with its own language and config sheet

A course SHALL be identified by class, subject and school year. It SHALL have a language (`de` or `en`) that decides in which language its tests are presented, and a config sheet holding the weights of the gradebook categories. A course SHALL have no owner: every teacher entered in its class, and every admin, SHALL be able to see and edit it, and nobody else (`class-teachers`).

#### Scenario: Creating a course

- **WHEN** a teacher entered in `4BHIF` creates the course `WMC` for `4BHIF` in `2026/27` with language `en`
- **THEN** the course exists once, any second attempt to create the same triple is refused, and every teacher entered in `4BHIF` sees it

#### Scenario: A teacher of another class

- **WHEN** a teacher not entered in `4BHIF` looks for the course `WMC` of `4BHIF`
- **THEN** it appears in none of their lists, and its pages are answered as paths with nothing behind them

#### Scenario: One set of weights per course

- **WHEN** a teacher sets the weights on a course's config sheet
- **THEN** they apply to every student of the course and every semester of it
- **AND** changing them later recalculates every proposal of that course, and overrides stay untouched

### Requirement: A class's page shows its courses first

A class's page SHALL be laid out in this order:

1. The class's name as its heading, with the school year, the teachers entered in it and the button to its seating plan on one line below.
2. Its courses as cards, each naming subject and language, and how many tests it holds or that it holds none yet. Each card SHALL carry the links **Gradebook** and **Tests**. The button that creates a course (`exam-navigation`) stands at the cards' heading.
3. Its roster.
4. Adding students.

An admin's way to enter and remove teachers SHALL follow the teachers' line and SHALL be folded until opened.

#### Scenario: Into a course's gradebook

- **WHEN** a teacher opens the page of `4AHIF`, which has 22 students and the courses `WMC` and `POS`
- **THEN** both course cards are above the first student, and Gradebook on `WMC` opens the gradebook of `WMC 4AHIF`

#### Scenario: A class without courses

- **WHEN** a teacher opens the page of a class without courses
- **THEN** the place of the cards says that the class has no course yet and offers to create one

### Requirement: The roster reads quietly

The roster SHALL list each attending student with name and username. A student who joined after the school year began SHALL show the date they joined. For the others no date SHALL be shown. The control that takes a student off the roster SHALL be drawn without colour and SHALL turn red only while it has the pointer or the focus. It SHALL keep its accessible name, which names the student. Above 1024 px the roster SHALL be shown in two columns.

#### Scenario: A student from the start

- **WHEN** a student was put on the roster of `4AHIF 2026/27` before the year began
- **THEN** their row shows no date

#### Scenario: A late joiner

- **WHEN** a student joined `4AHIF` on 12 January 2027
- **THEN** their row shows that they are there since 12 January 2027

#### Scenario: Pointing at Remove

- **WHEN** a teacher moves the pointer onto a student's remove control
- **THEN** the control turns red, and is drawn without colour again once the pointer leaves

### Requirement: The directory search always answers

On a class's page, the directory search SHALL run when its button is pressed and when Enter is pressed in its field. Every search SHALL end in a visible answer below the field: the people found who are not on the roster yet, or a line that says nobody was found. When everyone found is already on the roster, the line SHALL say so. While the directory is not ready, the answer SHALL be the directory's notice.

#### Scenario: Enter in the search field

- **WHEN** a teacher types `huber` into the directory search and presses Enter
- **THEN** the matches are listed below the field, each with a button to add them

#### Scenario: Nobody found

- **WHEN** a teacher searches for a name the directory does not hold
- **THEN** a line below the field says that nobody was found

#### Scenario: Everyone already there

- **WHEN** a teacher searches for `huber` and the only match is already on the roster
- **THEN** a line below the field says that everyone found is already on the roster
