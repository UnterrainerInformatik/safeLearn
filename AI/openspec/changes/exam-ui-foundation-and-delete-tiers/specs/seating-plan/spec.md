## MODIFIED Requirements

### Requirement: The plan is a grid of 12 × 9 cells with benches of two seats

The plan SHALL be a grid 12 cells wide and 9 cells high, with the front of the room, the teacher's wall, marked below it. The plan SHALL be read as the teacher sees the room from that wall: the left of the plan is the teacher's left. A bench SHALL always cover 2 cells side by side, each cell one seat, left and right. Benches SHALL NOT overlap and SHALL lie wholly within the grid. Any free cell may stay empty, so aisles and free rows between benches are possible. A new plan SHALL start with 4 rows of 5 benches each, the first in the grid row at the teacher's wall and the others in every other grid row from there, with every student of the class without a seat. A teacher SHALL be able to add a bench on free cells and to remove a bench, whose students then have no seat. Removing a bench SHALL take effect at once and SHALL be offered to be undone (`exam-ui-conventions`). Undoing SHALL put the bench back in its place with its students, in the class's plan and in the arrangements of sittings that had their own seats; a student seated elsewhere in the meantime SHALL keep the new seat. It SHALL be refused when another bench stands there by then. A new bench SHALL go to the first free place, counted from the teacher's wall and left to right.

#### Scenario: A new plan

- **WHEN** a teacher creates the seating plan of a class with 23 students
- **THEN** the plan shows 20 benches in 4 rows of 5, the first row at the teacher's wall below the grid and a free grid row between the rows, and all 23 students among those without a seat

#### Scenario: The teacher's wall is below

- **WHEN** a teacher opens any seating plan
- **THEN** the teacher's wall is marked "Teacher" below the grid, the first row is the bottom row and the last row the top row, and no marker is shown above the grid

#### Scenario: A bench cannot overlap another

- **WHEN** a teacher drops a bench so that it would cover a cell of another bench or lie partly outside the grid
- **THEN** the bench returns to where it was, and nothing is saved

#### Scenario: Removing a bench

- **WHEN** a teacher removes a bench with two students
- **THEN** both students appear among those without a seat

#### Scenario: A bench removed by mistake

- **WHEN** a teacher removes a bench with two students and chooses Undo
- **THEN** the bench is back in its place and both students sit on it as before

#### Scenario: The place is taken

- **WHEN** a teacher removes a bench, moves another one to its place and then chooses Undo
- **THEN** the undo is refused with the reason, and the plan stays as it is
