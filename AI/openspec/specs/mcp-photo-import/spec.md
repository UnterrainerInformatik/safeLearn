# mcp-photo-import Specification

## Purpose

Lets the LLM of a teacher holding `student-images` import student photos from WebUntis end to end with a core skill, without image data ever passing through the model: tools steer the import, the file goes straight from disk to the instance.

## Requirements

### Requirement: Image data never travels through tools

Starting an import SHALL return an upload URL with a one-time token, valid for 15 minutes; the export file SHALL be sent there directly. No tool SHALL take image data as an argument, and no tool result and no upload answer SHALL contain image data or a student's name. Results SHALL give counts per class (matched, ambiguous, unmatched, failed, replacing an existing photo) and, for ambiguous photos only, a key with the candidate usernames.

#### Scenario: Reading an import

- **WHEN** the LLM reads an uploaded import of three classes
- **THEN** it receives counts per class and the ambiguous keys with usernames, and no names or images

#### Scenario: Expired token

- **WHEN** the file is sent after the 15 minutes
- **THEN** the upload is refused and nothing is held

### Requirement: Nothing is stored before confirmation

Confirming an import SHALL store the matched photos and the ambiguous ones with a chosen username, in one step, report how many were stored and skipped, and discard the import. A second confirmation SHALL be refused as not found. Discarding SHALL drop the import without storing anything.

#### Scenario: Confirm with a choice

- **WHEN** the LLM confirms an import with 28 matched photos and a choice for one of two ambiguous ones
- **THEN** 29 photos are stored, one is skipped, and the import is gone

### Requirement: A core skill runs the whole WebUntis import

The core skill `import-student-photos` SHALL check that the instance tools are available and the caller may import, collect the chosen classes' photos in the teacher's signed-in WebUntis tab with the project's export script, upload the export file through the one-time URL, show the teacher the counts and ask about ambiguous photos, confirm only after the teacher agrees, and delete the local export file afterwards. The skill's copy of the export script SHALL be identical to the project's.

#### Scenario: The script copy drifts

- **WHEN** the project's export script changes and the skill's copy does not
- **THEN** the content verification fails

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
