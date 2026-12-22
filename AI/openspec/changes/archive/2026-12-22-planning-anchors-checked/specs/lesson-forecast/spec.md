## ADDED Requirements

### Requirement: A lesson plan says when a homework is due and which entry hands it out

On the lesson plan's page a planned homework's brick SHALL say when it is due: with a due element the number of the lesson that holds it, without one that it is due 7 days after it is handed out. For a user who may change the lesson plan these words SHALL open "Set due …".

Every later entry of the same homework page SHALL say that the homework is handed out in another lesson, with that lesson's number and, when it lies in the other semester, its semester. Its menu SHALL show "Set due …" disabled, with the reason in words that assistive technology reads too. An entry of any other page SHALL show neither the words nor the disabled action.

The words SHALL follow at once when an entry, a due element or a lesson is added, moved or removed: when the first entry of the page goes, the next one becomes the planned homework.

#### Scenario: A due lesson is set

- **WHEN** `CDI 1 (HW)` is first planned in lesson 9 of the first semester and its due element stands in lesson 12
- **THEN** its brick in lesson 9 says that it is due in lesson 12, and a click on these words opens "Set due …" with lesson 12 chosen

#### Scenario: No due lesson

- **WHEN** a teacher drags `REST with DB (HW)`, which the lesson plan does not hold yet, into lesson 36
- **THEN** its brick says that it is due 7 days later, and its menu offers "Set due …"

#### Scenario: The same homework again

- **WHEN** the teacher drags `CDI 1 (HW)` from the panel into lesson 1 of the second semester as well
- **THEN** that brick says that the homework is handed out in lesson 9 of the first semester, and "Set due …" stands in its menu disabled with that reason

#### Scenario: The first entry is removed

- **WHEN** the teacher then removes `CDI 1 (HW)` from lesson 9
- **THEN** the entry in the second semester is the planned homework, says that it is due 7 days later, and offers "Set due …"

#### Scenario: A reader

- **WHEN** a user who may not change the lesson plan opens it
- **THEN** the words are shown as plain text
