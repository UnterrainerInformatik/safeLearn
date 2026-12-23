# reader-lesson-guide Specification

## Purpose
Leads a reader through the material by the lesson log of one of their courses: the sidebar shows the course's lessons with their pages, and a page says where it stands in that course and what comes before and after it.

## Requirements

### Requirement: The lesson log view shows one course by its weeks

The lesson log view of the sidebar SHALL show one course of the reader: the week before the current one, the current week and the lessons after it up to the fourth lesson that holds an entry, each under a heading that names the week. A lesson SHALL show its weekday and date and its entries in the plan's order; an entry that names a page the reader may read SHALL be a link to it with the page's kind, and an entry they may not read SHALL be shown by its name without a link. A lesson that does not take place SHALL show its reason in place of entries, and a span of school holidays SHALL stand as one row. A homework SHALL be named at the lesson it is handed out in and at the lesson it is due in. Earlier weeks SHALL unfold on request, a month at a time.

#### Scenario: A week with a holiday

- **WHEN** a student of `4AHIF` opens the view for `WMC` in a week whose Tuesday is a public holiday and whose Thursday holds `Active Record vs Repository Pattern (TECH)`
- **THEN** the week shows Tuesday with the holiday's name and no entry, and Thursday with a link to that page and the kind `TECH`

#### Scenario: A page not yet opened to the class

- **WHEN** next week's lesson names a page the class cannot read yet
- **THEN** the lesson shows the page's name and kind without a link

#### Scenario: Earlier weeks

- **WHEN** the reader chooses "Earlier weeks"
- **THEN** the weeks of the month before the first one shown are added above, and the place the reader was reading stays in view

### Requirement: The view marks today and what is over, and never what is held

The view SHALL set apart the lesson that runs now or, on a day with a lesson still to come, the next lesson of today, with a word as well as a colour, and SHALL show lessons that are over as over, by the clock, as the students' lesson log does. It SHALL follow the clock while the page stays open. It SHALL NOT show whether an entry is marked as held, to any reader.

#### Scenario: A lesson that ends while the page is open

- **WHEN** the lesson of today ends while a student has the page open
- **THEN** the lesson is shown as over without a reload, and it no longer carries the word for today

#### Scenario: Held entries

- **WHEN** the teacher has marked the entries of last Thursday as held
- **THEN** the view shows that lesson as over and no sign of held, for the student and for the teacher

### Requirement: The reader chooses the course

A reader with more than one course SHALL be able to choose the course in the view, from a list that names each course by subject and class. A student's courses SHALL be those of the classes whose roster holds them, in school years that are not closed; a teacher's SHALL be the courses they teach in such years. The course last chosen SHALL be remembered with the reader's other preferences; without a remembered course that still is one of theirs, the view SHALL show the course whose next lesson comes first.

#### Scenario: Two courses

- **WHEN** a student with the courses `WMC` and `POS` of `4AHIF` chooses `POS`
- **THEN** the view shows the lessons of `POS`, and it still shows `POS` on the next page and after signing in again

#### Scenario: One course

- **WHEN** a student has one course
- **THEN** the view names the course and offers no list

#### Scenario: A remembered course of a closed year

- **WHEN** the course a reader had chosen lies in a school year that has been closed
- **THEN** the view shows the reader's course whose next lesson comes first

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

When the open page is named by no entry of the chosen course and by an entry of another course of the reader, the view SHALL say in one line that the page belongs to that course's lesson log and SHALL offer to change to it. The course SHALL NOT change without the reader's doing.

#### Scenario: A page of the other course

- **WHEN** a student with `WMC` chosen opens a page that only the plan of `POS` names
- **THEN** the view still shows `WMC`, and a line offers `POS`; choosing it shows `POS` with the page set apart

### Requirement: Without a course there is no lesson log view

A reader without a course that has a plan SHALL see the navigation tree and no switch, no line on a page and the folder's order at a page's end: an anonymous reader, a reader on an instance without the exam module, a student on no roster, a teacher who teaches no course. A failure of the module while a page is rendered or while the view is filled SHALL leave the reader with the tree and SHALL NOT keep the page from being shown.

#### Scenario: An instance without the module

- **WHEN** a reader opens a corpus page on an instance without the exam module
- **THEN** the sidebar shows the tree and no switch, and no request for a lesson log is made

#### Scenario: The module fails

- **WHEN** the request that fills the view fails
- **THEN** the sidebar shows the tree, the switch is gone, and the page is readable

### Requirement: The view tells nothing the students' lesson log would not

For a student the view, the line on a page and the pages offered at its end SHALL be built from what the students' page of that course's lesson log shows the same student at that moment: the same lessons, entries, links and names. For a teacher an entry SHALL be a link when the teacher may read its page. A request for a course that is not the reader's SHALL be answered as if the course did not exist.

#### Scenario: Another class's course

- **WHEN** a student of `4AHIF` asks for the lesson log view of `WMC` of `4BHIF`
- **THEN** the answer is the one for a course that does not exist

#### Scenario: A teacher-only page

- **WHEN** a lesson names a page only teachers may read
- **THEN** a student sees its name without a link, and the course's teacher sees a link
