# reader-lesson-guide Specification

## Purpose
Leads a reader through the material by the lesson log of one of their courses: the sidebar names the course the reader is led by and lets them choose another, and a page says where it stands in that course and what comes before and after it. The course's material by topic is `reader-topic-tabs`.

## Requirements

### Requirement: The reader chooses the course

A reader with a course that has a plan SHALL see, in a row of the sidebar above the navigation tree and the material view (`reader-topic-tabs`), the course they are led by, by subject and class. A student's courses SHALL be those of the classes whose roster holds them, in school years that are not closed; a teacher's SHALL be the courses they teach in such years. The course last chosen SHALL be remembered with the reader's other preferences; without a remembered course that still is one of theirs, the sidebar SHALL show the course whose next lesson comes first. Choosing a course SHALL change the tabs, the material view, what the tree sets apart, the line on the page and the pages at its end, without a reload.

For a reader with more than one course the whole row SHALL be the control that changes the course, and SHALL say so to assistive technology together with the course in effect and whether its list is open. A click on the row, and Enter, Space or an arrow key with the focus on it, SHALL open a list directly below the row, over the tree or the material view and without moving them. The browser's own list SHALL NOT be used. The list SHALL name each of the reader's courses by subject and class on the strong colour of its subject's family (`reader-course-colours`), with text of a contrast of at least 4.5:1, and SHALL mark the course in effect with a check mark. A click on an entry SHALL choose its course and close the list. With the list open, the arrow keys SHALL move through the entries, Home and End SHALL go to the first and the last, a typed letter SHALL go to the next course whose subject begins with it, and Enter or Space SHALL choose the entry in focus. Escape, a click outside the list and moving the focus out of it SHALL close it without changing the course; after Escape and after a choice the focus SHALL be on the row. A list longer than the sidebar is high SHALL scroll by itself. At 1024 px and below the row and its list SHALL stand in the drawer, and an entry SHALL be at least 40 px high.

For a reader with one course the row SHALL name the course and SHALL be no control: nothing to click and nothing in the order of the Tab key.

#### Scenario: Two courses

- **WHEN** a student with the courses `WMC` and `POS` of `4AHIF` clicks the row and then the entry `POS 4AHIF`
- **THEN** the list closes, the sidebar shows the tabs of the material of `POS`, and it still shows `POS` on the next page and after signing in again

#### Scenario: One course

- **WHEN** a student has one course
- **THEN** the row names the course, a click on it does nothing, and the Tab key passes it by

#### Scenario: A remembered course of a closed year

- **WHEN** the course a reader had chosen lies in a school year that has been closed
- **THEN** the sidebar shows the reader's course whose next lesson comes first

#### Scenario: The same subject in two classes

- **WHEN** a teacher of `WMC` in `3AHIF` and in `4AHIF` opens the list while led by `WMC` of `4AHIF`
- **THEN** both entries are orange, each names its class, and only `WMC 4AHIF` carries the check mark

#### Scenario: By keyboard

- **WHEN** a reader led by `WMC` puts the focus on the row, presses the down arrow twice and then Enter
- **THEN** the first press opens the list with `WMC` in focus, the second moves to the next course, Enter chooses it, and the focus is on the row

#### Scenario: Closing without a choice

- **WHEN** the list is open and the reader presses Escape, or clicks into the tree
- **THEN** the list closes and the course is the one it was

#### Scenario: No field at the right

- **WHEN** a reader with three courses looks at the row
- **THEN** it shows the subject and the class of the course in effect and a sign that it opens, and no separate field "Course"

### Requirement: A page says where it stands in the chosen course

A corpus page that an entry of the chosen course names SHALL show one line below the top bar: the course, and the lesson the page belongs to with its weekday, date and, for today, the word for today. When several lessons name the page, the line SHALL name the first that is not over, or the last one when all are over. The line SHALL also name the page of the entry before and of the entry after in the plan. A page that no entry of the chosen course names SHALL show no such line.

#### Scenario: A page of today's lesson

- **WHEN** a student of `4AHIF` with `WMC` chosen opens `(05) Panache (PRES)`, which today's lesson names
- **THEN** the line names `WMC`, `4AHIF`, today's date with the word for today, the page before and the page after

#### Scenario: A page outside the plan

- **WHEN** the same student opens `contacts/Tools.md`
- **THEN** no line is shown

### Requirement: Before and after follow the plan

At its end, a page that an entry of the chosen course names SHALL offer the nearest page before it and the nearest page after it in the course's plan that the reader may read, each with its number, name, kind and the date of its lesson, and SHALL say that they follow the lesson log. Entries that are not pages, and pages the reader may not read, SHALL be passed over. Where the plan has no such page before or after, that side SHALL be empty.

#### Scenario: The next lesson is an exercise

- **WHEN** the entry after `(05) Panache (PRES)` in the plan is `(05) Panache (EXE)` on Thursday
- **THEN** the end of the page offers `Panache` with the kind `EXE` and Thursday's date as the next page

#### Scenario: The next page is not readable yet

- **WHEN** the entry after it names a page the class cannot read, and the one after that names a page it can
- **THEN** the end of the page offers the second of the two

### Requirement: A page of another course says so and does not switch

When the open page is named by no entry of the chosen course and by an entry of another course of the reader, the sidebar SHALL say in one line below the row of the course that the page belongs to that course's lesson log and SHALL offer to change to it. The course SHALL NOT change without the reader's doing.

#### Scenario: A page of the other course

- **WHEN** a student with `WMC` chosen opens a page that only the plan of `POS` names
- **THEN** the sidebar still shows `WMC`, and a line offers `POS`; choosing it shows the tabs of `POS` with the page's tab open and the page set apart

### Requirement: Without a course the reader is not led by a lesson log

A reader without a course that has a plan SHALL see the navigation tree with its numbered folders, no row of a course, no tab of a block, no line on a page and the folder's order at a page's end: an anonymous reader, a reader on an instance without the exam module, a student on no roster, a teacher who teaches no course. A failure of the module while a page is rendered or while the sidebar is filled SHALL leave the reader with the tree and SHALL NOT keep the page from being shown.

#### Scenario: An instance without the module

- **WHEN** a reader opens a corpus page on an instance without the exam module
- **THEN** the sidebar shows the tree and no row of a course, and no request for a lesson log is made

#### Scenario: The module fails

- **WHEN** the request that fills the sidebar fails
- **THEN** the sidebar shows the tree with its numbered folders, and the page is readable

### Requirement: The reader is told nothing the students' lesson log would not tell

For a student the material view (`reader-topic-tabs`), the line on a page and the pages offered at its end SHALL be built from what the students' page of that course's lesson log shows the same student at that moment: the same pages, links, names and dates. Beyond that a student SHALL be told only the titles of the blocks these pages belong to (`curriculum`). For a teacher a page SHALL be a link when the teacher may read it. A request for a course that is not the reader's SHALL be answered as if the course did not exist.

#### Scenario: Another class's course

- **WHEN** a student of `4AHIF` asks for the material of `WMC` of `4BHIF`
- **THEN** the answer is the one for a course that does not exist

#### Scenario: A teacher-only page

- **WHEN** a lesson names a page only teachers may read
- **THEN** a student sees its name without a link, and the course's teacher sees a link

#### Scenario: A block the course has not reached

- **WHEN** the curriculum's block `Kubernetes` holds five pages and neither the lesson log nor the lesson plan of the student's course names one of them
- **THEN** the student is told neither the block's title nor its pages
