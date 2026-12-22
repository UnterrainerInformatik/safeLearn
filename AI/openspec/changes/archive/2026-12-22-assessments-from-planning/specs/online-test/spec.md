## ADDED Requirements

### Requirement: A fitting duration is proposed from the number of questions

When a teacher plans the first sitting of an online test, the page SHALL propose as its duration 1.5 minutes for each of the test's questions, rounded up to whole minutes, and SHALL say beside the field that the proposal comes from the number of questions. The teacher SHALL be able to set any other duration allowed. For a first sitting already planned the stored duration SHALL stay; while it can still be changed and differs from the proposal, the page SHALL name the proposal and offer to take it. A make-up SHALL keep the duration of the first sitting.

#### Scenario: Eight questions

- **WHEN** a teacher plans the first sitting of an online test with 8 questions
- **THEN** the form proposes 12 minutes and says that this is for 8 questions

#### Scenario: Rounded up

- **WHEN** the test has 5 questions
- **THEN** the form proposes 8 minutes

#### Scenario: Questions added after planning

- **WHEN** a first sitting is planned with 12 minutes, has not opened, and the teacher adds two questions to the 8 of the test
- **THEN** the sitting keeps its 12 minutes, and its form offers 15 minutes for 10 questions
