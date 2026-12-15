## ADDED Requirements

### Requirement: A scan survives a corpus that changes under it

A scan SHALL complete when a file or folder below the corpus root disappears or cannot be read while the scan is running. It SHALL leave out what it could not read, SHALL log the path it left out, and SHALL index the rest of the corpus as usual.

A Markdown file left out SHALL be absent from everything the scan produces: the navigation tree, the resolution of links, the index entries, and the reported added and modified files. If the previous scan held the file, it SHALL be reported as removed. A later scan that can read the file SHALL index it and report it as added.

#### Scenario: A file disappears before it is read

- **WHEN** a scan has found a new Markdown file and the file is deleted before the scan reads it
- **THEN** the scan completes and every other file is indexed
- **AND** the deleted file is neither listed nor reported as added
- **AND** the log names it

#### Scenario: A known file disappears during the scan

- **WHEN** a file the previous scan held has changed, and it is deleted before the running scan reads it
- **THEN** the scan reports it as removed and not as modified

#### Scenario: A folder disappears while the corpus is walked

- **WHEN** a folder is moved away after the scan has listed its parent and before the scan lists the folder
- **THEN** the scan completes and indexes everything outside that folder

#### Scenario: The file comes back

- **WHEN** a file was left out of a scan and is readable again at the next scan
- **THEN** that scan indexes it and reports it as added

#### Scenario: A file exists but cannot be read

- **WHEN** a Markdown file exists and reading it fails for a reason other than its absence
- **THEN** the scan completes without that file and logs its path together with the reason

### Requirement: A failed automatic rescan does not end the application

Where automatic rescanning is switched on, neither a rescan that fails as a whole nor an error in watching the corpus SHALL end the application. The failure SHALL be logged, and the next change to the corpus SHALL trigger a rescan again. When the corpus root cannot be listed, the index of the last successful scan SHALL remain in place.

#### Scenario: The corpus root is unavailable for a moment

- **WHEN** a change triggers a rescan and the corpus root cannot be listed
- **THEN** the application keeps running and logs the failure
- **AND** the navigation tree still shows the state of the last successful scan

#### Scenario: A change after a failed rescan

- **WHEN** a rescan has failed and another corpus file changes afterwards
- **THEN** a new rescan runs

#### Scenario: Watching reports an error

- **WHEN** watching the corpus reports an error for a path
- **THEN** the application keeps running and logs the error

### Requirement: Unfinished uploads are not part of the corpus

A file whose name ends in `.ocTransferId<digits>.part`, as Nextcloud names an upload in progress, SHALL NOT trigger a rescan and SHALL NOT be indexed, neither as a page nor as an attachment. The finished file SHALL trigger a rescan under its final name.

#### Scenario: An upload is in progress

- **WHEN** Nextcloud creates `notes.md.ocTransferId123456.part` in the corpus
- **THEN** no rescan is triggered by it

#### Scenario: The upload finishes

- **WHEN** that file is renamed to `notes.md`
- **THEN** a rescan runs and `notes.md` is indexed

#### Scenario: A scan runs during an upload

- **WHEN** a scan runs for another reason while the temp file exists
- **THEN** the temp file is not indexed and not listed among the unreferenced attachments

#### Scenario: An ordinary file ending in .part

- **WHEN** the corpus holds an attachment named `archive.part`
- **THEN** it is indexed like any other attachment
