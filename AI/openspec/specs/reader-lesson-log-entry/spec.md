# reader-lesson-log-entry Specification

## Purpose
Brings a student to the lesson log page of one of their courses from anywhere in the reader: a button in the top bar on every page, and the instance's root for those who start there.

## Requirements

### Requirement: A button in the top bar leads to the lesson log

The top bar SHALL show a button named "Lesson log" beside the "Tests" button, on every page that shows the "Tests" button, to a session that is not acting as a teacher and is a student of at least one course with a lesson log: a course of a class whose roster holds them, in a school year that is not closed, with lessons and with an entry or a chosen lesson plan. With exactly one such course the button SHALL be a link to the students' lesson log page of that course. Every other session SHALL see no such button. At a width where the "Tests" button shows its icon alone, the button SHALL show its icon alone and SHALL keep its name for assistive technology and as a tooltip.

#### Scenario: One course

- **WHEN** a student of `4AHIF`, whose only course with a lesson log is `WMC`, opens a corpus page
- **THEN** the top bar shows "Lesson log" beside "Tests", and it leads to the lesson log page of `WMC`

#### Scenario: No course with a lesson log

- **WHEN** a student on no roster, or one whose courses have neither an entry nor a lesson plan, opens a page
- **THEN** the top bar shows "Tests" and no "Lesson log" button

#### Scenario: A teacher

- **WHEN** a teacher in teacher view opens a page
- **THEN** the top bar shows no "Lesson log" button

#### Scenario: An instance without the module

- **WHEN** a reader opens a page on an instance without the exam module
- **THEN** the top bar shows no "Lesson log" button

#### Scenario: A phone

- **WHEN** the student opens a page at 390 px
- **THEN** the button shows its icon, and its accessible name is "Lesson log"

### Requirement: With several courses the button offers them

For a student of more than one course with a lesson log the button SHALL open a list of these courses, each named by subject and class, in the order of the sidebar's choice of course (`reader-lesson-guide`), with the remembered course marked. Choosing a course SHALL open its lesson log page and SHALL remember it as the course the sidebar leads by. The list SHALL be operable by keyboard, SHALL say to assistive technology whether it is open, and SHALL close by Escape and by a click outside it.

#### Scenario: Two courses

- **WHEN** a student with `WMC` and `POS` of `4AHIF` presses "Lesson log" and chooses `POS · 4AHIF`
- **THEN** the lesson log page of `POS` opens, and the sidebar of the next corpus page names `POS` and shows the tabs of its material

#### Scenario: The course chosen in the sidebar

- **WHEN** the same student has chosen `WMC` in the sidebar and opens the list
- **THEN** `WMC · 4AHIF` is marked as the current one

#### Scenario: Escape

- **WHEN** the student opens the list and presses Escape
- **THEN** the list is closed, the button has the focus and no page was opened

### Requirement: The root opens what the reader chose to start with

A request for the instance's root by a signed-in or anonymous reader SHALL lead to the page their choice "Start with" names: the instance's start page, the last visited page, or the students' lesson log page of the remembered course. The lesson log SHALL be the remembered course's when that course still is one of the student's courses with a lesson log, and otherwise the one whose next lesson comes first. A choice of the lesson log by a reader who has no such course at that moment, and a choice of the last visited page by a reader without one, SHALL lead to the start page. A request for any other address SHALL NOT be affected, and the home link of the top bar SHALL lead to the start page whatever the choice.

#### Scenario: Start with the lesson log

- **WHEN** a student with "Start with: Lesson log" and the remembered course `POS` opens the root
- **THEN** the lesson log page of `POS` is shown

#### Scenario: The remembered course is gone

- **WHEN** the school year of the remembered course has been closed and the student has the course `WMC` in the current year
- **THEN** the root shows the lesson log page of `WMC`

#### Scenario: No course any more

- **WHEN** a student with "Start with: Lesson log" has left every roster
- **THEN** the root shows the start page

#### Scenario: A link to a page

- **WHEN** the same student follows a link to `/md/TOPICS/...` 
- **THEN** that page is shown

#### Scenario: The home link

- **WHEN** a student who starts with the lesson log chooses the home link of the top bar
- **THEN** the start page is shown

### Requirement: A student starts with the lesson log until they choose otherwise

A reader who has never made the choice "Start with" SHALL start with the lesson log when the session is not acting as a teacher and has a course with a lesson log. Any other reader who has never made the choice SHALL start as before this capability: with the last visited page when their stored preference for it is on, and with the start page otherwise. A choice once made SHALL hold until the reader changes it.

#### Scenario: A student who never chose

- **WHEN** a student of `4AHIF` with the course `WMC`, who never opened the settings, opens the root
- **THEN** the lesson log page of `WMC` is shown

#### Scenario: A student who chose the start page

- **WHEN** that student chooses "Start with: Start page" and opens the root again
- **THEN** the start page is shown, also after signing in again

#### Scenario: A teacher who never chose

- **WHEN** a teacher whose stored preferences turn "last visited page" on opens the root after reading a page
- **THEN** that page is shown

#### Scenario: A failure of the module

- **WHEN** the courses of a student who starts with the lesson log cannot be read while the root is answered
- **THEN** the root answers as for a reader without a course: the start page, or, for one who never chose and whose stored preference for the last visited page is on, that page
