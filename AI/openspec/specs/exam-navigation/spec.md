# exam-navigation Specification

## Purpose
Defines how a teacher moves between the exam module's school years, classes, courses and gradebooks, and where new ones are created: one bar on every module page, chosen from left to right.

## Requirements

### Requirement: Every teacher page of the module carries the module's bar

Every page of the module that only a session acting as a teacher can open SHALL carry a bar directly under the instance's top bar. The bar SHALL be one line: on its left a path of up to four links, school year › class › course › semester, and on its right the tabs to the module's pages. The bar SHALL be part of the page as it is first shown, not a separate page. Above 700 px the bar SHALL stay in view while the page scrolls. The page of a student's own results, which every session can open, SHALL NOT carry it, and neither SHALL an element embedded in a content page.

#### Scenario: A teacher opens a course's gradebook

- **WHEN** a teacher opens the winter-semester gradebook of `WMC 4BHIF 2026/27`
- **THEN** the bar's path reads `2026/27 › 4BHIF › WMC › Winter semester`, on one line at 1440 px

#### Scenario: A student opens their results

- **WHEN** a student opens their own results
- **THEN** the page carries no module bar

### Requirement: Each position is a choice that depends on the positions to its left

Each link of the path SHALL open a list of the choices that exist under what is chosen to its left and that the session sees (`class-teachers`): every school year; the classes of the chosen year; the courses of the chosen class; and the gradebook's semesters (winter semester, whole year) of the chosen course. The list SHALL mark the choice that is chosen. It SHALL be operable with the keyboard: arrow keys move, Enter chooses, and Escape closes it and returns the focus to its link. Choosing a value SHALL open the page for that choice. Changing the year or the class SHALL keep the positions to its right where the new choice has their match, which is the class of the same name or the course of the same subject (both regardless of capitalization). It SHALL then open the page shown before, for the kept record: a gradebook stays in the same semester. Positions without a match SHALL be cleared. A position whose left neighbour has no value SHALL NOT be shown. After the last position with a value, the path SHALL show one link that names the next level ("Choose a class", "Choose a course") and opens its list. The current school year SHALL be chosen when nothing else is.

#### Scenario: Switching class

- **WHEN** a teacher looks at the winter-semester gradebook of `WMC 5CHIF`, opens the class link and chooses `4BHIF`, and `4BHIF` has a course `WMC`
- **THEN** the winter-semester gradebook of `WMC 4BHIF` opens

#### Scenario: Switching to a class without the subject

- **WHEN** a teacher looks at the gradebook of `WMC 4BHIF` and chooses `4AHIF` in the class list, and `4AHIF` has no course `WMC`
- **THEN** the class page of `4AHIF` opens, and the path ends in `4AHIF › Choose a course`

#### Scenario: Switching year

- **WHEN** a teacher chooses `2027/28` in the school-year list
- **THEN** the class list offers only the classes of `2027/28` that the teacher sees

#### Scenario: Classes the teacher is not entered in

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` opens the class list of `2026/27`, which has twelve classes
- **THEN** it offers `4BHIF` and `5CHIF` and nothing else

#### Scenario: Nothing chosen to the left

- **WHEN** only `2026/27` is chosen
- **THEN** the path reads `2026/27 › Choose a class`, and no course or semester link is shown

#### Scenario: With the keyboard

- **WHEN** a teacher focuses the course link, presses Enter, moves down with the arrow keys to `NVS` and presses Enter
- **THEN** the page of `NVS` opens

### Requirement: Each position links to its overview

Choosing, in a position's list, the value that is already chosen SHALL open the overview of what it names: the school year leads to its page on the module's start (`exam-home`), the class to its page with courses and roster, the course to its config sheet, and the semester to the course's sheet for that semester.

#### Scenario: Back to the class

- **WHEN** a teacher on a course's gradebook opens the class link and chooses the class already chosen
- **THEN** the class's page opens with its courses and roster

### Requirement: New records are created from the bar, left to right

The lists of the first three positions SHALL end with an entry that creates a new one of their kind and names where: "New school year", "New class in 2026/27", "New course in 4BHIF". A list SHALL offer it only when every position to its left has a value. The class list SHALL offer it only to a session acting as an admin. Creating SHALL use the same rules and refusals as before (a duplicate class or course is refused), and the new record SHALL be chosen in the bar afterwards. The bar SHALL carry no separate button for creating.

#### Scenario: A new course

- **WHEN** `2026/27` and `4BHIF` are chosen and a teacher entered in `4BHIF` opens the course list and chooses `New course in 4BHIF`, then creates `NVS`
- **THEN** the course exists, the path shows `NVS`, and its config sheet is open

#### Scenario: No class chosen

- **WHEN** a school year is chosen but no class
- **THEN** no list offers to create a course

#### Scenario: A teacher who is no admin

- **WHEN** a session acting as a teacher but not as an admin opens the class list
- **THEN** the list ends with the classes and offers no new class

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

At the right end of the bar, apart from the path, the bar SHALL carry tabs. **Exams** (German *Prüfungen*) and **Questions** (German *Fragen*) SHALL be there at all times. While a course is chosen, **Gradebook** SHALL stand before them and open the course's sheet for the semester chosen, or for today's semester. Questions SHALL open the question browser. Exams SHALL open the test list of the chosen course, which holds its online and offline tests and its projects. With no course chosen, it SHALL open the tests of every course of the chosen school year, grouped by class and course. The tab and the title of the page it opens SHALL name exams without restricting them to online tests. Every tab SHALL keep what is chosen in the bar, so that the bar on the page it opens shows the same school year, class and course. The tab of the page being shown SHALL be marked as the current one.

#### Scenario: From the gradebook to the pool

- **WHEN** a teacher on the gradebook of `WMC 4BHIF 2026/27` uses Questions
- **THEN** the question browser opens, and its path still shows `2026/27`, `4BHIF` and `WMC`

#### Scenario: Tests without a course

- **WHEN** a teacher with only `2026/27` chosen uses Exams
- **THEN** the tests of every course of `2026/27` are listed, grouped by class and course

#### Scenario: The button's name

- **WHEN** a teacher with German as their language opens the gradebook
- **THEN** the bar's tabs read `Notenbuch`, `Prüfungen` and `Fragen`, and the page Prüfungen opens is titled `Prüfungen`

#### Scenario: Back to the gradebook

- **WHEN** a teacher on the test list of `WMC 4BHIF` uses the Gradebook tab in March
- **THEN** the whole-year sheet of `WMC 4BHIF` opens and the Gradebook tab is marked

#### Scenario: A teacher in student view

- **WHEN** a teacher in student view opens any module page
- **THEN** no tab is shown, as no bar is shown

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

### Requirement: A position with a single choice is chosen at once

When the class position or the course position has nothing chosen and offers the session exactly one choice, the bar SHALL choose it at once and open the page for it, as if the teacher had chosen it. This SHALL carry on to the right: a single class with a single course SHALL lead straight to that course's page. It SHALL apply after the teacher chose a school year in the bar, and it SHALL carry on from a class the bar chose this way. It SHALL NOT apply on the module's start page `/exam/`, which shows the teacher's courses itself (`exam-home`). It SHALL NOT apply after the teacher chose a class in the bar: that class's page SHALL stay open, even when the class has a single course. It SHALL NOT apply to the semester position. It SHALL NOT change a choice the teacher made, so a teacher who opens a position's overview stays on that overview.

#### Scenario: A teacher with one class and one course

- **WHEN** a teacher entered only in `4BHIF`, which has only the course `WMC`, opens `/exam/`
- **THEN** the start page stays open and shows the card of `4BHIF · WMC`

#### Scenario: A year change still leads through

- **WHEN** a teacher entered only in `4BHIF 2026/27`, which has only the course `WMC`, chooses `2026/27` in the bar while another year is shown
- **THEN** the config sheet of `WMC 4BHIF` opens

#### Scenario: A teacher with one class and several courses

- **WHEN** a teacher entered only in `4BHIF`, which has the courses `WMC` and `NVS`, chooses `2026/27` in the bar while another year is shown
- **THEN** the class page of `4BHIF` opens, with no course chosen

#### Scenario: A teacher with several classes

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` chooses `2026/27` in the bar while another year is shown
- **THEN** no class is chosen, and the start page of `2026/27` is open

#### Scenario: Back to the class overview

- **WHEN** a teacher with a single course opens the class link and chooses the class already chosen
- **THEN** the class page opens and stays open, without jumping to the course

#### Scenario: Switching the class on the class page

- **WHEN** a teacher entered in `4BHIF` and `5CHIF` is on the class page of `4BHIF` with no course chosen, and chooses `5CHIF` in the bar, which has only the course `WMC`
- **THEN** the class page of `5CHIF` opens and stays open, with no course chosen

#### Scenario: Switching the class from a course the other class lacks

- **WHEN** a teacher on the config sheet of `NVS 4BHIF` chooses `5CHIF` in the bar, which has only the course `WMC`
- **THEN** the class page of `5CHIF` opens and stays open, with no course chosen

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

### Requirement: On a phone the bar is one line that opens

Up to 700 px wide, the bar SHALL be a single line that shows the chosen path in short form ("4AHIF · WMC · Winter") and the current page. Activating it SHALL open the full bar, with the path's links and the tabs, below that line. Activating it again, or choosing anything, SHALL close it. Up to 700 px the bar SHALL scroll away with the page instead of staying in view. Columns that stay in view while the page scrolls sideways or down SHALL start below the top bar alone.

#### Scenario: The gradebook on a phone

- **WHEN** a teacher opens the gradebook of `WMC 4AHIF` at 390 px
- **THEN** the bar is one line high, and after scrolling down 300 px it is no longer on the screen

#### Scenario: Switching the course on a phone

- **WHEN** the same teacher activates the bar's line, opens the course link and chooses `POS`
- **THEN** the page of `POS 4AHIF` opens with the bar closed again

### Requirement: A page's heading names the page, its title names the record first

The heading of a teacher page of the module SHALL name what the page is ("Gradebook", "Exams", "Class"), without repeating the school year, class or course the bar shows. The browser title SHALL name the record first and the page after it, such as "4AHIF WMC – Gradebook" or "4AHIF – Class". A page that names no record SHALL carry its name alone. Up to 700 px the heading SHALL be smaller than at full width.

#### Scenario: The gradebook's heading

- **WHEN** a teacher opens the winter-semester gradebook of `WMC 4AHIF 2026/27`
- **THEN** the heading reads `Gradebook` and the browser title reads `4AHIF WMC – Gradebook`

#### Scenario: The question pool

- **WHEN** a teacher opens the question pool with no course chosen
- **THEN** the heading and the browser title read `Questions`

#### Scenario: A course's lesson log

- **WHEN** a teacher opens the plan page of `WMC 4AHIF`
- **THEN** the heading reads `Lesson log` and the browser title reads `4AHIF WMC – Lesson log`

### Requirement: Teacher pages fit a phone's width

The module's start page, a class's page, a student's page in a course and the class screen of a sitting SHALL be usable at a viewport 390 px wide without scrolling the page sideways. A table that needs more width SHALL scroll inside its own frame.

#### Scenario: A student's page in a course

- **WHEN** a teacher opens a student's page in `WMC 4AHIF` at 390 px
- **THEN** the page is no wider than the viewport

#### Scenario: The class screen

- **WHEN** a teacher opens the class screen of a running sitting at 390 px
- **THEN** the page is no wider than the viewport

### Requirement: The bar opens lists of further pages

After its tabs, the bar SHALL carry two entries that open a list, drawn like the tabs and opened, moved through and closed by mouse and keyboard as the bar's positions are:

- **Planning** (German *Planung*) SHALL list **Curriculum**, **Lesson plan**, **Lesson log**, **Curriculum board** and **Coverage**. With a course chosen that uses a curriculum, Curriculum SHALL open that curriculum, and Lesson log SHALL open the course's lesson log. Lesson plan SHALL open the lesson plan the course chose (`lesson-forecast`), and SHALL be left out while the course chose none. The curriculum's page then lists the curriculum's lesson plans. With a course chosen that uses no curriculum, Curriculum SHALL open the list of curricula, Lesson plan SHALL be left out, and Lesson log SHALL open the course's lesson log. Without a course chosen, the list SHALL hold Curriculum, opening the list of curricula, Curriculum board and Coverage alone. Lesson log SHALL be left out without configured periods, as the course's plan is. Curriculum board (German *Lehrplan-Tafel*) SHALL open the board of the chosen class (`class-curriculum`) where that class has a study programme, and otherwise the school's standard of the first programme; it SHALL be left out while the school has no programme (`study-programmes`). Coverage (German *Abdeckung*) SHALL open the page that lists what is below the floor (`legal-competence-floor`) for the programme of the chosen class where that class has a study programme, and otherwise for the first programme; it SHALL be left out while the school has no programme.
- **Misc** (German *Allfälliges*) SHALL list **Seating plan** while a class is chosen, which opens the class's plan as a popup (`seating-plan`); **Calendar**, which opens the calendar of the chosen school year; and **Photos** for a session that may import photos, which opens the photo import. An entry that does not apply SHALL be left out. A list without entries SHALL NOT be shown.

The entry whose page is being shown SHALL be marked, and so SHALL the list entry that holds it. The bar's line on a phone SHALL name that page, such as "Lesson plan". Every entry SHALL keep what is chosen in the bar. The photo import SHALL follow the bar as the question pool does: a choice made in the bar while it is shown SHALL keep that page open, with the bar showing the new choice, until the teacher chooses an overview in the path or another tab. The module's start page SHALL NOT carry a separate line of links to the module's pages.

#### Scenario: Planning with a course

- **WHEN** a teacher with `WMC` of `4BHIF` chosen, which uses the curriculum `WMC 4` and chose its lesson plan `WMC 4 – Maier`, opens Planning and chooses Lesson plan
- **THEN** the lesson plan `WMC 4 – Maier` opens, not another lesson plan of `WMC 4`, the bar still shows `4BHIF` and `WMC`, and Planning is marked

#### Scenario: A course without a lesson plan

- **WHEN** a teacher with `WMC` of `4AHIF` chosen, which uses `WMC 4` but chose no lesson plan, opens Planning
- **THEN** the list holds Curriculum and Lesson log, and Curriculum opens `WMC 4` with its list of lesson plans

#### Scenario: Planning without a course

- **WHEN** a teacher with only `2026/27` chosen opens Planning
- **THEN** the list holds Curriculum, which opens the list of curricula, and neither Curriculum board nor Coverage while the school has no programme

#### Scenario: By keyboard

- **WHEN** a teacher focuses Misc, presses Enter, moves down with the arrow keys and presses Enter on Seating plan
- **THEN** the class's seating plan opens as a popup, and Esc closes the list without choosing

#### Scenario: Choosing a class on the photo import

- **WHEN** an admin on the photo import chooses `4BHIF` in the bar
- **THEN** the photo import stays open, its path shows `4BHIF`, and Misc is marked

#### Scenario: A teacher who may not import photos

- **WHEN** a teacher without the right to import photos and with no class chosen opens Misc
- **THEN** the list holds Calendar alone

#### Scenario: The start page

- **WHEN** a teacher opens `/exam/`
- **THEN** the page has no line of links to the scale or the pool; they are reached through the bar and a course's page

#### Scenario: The board from the bar

- **WHEN** a teacher with `5CHIF` chosen, a class of the programme `Informatik`, opens Planning and chooses Curriculum board
- **THEN** the board of `5CHIF` opens and Planning is marked

#### Scenario: The board without a class

- **WHEN** a teacher with no class chosen opens Planning and chooses Curriculum board
- **THEN** the school's standard of the first programme opens

#### Scenario: Coverage from the bar

- **WHEN** a teacher with `5CHIF` chosen, a class of the programme `Informatik`, opens Planning and chooses Coverage
- **THEN** Coverage of `Informatik` opens, the bar still shows `5CHIF`, and Planning is marked

#### Scenario: Coverage without a class

- **WHEN** a teacher with no class chosen opens Planning and chooses Coverage
- **THEN** Coverage of the first programme opens

### Requirement: A course's page leads to its grading scale and its seating plan

A course's page SHALL offer, beside its link to the gradebook, its config sheet and the language its tests are presented in, a link to the course's **Grading scale** and a **Seating plan** button that opens its class's plan as the bar's entry does. The grading scale SHALL keep what is chosen in the bar, as before.

#### Scenario: To the scale

- **WHEN** a teacher on the page of `WMC 4BHIF` follows Grading scale
- **THEN** the grading scale of `WMC 4BHIF` opens, with the bar still showing `4BHIF` and `WMC`

### Requirement: The planning records carry fixed names

The three planning records SHALL carry these names in every text a reader sees, in English and in German: a curriculum (`curriculum`) **Curriculum** / *Lehrplan*; the expected course of a curriculum's year in lessons (`lesson-forecast`) **Lesson plan** / *Stoffplanung*; a course's dated lessons with their entries (`lesson-plan`) **Lesson log** / *Lehrstoff*. This SHALL apply to headings, browser titles, buttons, links, the mark on an entry shown from the lesson plan, warnings, undo notices and the students' pages. The words *Forecast*, *Prognose* and *Stundentabelle* SHALL NOT appear in them. The one thing named *Forecast* / *Prognose* is the coverage forecast (`coverage-forecast`), which is none of the three records: its own texts use the word, and no text uses it for a lesson plan or a lesson log. The specifications keep their own terms: where a specification says *forecast*, the page says Lesson plan, and where it says a course's *plan*, the page says Lesson log.

#### Scenario: German headings

- **WHEN** a teacher with German as their language opens a curriculum, its forecast page and a course's plan page
- **THEN** the headings read `Lehrplan`, `Stoffplanung` and `Lehrstoff`

#### Scenario: The mark on a lesson

- **WHEN** a course's plan shows an entry from its curriculum's forecast in an open lesson
- **THEN** the entry is marked `Lesson plan` (German `Stoffplanung`), not `Forecast`

#### Scenario: A student's page

- **WHEN** a German-speaking student opens their course's plan from `/exam/my`
- **THEN** the link and the heading read `Lehrstoff`

#### Scenario: The coverage forecast

- **WHEN** a teacher with German as their language opens the sheet of a subject on a class's board
- **THEN** the coverage forecast stands there as `Prognose`, and the lesson plan is still named `Stoffplanung`
