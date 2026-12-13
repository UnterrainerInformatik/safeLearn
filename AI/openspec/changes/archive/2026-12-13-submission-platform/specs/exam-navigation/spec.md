## ADDED Requirements

### Requirement: Open homework with an assignment on the student's page

The student's page `/exam/my` SHALL show a homework section while at least one homework has an assignment (`submission-platform`), belongs to a course whose roster the student is on and has not left, and is not yet due: its date is today or later in the instance's time zone. Each entry SHALL show the course, the homework's name, its due date and a link to accept the assignment. Entries SHALL be ordered by due date, the earliest first. The section SHALL disappear when no such homework is left. It SHALL NOT mark the Exams button as an open test does.

#### Scenario: A homework due Friday

- **WHEN** a student of 4AHIF opens `/exam/my` on Wednesday, and WMC's homework "HÜ 4" due Friday has an assignment
- **THEN** the page shows "HÜ 4" with Friday's date and its accept link in the homework section

#### Scenario: Past the due date

- **WHEN** the same student opens `/exam/my` on Saturday
- **THEN** "HÜ 4" is no longer shown, and without another open homework the section is gone

#### Scenario: Homework without assignment

- **WHEN** a homework has no assignment
- **THEN** it never appears in the homework section
