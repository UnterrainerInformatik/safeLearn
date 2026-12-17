# corpus-index Specification

## Purpose
Defines the in-memory index SafeLearn builds over the Markdown corpus in `md/`: what a scan puts in it, when an entry is read from disk again, and — because the index is what the navigation tree is built from — the rule that a file's whole-file permission directive is interpreted by one implementation no matter which part of the application is asking. `role-resolution` governs which roles a session holds and how a directive is evaluated against them; this capability governs where that evaluation is reached from and what it is given to work with.

## Requirements

### Requirement: A scan reads from disk only what changed

A scan of the corpus SHALL read a file's contents only when that file is new to the index or its modification time differs from the one recorded for it. For every other file the scan SHALL carry the previously derived metadata forward. Rebuilding the index SHALL NOT require opening files whose modification time says they are unchanged.

#### Scenario: One file of many is edited

- **WHEN** a single file in the corpus is changed and a scan follows
- **THEN** that file is read
- **AND** no unchanged file is opened by the scan

#### Scenario: The first scan after startup

- **WHEN** the application scans a corpus it holds no previous record of
- **THEN** every file is read, because none of them can be carried forward

#### Scenario: A file is removed

- **WHEN** a file that the index held is deleted and a scan follows
- **THEN** the index no longer holds an entry for it
- **AND** nothing carried forward keeps the removed file's metadata reachable

### Requirement: One implementation decides whether a session may see a file

Whether a session may see a file addressed by a whole-file permission directive SHALL be decided by a single implementation, called by every part of the application that needs the answer. No caller SHALL restate the rule — which roles a directive's time windows make active, that a directive with no active role hides the file from everyone, and how the resulting roles are tested against the session.

#### Scenario: The tree and the page agree

- **WHEN** a session is shown the navigation tree and then opens a file it lists
- **THEN** the file renders, rather than answering with a refusal
- **AND** for a file the tree does not list, opening it directly is refused

#### Scenario: The rule is changed

- **WHEN** the way a directive's active roles are determined is changed
- **THEN** the change takes effect for the navigation tree and for the rendered page together, because both reach the same implementation

#### Scenario: A directive is absent

- **WHEN** a file carries no whole-file directive
- **THEN** every authenticated session may see it, and it is listed for every session

### Requirement: A page follows the directive on disk, not the index

When a corpus file is requested, the application SHALL decide its whole-file visibility from the directive in the file as it is read for that request, not from the directive the last scan recorded. The shared implementation that decides whether a session may see a file SHALL therefore operate on a directive the caller has already parsed, so that the page and the navigation tree reach the same rule from their two sources.

#### Scenario: The index is not consulted for a page

- **WHEN** a file's directive is edited and a session requests that file before any scan has run
- **THEN** the response reflects the directive as it now stands on disk, not the one the index recorded

### Requirement: The index is a snapshot, and says so

The index SHALL be understood as the state of the corpus at the last scan. Where the application shows a session what exists — the navigation tree — it MAY answer from the index. Where the application decides whether to hand over content, it SHALL read the file. A deployment that has automatic rescanning switched off SHALL therefore show a navigation tree that can be older than the corpus, without that staleness ever granting access.

#### Scenario: A directive is tightened between scans

- **WHEN** a file that was visible to everyone is given a directive naming a role the session lacks, and no scan has run since
- **THEN** the file may still appear in that session's navigation tree
- **AND** opening it is refused

#### Scenario: A directive is relaxed between scans

- **WHEN** a directive is removed from a file and no scan has run since
- **THEN** a session that could not see it before may open it directly and receive it

### Requirement: The index holds what is needed to choose candidates, and no decision

Beyond the per-file metadata and the whole-file directive it already records, the index SHALL hold a file's text, the boundaries of its inline `@@@` blocks together with the directives parsed from them, and the attachments the file references together with the position of each reference in the file. It SHALL record those boundaries, directives and references as they are written, and SHALL NOT record any conclusion about which session may see them. What the index holds SHALL be usable only to decide which files are worth opening; the decision to hand over content, an attachment included, remains governed by the existing requirement that the file is read.

The existing rule that a scan reads from disk only what changed continues to apply to this content unchanged: it is derived when a file is read and carried forward otherwise. Which attachment a reference addresses depends on which attachments the corpus holds, so the index SHALL resolve the recorded references again on every scan, without opening the files.

#### Scenario: A file's blocks are recorded

- **WHEN** a scan reads a file containing inline `@@@` blocks
- **THEN** the index holds that file's text and the boundaries and parsed directives of those blocks
- **AND** it holds no statement about which roles may see any of them

#### Scenario: A file's attachment references are recorded

- **WHEN** a scan reads a file that embeds or links attachments
- **THEN** the index holds each reference with its position in the file
- **AND** it holds no statement about which roles may see any of them

#### Scenario: An attachment is added between scans

- **WHEN** a page embeds `![[new.png]]` before `new.png` exists, the file is then added to the corpus, and a scan follows
- **THEN** the index now resolves that reference to `new.png`, although the page itself was not opened by the scan

#### Scenario: An unchanged file is scanned again

- **WHEN** a scan runs over a corpus in which one file has changed
- **THEN** only that file's text, block boundaries and references are derived again
- **AND** every unchanged file's are carried forward without opening it

#### Scenario: What the index holds is used to choose candidates

- **WHEN** the application uses the index to find the files that could answer a query, or the files that reference a requested attachment
- **THEN** each file it selects is opened and decided upon by reading it
- **AND** no content and no attachment reaches a reader on the strength of the index alone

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

### Requirement: Many changes at once lead to few rescans

Where automatic rescanning is switched on, changes to the corpus SHALL be collected: a rescan SHALL start once no change has been seen for half a second, and at the latest five seconds after the first change of a burst. No two rescans SHALL run at the same time; changes seen while a rescan runs SHALL lead to exactly one more rescan after it. The log SHALL hold one line per burst and one per rescan, not one per change.

#### Scenario: Many pages move at once

- **WHEN** 188 pages are moved into new folders within a few seconds
- **THEN** a handful of rescans run, not one per change
- **AND** after the last of them the index holds every moved page under its new path

#### Scenario: A change while a rescan runs

- **WHEN** a file changes while a rescan is running
- **THEN** exactly one more rescan runs after it

### Requirement: A watcher that lost part of the corpus is repaired

After every automatic rescan, the application SHALL compare the folders and files on disk with those being watched. If something on disk is not watched, the application SHALL watch the corpus anew and rescan it once, and SHALL log how many paths were not watched. In addition, every ten minutes the application SHALL rescan the corpus and run the same comparison, without a change having been reported.

#### Scenario: A folder is no longer watched

- **WHEN** after a burst of changes an existing folder is no longer watched
- **THEN** the corpus is watched anew and rescanned
- **AND** a later change in that folder triggers a rescan

#### Scenario: A change that no event reported

- **WHEN** a corpus file changes and no event reports it
- **THEN** the index holds the change at the latest ten minutes later
