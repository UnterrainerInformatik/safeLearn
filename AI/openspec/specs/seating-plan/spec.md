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

The plan SHALL be a grid 12 cells wide and 9 cells high, with the front of the room marked above it. A bench SHALL always cover 2 cells side by side, each cell one seat, left and right. Benches SHALL NOT overlap and SHALL lie wholly within the grid. Any free cell may stay empty, so aisles and free rows between benches are possible. A new plan SHALL start with 4 rows of 5 benches each, rows in every other grid row from the front, and every student of the class without a seat. A teacher SHALL be able to add a bench on free cells and to remove a bench, whose students then have no seat.

#### Scenario: A new plan

- **WHEN** a teacher creates the seating plan of a class with 23 students
- **THEN** the plan shows 20 benches in 4 rows of 5, with a free grid row between the rows, and all 23 students among those without a seat

#### Scenario: A bench cannot overlap another

- **WHEN** a teacher drops a bench so that it would cover a cell of another bench or lie partly outside the grid
- **THEN** the bench returns to where it was, and nothing is saved

#### Scenario: Removing a bench

- **WHEN** a teacher removes a bench with two students
- **THEN** both students appear among those without a seat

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

Whenever the module's bar has a class chosen, it SHALL carry a button "Seating plan", drawn like the bar's other buttons. The live view of an online sitting SHALL carry the same button for the class of the sitting's course. The button SHALL open the class's plan as a popup over the page, read-only, with a search field that has the focus. As the teacher types, every seated student whose name matches all typed parts SHALL be highlighted, and the others dimmed. The matching is case- and accent-insensitive, in any order, as the teacher search does. Esc or a click outside SHALL close the popup. The popup SHALL offer a link to the editable plan. For a class without a plan, the popup SHALL say so and offer to create one.

#### Scenario: Where does she sit?

- **WHEN** a teacher in the live view clicks "Seating plan" and types "mai"
- **THEN** the popup shows the class's plan with every student named like "Maier" or "Maja" highlighted

#### Scenario: Closing

- **WHEN** the popup is open and the teacher presses Esc
- **THEN** the popup closes and the page under it is unchanged

### Requirement: The live view can show the sitting on the seating plan

The live view of an online sitting whose class has a seating plan SHALL offer a switch between the list and the seating plan. It SHALL be shown to teachers only, never on the view for the class. On the plan, each seat of a participant SHALL show:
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
