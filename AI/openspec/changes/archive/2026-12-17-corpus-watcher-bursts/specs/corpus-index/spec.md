## ADDED Requirements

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
