## MODIFIED Requirements

### Requirement: A roster can be maintained during the year

A teacher entered in a class, or an admin, SHALL be able to add a student to the class's roster (from the class's directory unit or from the whole directory) and to remove one. Removing a student SHALL keep the grades and attempts already recorded for them in that class's courses, marked as belonging to a student who has left the roster. Removing a student SHALL take effect at once and SHALL be offered to be undone (`exam-ui-conventions`). Undoing SHALL put the student back as they were: on the roster since the same day, and a participant of the same sittings ahead, a retake included.

#### Scenario: A student changes class mid-year

- **WHEN** a teacher entered in `3AHIF` and `3BHIF` removes a student from `3AHIF` and adds them to `3BHIF`
- **THEN** their grades in `3AHIF`'s courses remain visible to the teachers of `3AHIF`, marked as left
- **AND** they appear in `3BHIF`'s courses from then on

#### Scenario: A teacher of another class

- **WHEN** a teacher not entered in `3AHIF` tries to add a student to its roster
- **THEN** the answer is `404` and the roster is unchanged

#### Scenario: Removed by mistake

- **WHEN** a teacher removes a student who is a participant of a make-up ahead as a retake, and chooses Undo
- **THEN** the student is on the roster with the same joining date and is a participant of that make-up again
