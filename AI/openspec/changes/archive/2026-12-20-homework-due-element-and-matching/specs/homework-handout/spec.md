## ADDED Requirements

### Requirement: A homework from a lesson plan with a due element follows its due lesson

A homework created by taking over a planned homework with a due element (`lesson-forecast`) SHALL be due on the date its due element's lesson plan lesson currently falls on in the course. It SHALL follow that date whenever the lesson log or the lesson plan is read or changed: lessons cancelled or given back, the plan pushed or pulled, entries taken over. Its gradebook column, due brick and assignment's deadline SHALL follow as for any change of the column's date. Moving its hand-out brick SHALL NOT change its due date.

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
