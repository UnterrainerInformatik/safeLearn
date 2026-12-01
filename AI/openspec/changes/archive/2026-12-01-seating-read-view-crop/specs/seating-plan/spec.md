## ADDED Requirements

### Requirement: Where benches cannot be moved, the plan shows only the part of the room with benches

Every view of a seating plan or a sitting's arrangement in which benches cannot be moved SHALL draw only the smallest rectangle of cells that holds every bench. This covers the popup from the bar and from a sitting's page, the plan of a closed year, and the plan in a sitting's live view (also the attendance page's plan and the place where a sitting's arrangement is changed). Rows and columns at the edge that hold no bench SHALL NOT be drawn, on all four sides including the side at the teacher's wall. Rows and columns between benches SHALL stay, so aisles and free rows keep showing. Every bench SHALL keep its position relative to the others, and the left of the plan SHALL stay the teacher's left. The teacher's wall SHALL be marked below the drawn rows, as wide as they are. A cut plan SHALL NOT be stretched: a seat SHALL have the same size as in the full grid of the same view. A plan without a bench SHALL show a note saying so in place of the grid and the wall. The editable plan of an open year, where benches are placed, SHALL keep showing the full grid of 12 × 9 cells. The list of students without a seat beside the plan SHALL be unchanged.

#### Scenario: Benches in part of the room

- **WHEN** a class's plan has benches only in grid columns 3 to 8 and grid rows 2 to 5, counted from the teacher's wall, and a teacher opens it from the bar
- **THEN** the popup shows 6 columns and 4 rows, the bottom row is grid row 2 with the wall marked directly below it, and no empty row or column surrounds the benches

#### Scenario: A free row between benches stays

- **WHEN** a plan has benches in grid rows 0 and 2 and none in row 1
- **THEN** the popup shows three rows, with row 1 empty between the benches

#### Scenario: Same seat size

- **WHEN** a teacher opens the popup of a plan whose benches cover half of the room's columns
- **THEN** each seat in the popup is as wide and as high as in the popup of a plan with benches across the whole room

#### Scenario: The live view during a sitting

- **WHEN** a teacher switches a sitting's live view to the plan and the class's benches stand only in the back half of the room
- **THEN** the plan shows only the rows with benches above the wall, every seat keeps the live view's fixed size, and the teacher can still drag a student onto another seat

#### Scenario: A plan without benches

- **WHEN** a teacher removed every bench of a class's plan and opens it from the bar
- **THEN** the popup says that the plan has no benches, and lists the class's students as without a seat

#### Scenario: The editor keeps the whole room

- **WHEN** a teacher opens the editable plan of a class in an open year whose benches stand only in the back half
- **THEN** the full grid of 12 × 9 cells is shown, and a bench can be dragged into the empty front row
