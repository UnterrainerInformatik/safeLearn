# seating-plan Specification

## Purpose
A teacher keeps an optional seating plan per class: benches of two seats on a grid, with every student's name and, for sessions that may see them, their photo. The plan helps the teacher learn the names, shows a running sitting seat by seat, and answers "where does this student sit?" in one or two clicks.

## Requirements

### Requirement: A class has at most one seating plan, shared by its teachers

A class SHALL have no seating plan until a teacher who sees the class creates one. There SHALL be at most one plan per class. Every session that sees the class SHALL see and change the same plan: an admin, or a teacher entered in the class. A session that does not see the class SHALL get neither the plan nor any of its parts, and no student SHALL receive it by any route. A teacher who sees the class SHALL be able to delete the plan. Deleting the class SHALL delete its plan. In a closed school year the plan SHALL be shown but not changed.

#### Scenario: Two teachers share the plan

- **WHEN** a teacher entered in a class moves a student to another seat, and a second teacher entered in the class opens the plan afterwards
- **THEN** the second teacher sees the student on the new seat

#### Scenario: A teacher of another class

- **WHEN** a teacher not entered in a class asks for that class's seating plan
- **THEN** the answer is the same as for a class that does not exist

#### Scenario: A closed year

- **WHEN** a teacher opens the seating plan of a class in a closed school year
- **THEN** the plan is shown, and no bench or student can be moved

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

### Requirement: Benches and students are moved by dragging, and every move is saved

A teacher SHALL be able to drag a bench to free cells, and its students SHALL move with it. A teacher SHALL be able to drag a student onto any seat. If the seat is free, the student SHALL take it and leave their previous seat. If the seat is taken, the two students SHALL swap: the other student takes the dragged student's previous seat, or is left without a seat if the dragged student had none. A student dragged onto the list of those without a seat SHALL lose their seat. Each move SHALL be saved at once, without a separate save button. If saving fails, the plan SHALL show the state the server holds and say that the move was not saved.

#### Scenario: Swapping two students

- **WHEN** a teacher drags Anna onto the seat where Ben sits
- **THEN** Anna sits on that seat and Ben on Anna's previous seat, and after reloading the page both are still there

#### Scenario: Placing a student without a seat on a taken seat

- **WHEN** a teacher drags a student without a seat onto Ben's seat
- **THEN** the student sits there and Ben is among those without a seat

#### Scenario: Moving a bench

- **WHEN** a teacher drags a bench with two students two cells to the right onto free cells
- **THEN** the bench and both students are shown there, also after reloading

### Requirement: Students without a seat are listed beside the grid

The plan SHALL list beside the grid every student currently on the class's roster who has no seat, by name. A student added to the roster SHALL appear there. A student marked as left SHALL NOT appear on the plan any more, and their seat SHALL count as free. Every student on the plan SHALL be shown with their name, whatever the photo setting. In the editable plan the list SHALL stay in view beside the grid while the page scrolls, and scroll on its own when it is longer than the window, so a student from its end can be dragged onto any bench.

#### Scenario: A student joins

- **WHEN** a student is added to the class's roster after the plan was made
- **THEN** they appear among those without a seat

#### Scenario: A student leaves

- **WHEN** a seated student is marked as left the class
- **THEN** they are no longer shown, and their seat is free

### Requirement: The plan is shown with or without photos, always with names

The plan SHALL offer a switch between showing the students with photos and without. Without photos, each seat SHALL show the student's name. With photos, it SHALL show the photo, or the initials for a student without one, and the name below it. The switch SHALL be offered in the editable plan only, and only to a session holding `student-images`; photos SHALL follow the rules of `student-photos`. The read-only plans, the popup and the live view, SHALL always show the photos to such a session. A session without the role SHALL see names only. The browser SHALL remember the editor's choice per teacher. Hovering or focusing a photo on the plan SHALL show it enlarged, as everywhere else in the module.

#### Scenario: Without the role

- **WHEN** a teacher without `student-images` opens the plan
- **THEN** every seat shows the student's name, no photo is loaded, and no switch is offered

#### Scenario: With photos

- **WHEN** a teacher holding `student-images` switches the plan to photos
- **THEN** every seated student is shown with their photo or initials and their name

#### Scenario: Read-only with photos

- **WHEN** a teacher holding `student-images` opens the popup or the live view on the plan, with the editor switched to names
- **THEN** every seated student is shown with their photo or initials and their name, and no switch is offered

### Requirement: The plan opens as a popup from the bar and the live view to find a student

Whenever the module's bar has a class chosen, its Misc list SHALL hold an entry "Seating plan" (`exam-navigation`). A course's page SHALL carry a button "Seating plan" for the course's class, and so SHALL the teacher's page of a sitting, online or offline, for the class of the sitting's course. Each of them SHALL open the plan as a popup over the page, read-only, with a search field that has the focus. From the bar and from a course's page it SHALL be the class's plan. From a sitting's page it SHALL be the sitting's arrangement. As the teacher types, every seated student whose name matches all typed parts SHALL be highlighted, and the others dimmed. The matching is case- and accent-insensitive, in any order, as the teacher search does. Esc or a click outside SHALL close the popup. The popup SHALL offer a link to the editable plan of the class. For a class without a plan, the popup SHALL say so and offer to create one.

#### Scenario: Where does she sit?

- **WHEN** a teacher in the live view clicks "Seating plan" and types "mai"
- **THEN** the popup shows the sitting's arrangement with every student named like "Maier" or "Maja" highlighted

#### Scenario: From the bar

- **WHEN** a teacher with `4BHIF` chosen opens Misc and chooses Seating plan
- **THEN** the popup shows the plan of `4BHIF`, and the bar carries no separate Seating plan button

#### Scenario: Closing

- **WHEN** the popup is open and the teacher presses Esc
- **THEN** the popup closes and the page under it is unchanged

#### Scenario: Moved for the sitting

- **WHEN** a student was moved for a sitting, and a teacher opens the popup from that sitting's page and types the student's name
- **THEN** the student is highlighted on their seat of the sitting, not on their seat in the class's plan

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
