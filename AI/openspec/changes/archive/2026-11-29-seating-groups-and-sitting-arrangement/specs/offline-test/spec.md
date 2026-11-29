## ADDED Requirements

### Requirement: The attendance page can show the sitting on the seating plan

The teacher's page of an offline sitting whose class has a seating plan SHALL offer a switch between the attendance table and the seating plan, as the live view of an online sitting does. The browser SHALL remember the choice. The plan SHALL be the sitting's arrangement (`seating-plan`, "A sitting can be seated differently from the class, for that sitting only"), and it SHALL be rearranged there. On the plan, each seat of a participant SHALL show:
- their name, with their photo for a session holding `student-images`;
- the control for present and absent;
- when the test has two groups, the two buttons for group A and group B, with the seat coloured by the group as the row is.

These controls SHALL save and take effect exactly as those of the table, and the table and the plan SHALL always show the same presence and group. An absent participant's seat SHALL be dimmed. A participant without a seat, or not on the class's roster, SHALL be listed beside the plan with the same controls. A student on the plan who is no participant of the sitting SHALL be shown dimmed without controls. A press on a control SHALL NOT start a drag. Every seat SHALL be sized from the start for the name and the controls, so no seat grows or shrinks when a control changes. Hovering a seat SHALL explain what its colour and its dimming mean. A short line above the plan SHALL say that dragging a student changes the seats for this sitting only. For a class without a seating plan the page SHALL show the table only, and its "Seating plan" button SHALL offer to create one.

#### Scenario: Marking an absent student on the plan

- **WHEN** a teacher switches the attendance page to the plan and marks the student on a front seat absent
- **THEN** that seat is dimmed, the table shows the student as absent, and the student is not shown the sitting

#### Scenario: Changing a group on the plan

- **WHEN** a test has two handouts and the teacher presses B on a seat
- **THEN** the seat takes the colour of group B, the table shows the student in group B, and it is kept on reload

#### Scenario: A participant without a seat

- **WHEN** a participant of the sitting has no seat in the sitting's arrangement
- **THEN** they are listed beside the plan with the controls for presence and group

### Requirement: Groups can be suggested from the seating plan

An offline sitting of a test with two groups, whose class has a seating plan, SHALL offer "Suggest groups from the seating plan" on its teacher's page, in both views. The suggestion SHALL use the sitting's arrangement. Each present participant with a seat SHALL be put in group A if they sit on the seat on the teacher's left, and in group B if they sit on the other seat of their bench. The teacher's left is seen from the teacher's wall, facing the class. On the plan, which shows that wall below the grid, it is the left-hand seat of a bench. A participant SHALL be put in their group by their seat, whether or not the other seat of the bench is taken. Absent participants, and participants without a seat, SHALL keep their group.

The button SHALL need a second click to apply, because it overwrites groups. It SHALL be offered whenever groups can be changed: before the start, during the window and after it. Each changed group SHALL be saved and take effect as a change of that participant's group in the table does, including the handout served during the window and the factor A:B that counts. After applying, the page SHALL say how many participants were put in group A, how many in group B, and how many kept their group because they are absent or have no seat. Every group SHALL stay changeable afterwards, in the table and on the plan.

Hovering the button SHALL explain the rule: the teacher's left seen from the teacher's wall, that this is the left-hand seat on the plan, that absent participants and those without a seat are left as they are, and that every group can be changed afterwards. For a test with fewer than two groups, or a class without a seating plan, the button SHALL NOT be offered.

#### Scenario: Two students on every bench

- **WHEN** a test has two handouts, every present participant has a seat, and the teacher clicks "Suggest groups from the seating plan" twice
- **THEN** every participant on the left-hand seat of a bench on the plan is in group A, every participant on the right-hand seat is in group B, and the page says how many are in each group

#### Scenario: An absent student and one without a seat

- **WHEN** one participant is absent in group A, another present participant has no seat in group A, and the teacher applies the suggestion
- **THEN** both stay in group A, and the page counts them among those who kept their group

#### Scenario: Alone on a bench

- **WHEN** a present participant sits on the right-hand seat on the plan and the other seat of the bench is free
- **THEN** the suggestion puts them in group B

#### Scenario: Correcting afterwards

- **WHEN** after the suggestion the teacher presses A on a participant the suggestion put in group B
- **THEN** that participant is in group A, and the others keep the suggested groups

#### Scenario: After the sitting has been rearranged

- **WHEN** a teacher drags a student onto another bench's left-hand seat for this sitting and then applies the suggestion
- **THEN** that student is put in group A by their seat in the sitting, not by their seat in the class's plan

#### Scenario: During the window

- **WHEN** the teacher applies the suggestion during the window and it moves a student from group A to group B
- **THEN** that student's next request for the handout is answered with handout B

#### Scenario: A single group

- **WHEN** an offline test has a single handout
- **THEN** the attendance page offers no group suggestion
