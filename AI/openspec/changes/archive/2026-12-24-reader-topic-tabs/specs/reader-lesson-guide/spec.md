## REMOVED Requirements

### Requirement: The lesson log view shows one course by its weeks

**Reason**: The sidebar no longer repeats the lesson log week by week; that is the job of the students' lesson log page, one click away (`reader-lesson-log-entry`). The sidebar shows the course's material by topic instead (`reader-topic-tabs`).

**Migration**: Lessons, texts, graded work, days off and earlier weeks are read on the lesson log page of the course. The pages of the lessons stand in the material view, under the tab of their block.

### Requirement: The view marks today and what is over, and never what is held

**Reason**: The view it describes is removed.

**Migration**: The same rule holds for the material view (`reader-topic-tabs`, "The material view follows the clock and never tells what is held").

## RENAMED Requirements

- FROM: `### Requirement: Without a course there is no lesson log view`
- TO: `### Requirement: Without a course the reader is not led by a lesson log`

- FROM: `### Requirement: The view tells nothing the students' lesson log would not`
- TO: `### Requirement: The reader is told nothing the students' lesson log would not tell`

## MODIFIED Requirements

### Requirement: The reader chooses the course

A reader with a course that has a plan SHALL see, in a row of the sidebar above the navigation tree and the material view (`reader-topic-tabs`), the course they are led by, by subject and class. A reader with more than one course SHALL be able to choose the course there, from a list that names each course by subject and class. A student's courses SHALL be those of the classes whose roster holds them, in school years that are not closed; a teacher's SHALL be the courses they teach in such years. The course last chosen SHALL be remembered with the reader's other preferences; without a remembered course that still is one of theirs, the sidebar SHALL show the course whose next lesson comes first. Choosing a course SHALL change the tabs, the material view, what the tree sets apart, the line on the page and the pages at its end, without a reload.

#### Scenario: Two courses

- **WHEN** a student with the courses `WMC` and `POS` of `4AHIF` chooses `POS`
- **THEN** the sidebar shows the tabs of the material of `POS`, and it still shows `POS` on the next page and after signing in again

#### Scenario: One course

- **WHEN** a student has one course
- **THEN** the row names the course and offers no list

#### Scenario: A remembered course of a closed year

- **WHEN** the course a reader had chosen lies in a school year that has been closed
- **THEN** the sidebar shows the reader's course whose next lesson comes first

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
