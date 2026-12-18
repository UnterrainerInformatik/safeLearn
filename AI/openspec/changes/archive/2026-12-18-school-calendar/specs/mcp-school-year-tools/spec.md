## ADDED Requirements

### Requirement: The calendar over MCP

A tool SHALL return the calendar (`school-calendar`) of a school year, of a class or of a course: the time off that level sees, each entry with the level it belongs to, its first and last date, its periods when it does not cover whole days, its kind, and its name — the name given to it, or else the name of the holiday in the caller's language. For a class or a course, with periods configured, the tool SHALL also return the dated lessons (`course-timetable`) within a range of dates the caller may give — by default from today through the 27 days after, and never more than 366 days: for each, the date, the period with its start and end in Vienna clock time, the course, the teacher's username, the name the lesson is shown by, and whether it is cancelled, with the entry that cancels it.

A tool SHALL mark a range off or clear it on one level, with the browser's rules and rights: the school's level is an admin's, a class's and a course's level is every teacher's who sees the class, a closed year is refused, a range outside the school year is refused, and periods are accepted on a single date only and only with periods configured. Calling it again with the same arguments SHALL change nothing.

A tool SHALL set a school year's federal state and fill in its holidays, as an admin does in the browser, and SHALL be refused for anyone else.

The two tools that change data SHALL be named as such in the server's instructions, and the tools SHALL report what they changed: the level's entries after the call.

#### Scenario: The next lesson after the holidays

- **WHEN** a teacher's LLM asks for the calendar of the course `WMC` of `4BHIF` from 2026-12-21 to 2027-01-15, in which the teacher has entered Monday, period 2, and the Christmas break runs from 2026-12-24 to 2027-01-06
- **THEN** the answer lists the lessons of 2026-12-21, 2026-12-28, 2027-01-04 and 2027-01-11, the two in between marked as cancelled by the Christmas break, and the break among the entries as the school's

#### Scenario: Marking a class's week

- **WHEN** the LLM of a teacher of `4BHIF` marks 2027-03-01 to 2027-03-05 off for the class with the name `Ski course`
- **THEN** the class's calendar holds that entry, and the answer lists the class's entries with it

#### Scenario: Marking twice

- **WHEN** the LLM sends the same call again
- **THEN** the class still holds that entry once

#### Scenario: A teacher marks the school's level

- **WHEN** the LLM of a teacher who is not an admin marks a day off for the school
- **THEN** the call is refused, and the calendar is unchanged

#### Scenario: Periods across two days

- **WHEN** the LLM marks periods 5 to 8 from 2027-01-12 to 2027-01-13
- **THEN** the call is refused, saying that periods need a single date

#### Scenario: Filling in the holidays

- **WHEN** an admin's LLM fills in the holidays of `2027/28` with the federal state Upper Austria
- **THEN** the year has that federal state, and reading its calendar returns its public holidays and school holidays
