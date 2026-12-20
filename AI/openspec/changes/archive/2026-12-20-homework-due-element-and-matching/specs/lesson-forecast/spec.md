## ADDED Requirements

### Requirement: A planned homework can have a due element in the lesson plan

A lesson plan entry SHALL be able to be the due element of a planned homework. It names the HW page and stands in a later lesson of the same semester than the page's first occurrence. It SHALL read "Due: <title>" on the lesson plan's page, in the colour of a task brick, and never as a page. A planned homework SHALL have at most one due element. A due element SHALL be refused when the lesson plan has no planned homework of that page before it in the same semester, or when the page already has one. Removing the planned homework's page from the lesson plan SHALL remove its due element too.

On the lesson plan's page, a planned homework's page SHALL offer "Set due …", which asks for a later lesson of its semester and places the due element there, or moves the existing one. The due element SHALL be moved and removed like any entry, but never in front of its planned homework.

#### Scenario: Due two weeks later

- **WHEN** `First Backend 3 - Queries (HW)` is first planned in lesson 39 of `WMC 4` and the teacher sets its due element in lesson 45
- **THEN** lesson 45 shows "Due: First Backend 3 - Queries"

#### Scenario: Not before its homework

- **WHEN** a due element of that page is put into lesson 37
- **THEN** it is refused, naming the page, and nothing changes

#### Scenario: The homework page removed

- **WHEN** the teacher removes the page from lesson 39
- **THEN** its due element in lesson 45 goes with it

### Requirement: A due element sets where the planned due brick stands and what the homework follows

When a planned homework has a due element, its planned due brick SHALL stand in the open lesson the due element's lesson plan lesson falls on, with that lesson's date as the due date, instead of hand-out day + 7 days. A due element SHALL take its lesson's place in the lesson plan's count, like a planned homework, and SHALL never be shown as a page. When the due element's lesson plan lesson falls on no dated lesson of the year, the planned due brick SHALL stand on hand-out day + 7 days as without a due element.

A homework created by taking over a planned homework with a due element SHALL be due on the date its due element's lesson falls on, and SHALL follow that lesson (`homework-handout`). Taking over the lesson that holds the due element SHALL fix the homework's due date to that lesson's date, put its due brick there and count the due element as covered. A due element whose homework does not exist yet SHALL stay where it is when its lesson is taken over.

#### Scenario: The planned due brick in the due lesson

- **WHEN** lesson 39 falls on 2027-01-11 and lesson 45 on 2027-01-25
- **THEN** the planned hand-out brick stands on 2027-01-11 with "due 25.01.2027", and the planned due brick on 2027-01-25

#### Scenario: Taken over, then a lesson cancelled

- **WHEN** lesson 39 is taken over on 2027-01-11 and a lesson before 2027-01-25 is then cancelled, so lesson 45 falls on 2027-01-26
- **THEN** the homework is due on 2027-01-26, in the gradebook, on its due brick and on its assignment

#### Scenario: The due lesson taken over

- **WHEN** the teacher takes over the lesson lesson 45 falls on
- **THEN** the homework stays due on that day, and a later shift of the plan no longer moves it

### Requirement: A planned homework is matched to an existing homework column from the lesson log

A teacher SHALL be able to give a homework column of the course without a handout the page of a planned homework, from that planned homework's hand-out brick in the lesson log ("Belongs to an existing homework …"). The dialog SHALL list the course's homework columns of the school year without a handout, with their names and due dates; columns whose name matches the page's title (ignoring case, spaces and punctuation) SHALL stand first and be marked. Choosing one SHALL set that column's handout to the page, keep its name, due date and visible-from day, and offer Undo. The planned homework SHALL then no longer be shown, as for every homework that holds the page. The action SHALL be offered only to a teacher who may change the course, and SHALL be absent when the course has no homework column without a handout.

#### Scenario: CDI 1 gets its handout

- **WHEN** 4BHIF's lesson log shows the planned homework `CDI 1 (HW)` and the course has the homework column `CDI 1` without a handout, and the teacher chooses it
- **THEN** `CDI 1` has the page as its handout, the planned homework is gone, and Undo brings both back

#### Scenario: No column without a handout

- **WHEN** every homework column of the course has a handout
- **THEN** the planned brick offers no such action
