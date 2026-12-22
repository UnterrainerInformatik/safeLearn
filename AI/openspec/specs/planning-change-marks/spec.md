# planning-change-marks Specification

## Purpose
Tells a teacher who opens a curriculum, a lesson plan or a lesson log what was added or changed in it since their last visit, by a colleague or by an assistant over MCP, so that a shared or generated record can be checked without reading all of it.

## Requirements

### Requirement: A planning record keeps when and by whom an entry was last written

For each page and text entry of a lesson log, each note of its weeks, each entry of a lesson plan and each item of a curriculum except a divider, the server SHALL keep when it was added or its content last changed, by which user, and whether that was done on a page or through an MCP tool. Its content is its page or its text, its note, and in a lesson log its "up to" and "from".

Moving, reordering, pushing, pulling, marking as held, and a change of a page's name in the corpus SHALL NOT count as a change of an entry. Undo SHALL give an entry back what was kept for it before. A write that replaces a whole record or a whole lesson SHALL count an entry as unchanged when the record held one of the same content before, each earlier entry standing for one new entry only. An entry taken over from a lesson plan, and an entry of a copied lesson plan, SHALL count as added when it is taken over or copied.

What was written before this was kept SHALL have no time and SHALL never count as changed.

#### Scenario: A note is changed

- **WHEN** `mhuber` changes the note of `(04) Queries (PRES)` in the lesson of Monday 2027-01-11 on the page
- **THEN** that entry carries `mhuber`, the time of the change and that it was made on the page, and the lesson's other entries keep theirs

#### Scenario: A push changes no entry

- **WHEN** a teacher pushes a lesson log from Monday 2026-12-14 on, so that forty entries stand in other lessons
- **THEN** none of the forty counts as changed

#### Scenario: Undone

- **WHEN** a teacher changes a text entry and chooses Undo
- **THEN** the entry carries the author and time it had before

#### Scenario: A curriculum written as a whole

- **WHEN** a curriculum of forty items is replaced over MCP by the same forty items and two new ones
- **THEN** the two new items carry the time of that write, and the forty keep what was kept for them

### Requirement: A teacher's last visit of a planning page is kept

For each teacher, and for each curriculum, lesson plan and lesson log, the server SHALL keep when they last opened its page. An opening less than 30 minutes after the previous one SHALL belong to the same visit, so that a reload keeps the marks. *Since the last visit* SHALL mean since the last opening of the visit before the present one, and during a teacher's first visit of a record since its first opening. Reading a record over MCP, opening the students' preview and seeing a record named on another page SHALL NOT be a visit.

A teacher's visits SHALL be shown to nobody else, an admin included, and SHALL be deleted with the record they belong to.

#### Scenario: Reloading

- **WHEN** a teacher opens a lesson log on Monday at 08:00, whose last visit was on Friday, and reloads it at 08:10
- **THEN** both times the page marks what changed since Friday

#### Scenario: The next visit

- **WHEN** the same teacher opens it again on Monday at 14:00
- **THEN** the page marks what changed since 08:10

#### Scenario: Written while the page was open

- **WHEN** the teacher opened a lesson log at 08:00, an assistant writes into it at 08:20, and the teacher opens it again at 08:45
- **THEN** what the assistant wrote is marked

#### Scenario: A colleague asks

- **WHEN** another teacher reads the page or the answers behind it
- **THEN** nothing tells them when the first teacher was there

### Requirement: The page marks what was added or changed since the last visit

On the page of a curriculum, a lesson plan and a lesson log, for a teacher who may change the record, every entry added or changed since their last visit SHALL carry a mark with the word "New" when it was added and "Changed" otherwise, not by colour alone. The mark SHALL tell, on pointing at it, on focus and to assistive technology, by whom and when, and that it came from an assistant when it was made through an MCP tool. An entry the teacher last wrote on a page themselves SHALL NOT be marked; one written through an MCP tool in their own name SHALL be marked.

When a teacher opens a record for the first time nothing SHALL be marked. A lesson log of a closed school year and the students' page SHALL show no marks.

A mark SHALL stand in its brick's line without covering its text or its tools, SHALL NOT appear or go by pointing, and SHALL reach a contrast of at least 4.5:1 in light and in dark mode.

#### Scenario: Written by an assistant

- **WHEN** a teacher who opened the lesson log of `4BHIF WMC` yesterday has an assistant add `(02) Docker Compose (TECH)` to Monday 2027-01-11, and then opens the page
- **THEN** that brick reads "New" and tells the teacher's own name, the time and that an assistant wrote it

#### Scenario: Written by oneself on the page

- **WHEN** a teacher types a text entry into a lesson and opens the page again on the next day
- **THEN** that entry carries no mark

#### Scenario: A colleague changed a note

- **WHEN** `mhuber` changed the note of an item of the curriculum `WMC 4` since `amaier` last opened it, and `amaier` opens it
- **THEN** the item reads "Changed", with the name of `mhuber` and the time

#### Scenario: The first visit

- **WHEN** a teacher opens for the first time a curriculum a colleague wrote
- **THEN** nothing is marked and no line counts changes

#### Scenario: Written during the first visit

- **WHEN** a teacher creates a curriculum, has an assistant fill it over MCP and reloads its page ten minutes later
- **THEN** the items the assistant wrote read "New"

### Requirement: A line counts what changed and narrows to it

When entries are marked, a line above the record SHALL say how many were added or changed since the last visit, with that visit's date, and SHALL offer to show only these and to mark all as seen. Without marked entries the line SHALL NOT be shown.

Showing only these SHALL leave the lessons, weeks and blocks that hold a marked entry, a folded block with one unfolded, and SHALL say that the page is narrowed; the same control and Escape SHALL show everything again. Being narrowed SHALL NOT be remembered for the next opening. Marking all as seen SHALL remove the marks and the line at once and for later openings, for this teacher only, and SHALL change nothing in the record. The number and the outcome of both SHALL be announced to assistive technology.

#### Scenario: Five changes

- **WHEN** an assistant added four entries and changed one in a lesson log of 43 weeks since the teacher's visit of 18.12.
- **THEN** the line says that 5 entries were added or changed since 18.12., and "show only these" leaves the weeks that hold them

#### Scenario: Marked as seen

- **WHEN** the teacher chooses to mark all as seen and reloads the page
- **THEN** no entry is marked and the line is gone, while a colleague still sees their own marks

#### Scenario: Nothing changed

- **WHEN** nothing was written since the last visit
- **THEN** the page shows no such line
