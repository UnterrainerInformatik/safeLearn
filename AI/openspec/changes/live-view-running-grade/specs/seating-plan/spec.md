## MODIFIED Requirements

### Requirement: The live view can show the sitting on the seating plan

The live view of an online sitting whose class has a seating plan SHALL offer a switch between the list and the seating plan. It SHALL be shown to teachers only, never on the view for the class. The plan SHALL be the sitting's arrangement ("A sitting can be seated differently from the class, for that sitting only"), and it SHALL be rearranged there in the same way. On the plan, each seat of a participant SHALL show:
- their name, with their photo for a session holding `student-images`;
- their status by colour, using the module's row colours: not started neutral and dimmed, writing neutral, submitted green;
- a small bar with the clean share and its percentage while writing or after submission;
- while writing, the grade so far, set apart from a final grade as in the list (`online-test`, "The live view shows a writing participant's grade so far"); once submitted, the grade;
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

#### Scenario: A writing student on the plan

- **WHEN** a seated student is writing and saves a correct answer
- **THEN** their seat shows their new grade so far within a few seconds, set apart as a grade so far, and the seat does not change its size
