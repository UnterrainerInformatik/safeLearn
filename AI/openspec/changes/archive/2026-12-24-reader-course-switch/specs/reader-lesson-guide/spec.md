## MODIFIED Requirements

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
