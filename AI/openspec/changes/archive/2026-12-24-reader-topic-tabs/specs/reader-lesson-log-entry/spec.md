## MODIFIED Requirements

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
