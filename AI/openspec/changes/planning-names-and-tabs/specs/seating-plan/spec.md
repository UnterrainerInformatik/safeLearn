## MODIFIED Requirements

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
