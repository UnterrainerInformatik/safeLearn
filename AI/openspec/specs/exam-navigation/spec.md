# exam-navigation Specification

## Purpose
Defines how a teacher moves between the exam module's school years, classes, courses and gradebooks, and where new ones are created: one bar on every module page, chosen from left to right.

## Requirements

### Requirement: Every teacher page of the module carries the module's bar

Every page of the module that only a session acting as a teacher can open SHALL carry a bar directly under the instance's top bar. From left to right the bar SHALL hold four positions: school year, class, course and gradebook. The bar SHALL be part of the page as it is first shown, not a separate page. The page of a student's own results, which every session can open, SHALL NOT carry it, and neither SHALL an element embedded in a content page.

#### Scenario: A teacher opens a course's gradebook

- **WHEN** a teacher opens the gradebook of `WMC 4BHIF 2026/27`
- **THEN** the bar shows `2026/27`, `4BHIF`, `WMC` and the gradebook's semester, from left to right

#### Scenario: A student opens their results

- **WHEN** a student opens their own results
- **THEN** the page carries no module bar

### Requirement: Each position is a choice that depends on the positions to its left

Each position SHALL offer, as a dropdown, the choices that exist under what is chosen to its left and that the session sees (`class-teachers`): every school year; the classes of the chosen year; the courses of the chosen class; and the gradebook's semesters (winter semester, whole year) of the chosen course. Choosing a value SHALL open the page for that choice. Changing the year or the class SHALL keep the positions to its right where the new choice has their match - the class of the same name, the course of the same subject (both regardless of capitalization) - and SHALL then open the page shown before for the kept record, a gradebook in the same semester; positions without a match SHALL be cleared. A position with nothing chosen to its left SHALL be shown but offer no choice. The current school year SHALL be chosen when nothing else is.

#### Scenario: Switching class

- **WHEN** a teacher looks at the winter-semester gradebook of `WMC 5CHIF` and chooses `4BHIF` in the class position, and `4BHIF` has a course `WMC`
- **THEN** the winter-semester gradebook of `WMC 4BHIF` opens

#### Scenario: Switching to a class without the subject

- **WHEN** a teacher looks at the gradebook of `WMC 4BHIF` and chooses `4AHIF` in the class position, and `4AHIF` has no course `WMC`
- **THEN** the class page of `4AHIF` opens, and the course position offers the courses of `4AHIF` with none chosen

#### Scenario: Switching year

- **WHEN** a teacher chooses `2027/28` in the school-year position
- **THEN** the class position offers only the classes of `2027/28` that the teacher sees

#### Scenario: Classes the teacher is not entered in

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` opens the class position of `2026/27`, which has twelve classes
- **THEN** it offers `4BHIF` and `5CHIF` and nothing else

### Requirement: Each position links to its overview

Each position SHALL link to the overview table of what it names: the school year to the list of its classes, the class to its roster and courses, the course to its config sheet, and the gradebook to the course's sheet for the chosen semester.

#### Scenario: Back to the class

- **WHEN** a teacher on a course's gradebook follows the class position's link
- **THEN** the class's page opens with its roster and courses

### Requirement: New records are created from the bar, left to right

Each of the first three positions SHALL offer to create a new one of its kind: a new school year at any time, a new class in the chosen school year, and a new course in the chosen class. A position SHALL offer this only when every position to its left has a value. The class position SHALL offer it only to a session acting as an admin. Creating SHALL use the same rules and refusals as before (a duplicate class or course is refused), and the new record SHALL be chosen in the bar afterwards.

#### Scenario: A new course

- **WHEN** `2026/27` and `4BHIF` are chosen and a teacher entered in `4BHIF` creates the course `NVS`
- **THEN** the course exists, the bar shows `NVS` in the course position, and its config sheet is open

#### Scenario: No class chosen

- **WHEN** a school year is chosen but no class
- **THEN** the course position offers no way to create a course

#### Scenario: A teacher who is no admin

- **WHEN** a session acting as a teacher but not as an admin has a school year chosen
- **THEN** the class position offers no way to create a class

### Requirement: The bar's creation dialogs keep their actions in view

Every dialog the bar opens to create a school year, a class or a course SHALL have a heading at the top, its content in the middle, and an action row at the bottom. The action row SHALL hold the button that creates the record, the button that closes the dialog without creating anything, and the line that reports an error from creating. The dialog SHALL never be taller than the window. Whatever the content's length, the heading and the action row SHALL stay inside the window, and only the content in the middle SHALL scroll when it does not fit. A date field's calendar in the new school year's dialog SHALL stay fully visible when it opens, also where it reaches past the dialog's edge.

#### Scenario: A long class in a low window

- **WHEN** an admin opens the new class dialog in a window 600 pixels high, lets it show the directory's members of a class with 30 or more students, and the teacher list is shown below
- **THEN** the create button and the cancel button are both inside the window without scrolling, and the content between heading and action row can be scrolled to its last teacher

#### Scenario: Cancel always reachable

- **WHEN** the new class dialog's content is taller than the window
- **THEN** activating the cancel button closes the dialog without creating a class

#### Scenario: A refusal is visible

- **WHEN** the content of the new class dialog is scrolled to its top and creating is refused because the class already exists
- **THEN** the refusal appears in the action row, inside the window

#### Scenario: The calendar of a new school year

- **WHEN** a teacher opens the new school year dialog and opens the calendar of its last date field
- **THEN** the calendar is shown in full and is not cut off by the dialog's edge

### Requirement: The bar follows the student-view downgrade

The bar SHALL be shown only to a session acting as a teacher, and every action it offers SHALL be decided on the server as before. A teacher in student view SHALL see no bar, because no teacher page is shown to them.

#### Scenario: A teacher in student view

- **WHEN** a teacher in student view opens a module page
- **THEN** no bar is shown and no request for the bar's choices is made

### Requirement: The bar leads to the question pool and the tests

After the four positions, a little apart from them and not at the bar's right end, the bar SHALL carry two buttons: **Question pool** and **Tests**. Question pool SHALL open the question browser at any time. Tests SHALL open the test list of the chosen course, which holds its online and offline tests; with no course chosen it SHALL open the tests of every course of the chosen school year, grouped by class and course. The button and the title of the page it opens SHALL name tests without restricting them to online tests. Both buttons SHALL keep what is chosen in the bar, so that the bar on the page they open shows the same school year, class and course. The button of the page being shown SHALL be marked as the current one.

#### Scenario: From the gradebook to the pool

- **WHEN** a teacher on the gradebook of `WMC 4BHIF 2026/27` uses Question pool
- **THEN** the question browser opens, and its bar still shows `2026/27`, `4BHIF` and `WMC`

#### Scenario: Tests without a course

- **WHEN** a teacher with only `2026/27` chosen uses Tests
- **THEN** the tests of every course of `2026/27` are listed, grouped by class and course

#### Scenario: The button's name

- **WHEN** a teacher with German as their language opens the gradebook
- **THEN** the bar's button reads `Tests`, not `Online-Tests`, and the page it opens is titled `Tests`

#### Scenario: A teacher in student view

- **WHEN** a teacher in student view opens any module page
- **THEN** neither button is shown, as no bar is shown

### Requirement: A student reaches their own tests and results from every page

While the module is active, the instance's top bar SHALL carry, on every page, one **Exams** button for a session not acting as a teacher. It SHALL open the student's own page `/exam/my`, which shows the open tests, online and offline, above the student's results, and between them the running projects of the student's courses (`project-handout`) under a heading of their own, each with its name, its due date and a link to the student's handout, under a heading that names tests without restricting them to online tests. The button SHALL be marked (violet) while a test is open for the session, and SHALL NOT be marked for a running project alone, and the page SHALL keep that mark current while it is visible. The former addresses `/exam/my/tests` and `/exam/results` SHALL redirect to `/exam/my`. A teacher in student view SHALL get the button, as a student would, and SHALL not get the button to the module's home. A session acting as a teacher SHALL not get it. Without the module the button does not exist.

#### Scenario: A student on a lecture page

- **WHEN** a student opens any content page of an instance with the module active
- **THEN** the top bar carries the Exams button, which leads to `/exam/my`

#### Scenario: A test is open

- **WHEN** a sitting of a test is open for the student's session
- **THEN** the Exams button is marked violet

#### Scenario: An offline sitting on the student's page

- **WHEN** an offline sitting is open for a present German-speaking student and they open `/exam/my`
- **THEN** the sitting is listed under `Offene Tests`, not `Offene Online-Tests`

#### Scenario: An old address

- **WHEN** a student opens `/exam/results` or `/exam/my/tests`
- **THEN** they are redirected to `/exam/my`

#### Scenario: A teacher

- **WHEN** a teacher in teacher view opens the same page
- **THEN** the top bar carries the button to the module's home and not the Exams button

#### Scenario: A running project

- **WHEN** a German-speaking student's course runs the project `Webshop` with them in group 2, no test is open, and they open `/exam/my`
- **THEN** the page lists `Webshop` under a heading for projects, with its due date and a link to handout 2, and the Exams button is not marked violet

### Requirement: The bar leads to the grading scale

The module's bar SHALL carry, beside the question pool and the tests, a button to the grading scale, marked while the scale is the page shown. The module's start page SHALL NOT carry a separate line of links to the module's pages.

The grading scale and the photo import SHALL follow the bar as the question pool does: their buttons SHALL keep what is chosen, and a choice made in the bar while one of them is shown SHALL keep that page open, with the bar showing the new choice. The page SHALL stay open until the teacher follows a position's link or another of the bar's buttons.

#### Scenario: From any page to the scale

- **WHEN** a teacher on a class's page clicks Grading scale in the bar
- **THEN** the grading scale opens and its button in the bar is marked as the current page

#### Scenario: Choosing a class on the photo import

- **WHEN** an admin on the photo import chooses `4BHIF` in the bar
- **THEN** the photo import stays open, and its bar shows `4BHIF` chosen

#### Scenario: The start page

- **WHEN** a teacher opens `/exam/`
- **THEN** the page lists the school year's classes and has no line of links to the scale or the pool at its end

### Requirement: A position with a single choice is chosen at once

When the class position or the course position has nothing chosen and offers the session exactly one choice, the bar SHALL choose it at once and open the page for it, as if the teacher had chosen it. This SHALL carry on to the right: a single class with a single course SHALL lead straight to that course's page. It SHALL apply on the module's start for a teacher and after the year is changed, and it SHALL carry on from a class the bar chose this way. It SHALL NOT apply after the teacher chose a class in the bar: that class's page SHALL stay open, even when the class has a single course. It SHALL NOT apply to the semester position. It SHALL NOT change a choice the teacher made, so a teacher who follows a position's link to its overview stays on that overview.

#### Scenario: A teacher with one class and one course

- **WHEN** a teacher entered only in `4BHIF`, which has only the course `WMC`, opens the module
- **THEN** the bar shows `2026/27`, `4BHIF` and `WMC`, and the config sheet of `WMC 4BHIF` is open

#### Scenario: A teacher with one class and several courses

- **WHEN** a teacher entered only in `4BHIF`, which has the courses `WMC` and `NVS`, opens the module
- **THEN** the bar shows `4BHIF` chosen and the class page of `4BHIF` is open, with no course chosen

#### Scenario: A teacher with several classes

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` opens the module
- **THEN** no class is chosen, and the overview of the current school year is open

#### Scenario: Back to the class overview

- **WHEN** a teacher with a single course follows the class position's link
- **THEN** the class page opens and stays open, without jumping to the course

#### Scenario: Switching the class on the class page

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` is on the class page of `4BHIF` with no course chosen, and chooses `5CHIF` in the bar, which has only the course `WMC`
- **THEN** the class page of `5CHIF` opens and stays open, with no course chosen

#### Scenario: Switching the class from a course the other class lacks

- **WHEN** a teacher on the config sheet of `NVS 4BHIF` chooses `5CHIF` in the bar, which has only the course `WMC`
- **THEN** the class page of `5CHIF` opens and stays open, with no course chosen

#### Scenario: A year change still leads through

- **WHEN** a teacher entered only in `4BHIF 2026/27`, which has only the course `WMC`, chooses `2026/27` in the bar while another year is shown
- **THEN** the config sheet of `WMC 4BHIF` opens

### Requirement: Open homework on the student's page

The student's page `/exam/my` SHALL show a homework section while at least one homework of a course whose roster the student is on and has not left is listed there. A homework SHALL be listed while it is not yet due, meaning its date is today or later in the instance's time zone, and either it has an assignment (`submission-platform`) or its handout is visible (`homework-handout`). A homework with a handout whose visible-from date lies ahead SHALL NOT be listed before that date, even with an assignment. Each entry SHALL show the course, the homework's name and its due date. It SHALL link to the homework's handout while that handout is served to the student, and SHALL link to accept the assignment while the homework has one. Entries SHALL be ordered by due date, the earliest first.

Below the section, the page SHALL offer a list of earlier homework, collapsed until the student opens it. It SHALL hold every homework past its due date whose handout is served to the student, with its course, name, due date and handout link, the most recent due date first. Neither list SHALL mark the Exams button as an open test does. Each SHALL disappear when it has no entry.

#### Scenario: A homework due Friday

- **WHEN** a student of 4AHIF opens `/exam/my` on Wednesday, and WMC's homework "HÜ 4" due Friday has an assignment and a visible handout
- **THEN** the page shows "HÜ 4" with Friday's date, a link to its handout and its accept link in the homework section

#### Scenario: Without a submission platform

- **WHEN** the instance has no submission platform, and "HÜ 4" has a handout visible since Monday and is due Friday
- **THEN** the homework section shows "HÜ 4" with its due date and a link to its handout, and no accept link

#### Scenario: Not visible yet

- **WHEN** "HÜ 4" has an assignment and a handout visible from next Monday
- **THEN** it is not listed before next Monday

#### Scenario: Past the due date

- **WHEN** the same student opens `/exam/my` on Saturday
- **THEN** "HÜ 4" is no longer in the homework section, and the collapsed list of earlier homework holds it with its handout link

#### Scenario: Homework without assignment

- **WHEN** a homework has no assignment and no handout
- **THEN** it never appears on the page
