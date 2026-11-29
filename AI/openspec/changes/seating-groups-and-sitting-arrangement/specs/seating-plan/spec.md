## ADDED Requirements

### Requirement: A sitting can be seated differently from the class, for that sitting only

Every sitting, online or offline, of a course whose class has a seating plan SHALL have a seating arrangement. This includes a make-up, which has its own. The arrangement SHALL use the benches of the class's plan as they are now, and SHALL show the teacher's wall below the grid as the plan does. As long as no teacher has moved a student for the sitting, the arrangement SHALL be the class's seats, and SHALL follow every change to the class's plan.

A teacher who sees the sitting SHALL be able to drag students in the arrangement exactly as in the class's plan: onto a free seat, onto a taken seat to swap, and onto the list beside the grid to unseat. Benches SHALL NOT be moved, added or removed there. The first such move SHALL give the sitting its own seats: a copy of the class's seats at that moment, with the move applied. From then on, changes to the sitting's seats SHALL NOT change the class's plan, and changes to the class's seats SHALL NOT change the sitting's seats. A bench that the class's plan moves SHALL move in the sitting's arrangement with its students. A bench that it removes SHALL leave its students in the sitting without a seat. A student marked as left, or no longer on the roster, SHALL NOT be shown, and their seat SHALL count as free, as in the class's plan.

While the sitting has its own seats, its plan SHALL say so, with an explanation that the class's plan stays unchanged. It SHALL offer "Back to the class's plan", which drops the sitting's own seats after a second click. The sitting then follows the class's plan again. Each move SHALL be saved at once. A move that fails SHALL show the state the server holds and say that it was not saved.

The arrangement SHALL be seen and changed only by sessions that see the sitting as a teacher, and no student SHALL receive it by any route. In a closed school year the arrangement SHALL be shown but not changed. Deleting the sitting or the class SHALL delete the sitting's seats. A class without a seating plan SHALL give its sittings no arrangement.

#### Scenario: Two students absent, the others move up

- **WHEN** a teacher opens the plan of a sitting, and drags a student from the last row onto the free seat of an absent student in the front row
- **THEN** the sitting shows the student on the front seat and marks the arrangement as its own, while the class's plan still shows the student in the last row

#### Scenario: Before any move the sitting follows the class

- **WHEN** a sitting has no own seats, and a teacher swaps two students in the class's plan
- **THEN** the sitting's plan shows the two students swapped

#### Scenario: After a move the sitting keeps its seats

- **WHEN** a sitting has its own seats, and a teacher swaps two students in the class's plan
- **THEN** the sitting's plan still shows them on their seats of the sitting

#### Scenario: Back to the class's plan

- **WHEN** a teacher clicks "Back to the class's plan" twice on a sitting with its own seats
- **THEN** the sitting's plan shows the class's seats and no longer marks the arrangement as its own

#### Scenario: Benches stay where the room has them

- **WHEN** a teacher opens the plan of a sitting
- **THEN** students can be dragged, but no bench can be dragged, added or removed

#### Scenario: A make-up has its own arrangement

- **WHEN** a teacher rearranges the make-up of a test
- **THEN** the first sitting of the test keeps its arrangement

#### Scenario: No student sees it

- **WHEN** a student asks for the arrangement of a sitting they take part in
- **THEN** the answer is the same as for a sitting that does not exist

## MODIFIED Requirements

### Requirement: The plan is a grid of 12 × 9 cells with benches of two seats

The plan SHALL be a grid 12 cells wide and 9 cells high, with the front of the room, the teacher's wall, marked below it. The plan SHALL be read as the teacher sees the room from that wall: the left of the plan is the teacher's left. A bench SHALL always cover 2 cells side by side, each cell one seat, left and right. Benches SHALL NOT overlap and SHALL lie wholly within the grid. Any free cell may stay empty, so aisles and free rows between benches are possible. A new plan SHALL start with 4 rows of 5 benches each, the first in the grid row at the teacher's wall and the others in every other grid row from there, with every student of the class without a seat. A teacher SHALL be able to add a bench on free cells and to remove a bench, whose students then have no seat. A new bench SHALL go to the first free place, counted from the teacher's wall and left to right.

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

### Requirement: The live view can show the sitting on the seating plan

The live view of an online sitting whose class has a seating plan SHALL offer a switch between the list and the seating plan. It SHALL be shown to teachers only, never on the view for the class. The plan SHALL be the sitting's arrangement ("A sitting can be seated differently from the class, for that sitting only"), and it SHALL be rearranged there in the same way. On the plan, each seat of a participant SHALL show:
- their name, with their photo for a session holding `student-images`;
- their status by colour, using the module's row colours: not started neutral and dimmed, writing neutral, submitted green;
- a small bar with the clean share and its percentage while writing or after submission;
- once submitted, the grade;
- the amber mark when a sign was ever recorded;
- the red tint while a sign is current, exactly when the row in the list would be red.

The seats SHALL update as the list does, without reloading. A participant without a seat, or not on the class's roster, SHALL be listed beside the plan with the same figures. A student on the plan who is no participant of the sitting SHALL be shown dimmed without figures. Hovering a seat SHALL show the same explanations as the list. Every seat and every card beside the plan SHALL be sized from the start for the name, the bar and the grade, so no card grows or shrinks during the sitting. The switch SHALL be remembered by the browser.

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

### Requirement: The plan opens as a popup from the bar and the live view to find a student

Whenever the module's bar has a class chosen, it SHALL carry a button "Seating plan", drawn like the bar's other buttons. The teacher's page of a sitting, online or offline, SHALL carry the same button for the class of the sitting's course. The button SHALL open the plan as a popup over the page, read-only, with a search field that has the focus. From the bar it SHALL be the class's plan. From a sitting's page it SHALL be the sitting's arrangement. As the teacher types, every seated student whose name matches all typed parts SHALL be highlighted, and the others dimmed. The matching is case- and accent-insensitive, in any order, as the teacher search does. Esc or a click outside SHALL close the popup. The popup SHALL offer a link to the editable plan of the class. For a class without a plan, the popup SHALL say so and offer to create one.

#### Scenario: Where does she sit?

- **WHEN** a teacher in the live view clicks "Seating plan" and types "mai"
- **THEN** the popup shows the sitting's arrangement with every student named like "Maier" or "Maja" highlighted

#### Scenario: Closing

- **WHEN** the popup is open and the teacher presses Esc
- **THEN** the popup closes and the page under it is unchanged

#### Scenario: Moved for the sitting

- **WHEN** a student was moved for a sitting, and a teacher opens the popup from that sitting's page and types the student's name
- **THEN** the student is highlighted on their seat of the sitting, not on their seat in the class's plan
