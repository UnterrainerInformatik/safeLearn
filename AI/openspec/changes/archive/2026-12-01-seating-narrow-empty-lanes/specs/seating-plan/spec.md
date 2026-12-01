## MODIFIED Requirements

### Requirement: Where benches cannot be moved, the plan shows only the part of the room with benches

Every view of a seating plan or a sitting's arrangement in which benches cannot be moved SHALL draw only the smallest rectangle of cells that holds every bench. This covers the popup from the bar and from a sitting's page, the plan of a closed year, and the plan in a sitting's live view (also the attendance page's plan and the place where a sitting's arrangement is changed). Rows and columns at the edge that hold no bench SHALL NOT be drawn, on all four sides including the side at the teacher's wall. Rows and columns between benches SHALL stay, so aisles and free rows keep showing. A row inside the drawn rectangle that holds no bench across its whole width SHALL be drawn at about a third of a row's height, and a column inside it that no bench covers SHALL be drawn at about a third of a column's width. Every bench SHALL keep its position relative to the others, and the left of the plan SHALL stay the teacher's left. The teacher's wall SHALL be marked below the drawn rows, as wide as they are. A cut plan SHALL NOT be stretched: a seat SHALL have the same size as in the full grid of the same view. A plan without a bench SHALL show a note saying so in place of the grid and the wall. The editable plan of an open year, where benches are placed, SHALL keep showing the full grid of 12 × 9 cells, every cell at full size. The list of students without a seat beside the plan SHALL be unchanged.

#### Scenario: Benches in part of the room

- **WHEN** a class's plan has benches only in grid columns 3 to 8 and grid rows 2 to 5, counted from the teacher's wall, with no free row or column between them, and a teacher opens it from the bar
- **THEN** the popup shows 6 columns and 4 rows, the bottom row is grid row 2 with the wall marked directly below it, and no empty row or column surrounds the benches

#### Scenario: A free row between benches stays

- **WHEN** a plan has benches in grid rows 0 and 2 and none in row 1
- **THEN** the popup shows three rows, with row 1 empty between the benches and about a third as high as rows 0 and 2

#### Scenario: An aisle between benches stays as a narrow strip

- **WHEN** a plan has benches covering grid columns 0 to 3 and 5 to 8, and no bench covers column 4
- **THEN** the popup shows nine columns, with column 4 empty between the benches and about a third as wide as the others

#### Scenario: Same seat size

- **WHEN** a teacher opens the popup of a plan whose benches cover half of the room's columns, with an aisle between them
- **THEN** each seat in the popup is as wide and as high as in the popup of a plan with benches across the whole room

#### Scenario: The live view during a sitting

- **WHEN** a teacher switches a sitting's live view to the plan and the class's benches stand only in the back half of the room, with a free row between them
- **THEN** the plan shows only the rows with benches above the wall, the free row as a narrow strip, every seat keeps the live view's fixed size, and the teacher can still drag a student onto another seat

#### Scenario: A plan without benches

- **WHEN** a teacher removed every bench of a class's plan and opens it from the bar
- **THEN** the popup says that the plan has no benches, and lists the class's students as without a seat

#### Scenario: The editor keeps the whole room

- **WHEN** a teacher opens the editable plan of a class in an open year whose benches stand only in the back half, with a free row between them
- **THEN** the full grid of 12 × 9 cells is shown, every row at full height, and a bench can be dragged into the empty front row or the free row

### Requirement: The live view can show the sitting on the seating plan

The live view of an online sitting whose class has a seating plan SHALL offer a switch between the list and the seating plan. It SHALL be shown to teachers only, never on the view for the class. The plan SHALL be the sitting's arrangement ("A sitting can be seated differently from the class, for that sitting only"), and it SHALL be rearranged there in the same way. On the plan, each seat of a participant SHALL show:
- their name, with their photo for a session holding `student-images`;
- their status by colour, using the module's row colours: not started neutral and dimmed, writing neutral, submitted green;
- a small bar with the clean share and its percentage while writing or after submission;
- while writing, the grade so far, set apart from a final grade as in the list (`online-test`, "The live view shows a writing participant's grade so far"); once submitted, the grade;
- the amber mark when a sign was ever recorded;
- the red tint while a sign is current, exactly when the row in the list would be red.

The seats SHALL update as the list does, without reloading. A participant without a seat, or not on the class's roster, SHALL be listed beside the plan with the same figures. A student on the plan who is no participant of the sitting SHALL be shown dimmed without figures. Hovering a seat SHALL show the same explanations as the list. Every seat and every card beside the plan SHALL be sized from the start for the name, the bar and the grade, so no card grows or shrinks during the sitting. The seats and the cards beside the plan SHALL be compact, at about 80 % of the width and height they had before the change `seating-narrow-empty-lanes`, while name, bar, percentage and grade stay readable and are not cut off. The switch SHALL be remembered by the browser.

#### Scenario: Following a test on the plan

- **WHEN** a teacher switches the live view of a running sitting to the seating plan, and a seated student leaves full screen
- **THEN** that student's seat turns red with the next update, and shows the lower clean share

#### Scenario: A submitted student on the plan

- **WHEN** a seated student submits with grade 2
- **THEN** their seat turns green and shows the grade 2

#### Scenario: No plan for the class

- **WHEN** the class of a sitting has no seating plan
- **THEN** the live view shows the list only, and its "Seating plan" button offers to create one

#### Scenario: Moving a student during the sitting

- **WHEN** during a running sitting a teacher drags a writing student onto a free seat on the live view's plan
- **THEN** the student's seat shows there with their figures, keeps updating, and the class's plan is unchanged

#### Scenario: A writing student on the plan

- **WHEN** a seated student is writing and saves a correct answer
- **THEN** their seat shows their new grade so far within a few seconds, set apart as a grade so far, and the seat does not change its size

#### Scenario: Compact seats

- **WHEN** a teacher switches a sitting's live view to the plan, with or without photos
- **THEN** each seat is drawn at about 80 % of its former width and height, and a submitted student's name, bar, percentage and grade are all visible inside the seat without being cut off
