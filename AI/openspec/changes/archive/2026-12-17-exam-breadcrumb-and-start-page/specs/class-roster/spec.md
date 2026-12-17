## ADDED Requirements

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
