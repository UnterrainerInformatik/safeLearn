## MODIFIED Requirements

### Requirement: A homework's due date follows its hand-out day unless set by hand
A homework with a handout and a visible-from day SHALL be due 7 days after that day while its due date follows: when the visible-from day changes, by whatever way, a following due date SHALL become the new day + 7 days, and its gradebook column, its due brick (`lesson-log-tasks`) and its assignment's deadline (`submission-platform`) SHALL follow as for any change of the column's date.

A due date SHALL follow when the homework was created from a lesson plan (`lesson-forecast`), or created or changed with a visible-from day and without a due date, or when its due date is emptied. It SHALL stop following when a due date is entered in the column's dialog or over MCP, when its due brick is dragged, or when a push or pull moves its due brick but not its hand-out day (`lesson-log-tasks`). A due date set by hand SHALL stay when the hand-out day changes, except when a moved hand-out brick would put the hand-out day on or after it (`lesson-log-tasks`); it then moves and still counts as set by hand. A homework that existed before SHALL follow when its due date is exactly 7 days after its visible-from day, and otherwise not.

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

### Requirement: A homework from a lesson plan with a due element follows its due lesson

A homework created by taking over a planned homework with a due element (`lesson-forecast`) SHALL be due on the date its due element's lesson plan lesson currently falls on in the course. It SHALL follow that date whenever the lesson log or the lesson plan is read or changed: lessons cancelled or given back, the plan pushed or pulled, entries taken over. Its gradebook column, due brick and assignment's deadline SHALL follow as for any change of the column's date. Moving its hand-out brick SHALL NOT change its due date, unless the hand-out day would then lie on or after it: it is then due 7 days after the hand-out day (`lesson-log-tasks`) and follows its hand-out day instead of the due lesson from then on. A push or pull SHALL leave the due date to the due lesson.

It SHALL stop following, as every following due date, when a due date is entered in the column's dialog or over MCP or its due brick is dragged. It SHALL also stop when the lesson holding the due element is taken over. When its due element is removed from the lesson plan, or falls on no dated lesson of the year, it SHALL keep its last due date and follow its hand-out day + 7 days from then on. Emptying its due date SHALL make it follow the due lesson again while the due element exists, and the hand-out day + 7 days otherwise.

#### Scenario: Follows the cancelled lesson

- **WHEN** the homework is due on 2027-01-25 from its due lesson and the course's lesson on 2027-01-18 is cancelled, so the due lesson falls on 2027-01-26
- **THEN** it is due on 2027-01-26

#### Scenario: Typed by hand

- **WHEN** the teacher enters 2027-01-29 as its due date
- **THEN** it stays due on 2027-01-29 whatever the plan does

#### Scenario: Due element removed

- **WHEN** the due element is removed from the lesson plan while the homework is due on 2027-01-26 and visible from 2027-01-11
- **THEN** it stays due on 2027-01-26 until its hand-out day moves, and then it is due 7 days after the new hand-out day

#### Scenario: Handed out behind the due lesson

- **WHEN** the homework is due on 2027-01-25 from its due lesson and the teacher drags its hand-out brick into a lesson of 2027-02-01
- **THEN** it is due on 2027-02-08, and no longer follows the due lesson
