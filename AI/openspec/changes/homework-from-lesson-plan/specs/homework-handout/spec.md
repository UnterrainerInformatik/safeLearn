## ADDED Requirements

### Requirement: A homework's due date follows its hand-out day unless set by hand

A homework with a handout and a visible-from day SHALL be due 7 days after that day while its due date follows: when the visible-from day changes, by whatever way, a following due date SHALL become the new day + 7 days, and its gradebook column, its due brick (`lesson-log-tasks`) and its assignment's deadline (`submission-platform`) SHALL follow as for any change of the column's date.

A due date SHALL follow when the homework was created from a lesson plan (`lesson-forecast`), or created or changed with a visible-from day and without a due date, or when its due date is emptied. It SHALL stop following when a due date is entered in the column's dialog or over MCP, or when its due brick is dragged (`lesson-log-tasks`). A homework that existed before SHALL follow when its due date is exactly 7 days after its visible-from day, and otherwise not.

The column's dialog SHALL let the due date of a homework with a handout be left empty: it SHALL then show the date it follows as a hint, and say that an empty date follows the hand-out day. A homework without a handout SHALL need a due date, as before.

#### Scenario: Handed out later

- **WHEN** the homework `First Backend 3 - Queries` is visible from 2027-01-11, due on 2027-01-18 and following, and the teacher sets its visible-from day to 2027-01-13 in the dialog
- **THEN** it is due on 2027-01-20

#### Scenario: A due date typed by hand

- **WHEN** the teacher enters the due date 2027-01-22 in the dialog and then sets the visible-from day to 2027-01-18
- **THEN** it stays due on 2027-01-22

#### Scenario: Back to following

- **WHEN** the teacher empties the due date of that homework
- **THEN** it is due 7 days after its visible-from day again, and follows from then on

#### Scenario: A homework from before

- **WHEN** the homework `CDI 1` existed before with a handout visible from 2026-10-05 and due on 2026-11-09
- **THEN** its due date does not follow, and moving its visible-from day leaves 2026-11-09
