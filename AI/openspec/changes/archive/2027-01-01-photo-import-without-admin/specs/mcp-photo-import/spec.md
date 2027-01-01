## RENAMED Requirements

- FROM: `### Requirement: Only a photo admin may import over MCP`
- TO: `### Requirement: Only a teacher holding student-images may import over MCP`

## MODIFIED Requirements

### Requirement: Only a teacher holding student-images may import over MCP

Every photo import tool SHALL refuse with `403` a caller who does not act as a teacher or does not hold `student-images`. Acting as an admin SHALL NOT be needed. A caller who is no admin SHALL import only for students of their own classes, as the import page defines them (`student-photos`): the matching considers only those students, and confirming SHALL store no photo for a student outside. Where a photo to be stored is no longer within the caller's classes at confirmation, the confirmation SHALL be refused with `403` and store nothing. A caller acting as an admin and holding `student-images` SHALL import for every student.

#### Scenario: A teacher without admin

- **WHEN** a teacher holding `student-images` but not acting as an admin, entered in `5AHIF`, starts a photo import, uploads an export of 5AHIF and confirms
- **THEN** every call is accepted and the photos of the students on the roster of `5AHIF` are stored

#### Scenario: A teacher without the role

- **WHEN** a teacher not holding `student-images` starts a photo import
- **THEN** the call is refused with `403`

#### Scenario: An admin without the role

- **WHEN** an admin not holding `student-images` starts a photo import
- **THEN** the call is refused with `403`

#### Scenario: Another class in the export

- **WHEN** a teacher who is no admin reads an uploaded import that holds photos of a class they are not entered in
- **THEN** those photos are counted as unmatched, no candidate outside the teacher's classes is named, and confirming stores none of them

#### Scenario: Taken out of the class before confirming

- **WHEN** a teacher who is no admin uploads an export of `5AHIF`, is then removed from `5AHIF`, and confirms
- **THEN** the confirmation is refused with `403` and no photo is stored
