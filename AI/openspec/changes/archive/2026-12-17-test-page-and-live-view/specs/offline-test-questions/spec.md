## ADDED Requirements

### Requirement: A test on paper with one group shows one heading for its questions

The page of a test on paper SHALL show its questions under one heading "Questions" while it has one group. A group's own heading SHALL appear only once the test has two groups, then as "Group A" and "Group B" under that heading. The group's line with the count of questions, the total weight and the print controls SHALL stay in either case.

#### Scenario: One group

- **WHEN** a teacher opens a test on paper with three questions in group A only
- **THEN** the page shows the heading "Questions" once, followed by the line with three questions, the total weight and the print controls

#### Scenario: Two groups

- **WHEN** the teacher adds group B
- **THEN** the page shows "Questions" with "Group A" and "Group B" beneath it
