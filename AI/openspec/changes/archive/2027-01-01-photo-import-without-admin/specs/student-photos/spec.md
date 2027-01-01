## RENAMED Requirements

- FROM: `### Requirement: An admin imports photos and confirms the matching before anything is stored`
- TO: `### Requirement: A teacher holding student-images imports photos and confirms the matching before anything is stored`

- FROM: `### Requirement: An admin sees and removes the photos the module holds`
- TO: `### Requirement: The import page shows the photos held, and an admin removes them`

## MODIFIED Requirements

### Requirement: A teacher holding student-images imports photos and confirms the matching before anything is stored

The module SHALL offer an import page to a session that acts as a teacher **and** holds `student-images`, and to nobody else. Acting as an admin SHALL NOT be needed, and SHALL NOT be enough without the role. It SHALL accept either the export file of the WebUntis tool or a set of JPEG or PNG files. Image files SHALL be scaled down in the browser to at most 600 px on their longer side before upload. The page SHALL match every photo to a directory person who is not a teacher:

- a file whose name without extension equals a directory username SHALL match that username;
- otherwise the class, family name and given name SHALL match a directory person of that class, ignoring case, accents and the order of several given names.

A session that is no admin SHALL import only for students of its own classes: a student on the roster of a class the session sees (`class-teachers`), a roster entry marked as left included, which is the students whose photo the photo route serves it. For such a session the matching SHALL consider only those students: a photo that fits only a student outside SHALL be listed as matching nobody, and a photo that fits several people SHALL offer only those of its classes. The server SHALL refuse to store a photo for a student outside with `403`, whatever the page sent. A session acting as an admin and holding `student-images` SHALL import for every student of the directory.

Before storing anything, the page SHALL show three lists: what matched one person, what matched several people (with those people to choose from) and what matched nobody. Only the matches the teacher confirms SHALL be stored. An ambiguous photo SHALL be stored only after the teacher has picked its person. An unmatched one SHALL never be stored. The page SHALL report how many photos were stored.

#### Scenario: A clean import

- **WHEN** an admin uploads an export of class 5AHIF in which every student matches exactly one directory person of `5ahif`
- **THEN** the page lists them all as matched
- **AND** confirming stores one photo per student and reports the number stored

#### Scenario: Two students with the same name

- **WHEN** an export holds a photo whose class and name fit two directory people
- **THEN** the page lists it as ambiguous with both people to choose from
- **AND** it is stored only after the teacher picks one, and then only for that person

#### Scenario: A student the directory does not know

- **WHEN** an export holds a photo whose class and name fit no directory person
- **THEN** the page lists it as unmatched, and confirming the import does not store it

#### Scenario: A file named after a username

- **WHEN** an admin uploads `mmuster.jpg` and `mmuster` is a directory username
- **THEN** the page matches it to `mmuster` without looking at class or name

#### Scenario: A teacher who is no admin

- **WHEN** a session holding `student-images`, acting as a teacher but not as an admin and entered in `5AHIF`, uploads an export of 5AHIF whose students are on that class's roster
- **THEN** the page opens, lists them as matched, and confirming stores one photo per student

#### Scenario: A teacher who is no admin uploads another class

- **WHEN** that session uploads an export of 4BHIF, a class it is not entered in, whose students are on no roster it sees
- **THEN** the page lists every photo as unmatched and stores nothing

#### Scenario: A forged store request for another class

- **WHEN** that session sends the store request for `mmuster`, who is on no roster of a class it sees
- **THEN** the answer is `403` and no photo is stored for `mmuster`

#### Scenario: A teacher without the role

- **WHEN** a session acting as a teacher but not holding `student-images` opens the import page or calls its routes
- **THEN** the page is answered as a path with nothing behind it, and the routes answer `403`

#### Scenario: An admin without the role

- **WHEN** a session acting as an admin but not holding `student-images` opens the import page or calls its routes
- **THEN** the page is answered as a path with nothing behind it, and the routes answer `403`

#### Scenario: A teacher in the student view

- **WHEN** a session holding `student-images` that has switched to the student view opens the import page or calls its routes
- **THEN** the page is answered as a path with nothing behind it, and the routes answer `403`

#### Scenario: A teacher in the directory

- **WHEN** an export holds a photo whose class and name match only a teacher
- **THEN** the page lists it as unmatched

### Requirement: The import page shows the photos held, and an admin removes them

The import page SHALL show how many photos the module holds, per class of the directory. To a session that is no admin it SHALL count only the photos of students of its own classes, as the import defines them, in the total and per class.

To an admin it SHALL also list the usernames whose photo has no person in the directory any more, as their count and, on request, their usernames, and it SHALL let the admin delete those photos, the photos of one class, or all photos, each after a confirmation that states how many photos will be deleted. A session that is no admin SHALL NOT be told of photos without a person, SHALL be offered no deletion, and SHALL receive `403` from the deletion whatever it sends. Replacing a student's photo by importing a new one is not a deletion and stays open to the teacher.

A deleted photo SHALL no longer be served from that moment on. It SHALL leave the module's backups only as they rotate, and the page SHALL say so.

#### Scenario: A student has left the school

- **WHEN** a photo is held for a username the directory no longer holds
- **THEN** the page counts it, for an admin, among the photos without a person
- **AND** deleting them removes that photo, and its route answers `404` from then on

#### Scenario: Deleting a class's photos

- **WHEN** an admin deletes the photos of class `5ahif` and confirms the stated number
- **THEN** no member of `5ahif` has a photo any more, and the photos of other classes are unchanged

#### Scenario: What a teacher who is no admin is shown

- **WHEN** a session holding `student-images`, no admin and entered in `5AHIF` only, opens the import page while photos are held for students of `5AHIF` and of `4BHIF`
- **THEN** the page counts the photos of the students of `5AHIF` only, names no photos without a person and offers no deletion

#### Scenario: A teacher who is no admin calls the deletion

- **WHEN** that session sends the deletion of the photos of `5ahif`
- **THEN** the answer is `403` and every photo stays

### Requirement: Photos can be imported through a one-time upload for MCP

Besides the import page, the module SHALL accept a WebUntis export through an import started over MCP (`mcp-photo-import`). Such an import SHALL be bound to the person who started it, SHALL be usable for one upload within 15 minutes, and SHALL be authorized by its random token alone. The uploaded file SHALL go through the same checks per photo (format, at most 600 px, at most 256 KB) and the same matching as the import page, within the same students: for an import started by a person who is no admin, only students of that person's own classes. Nothing SHALL be stored before the person who started the import confirms it; an ambiguous photo SHALL be stored only for the person chosen for it, an unmatched or failed one never. The held import SHALL be discarded after confirmation, on discard, or when it expires, and SHALL never be written into the corpus.

#### Scenario: Upload and confirm

- **WHEN** an admin holding `student-images` starts an import, uploads an export of 5AHIF in which every photo matches, and confirms
- **THEN** one photo per student is stored, the same as through the import page

#### Scenario: A teacher's import holds another class

- **WHEN** a teacher holding `student-images`, no admin and entered in `5AHIF` only, starts an import and uploads an export of 5AHIF and 4BHIF
- **THEN** the photos of the students on the roster of `5AHIF` are matched and those of 4BHIF are counted as unmatched
- **AND** confirming stores the photos of `5AHIF` only

#### Scenario: Token used twice

- **WHEN** a second upload is sent to the same upload URL
- **THEN** it is refused and the first upload's import stays as it was

#### Scenario: An oversized photo

- **WHEN** an export holds one photo of 400 KB among valid ones
- **THEN** that photo is counted as failed and the others are matched as usual
