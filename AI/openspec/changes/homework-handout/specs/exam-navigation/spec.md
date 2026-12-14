## RENAMED Requirements

- FROM: `### Requirement: Open homework with an assignment on the student's page`
- TO: `### Requirement: Open homework on the student's page`

## MODIFIED Requirements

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
