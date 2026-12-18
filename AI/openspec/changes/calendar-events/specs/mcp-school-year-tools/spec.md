## ADDED Requirements

### Requirement: Events over MCP

The tool that returns the calendar of a school year, a class or a course SHALL also return the events that level sees (`calendar-events`). Each event SHALL come with the level it belongs to, its first and last date, its kind (`matura-written`, `matura-oral`, `grade-deadline`, `other`) and its name: the name it was given, or else its kind's name in the caller's language.

A tool SHALL mark a range of dates with a kind of event, or clear that kind in a range, on one level. It SHALL follow the browser's rules and rights: the school's level is an admin's; a class's and a course's level belong to every teacher who sees the class; a closed year is refused; a range outside the school year is refused; and a grade deadline over more than one date is refused. Calling it again with the same arguments SHALL change nothing. It SHALL return the level's events after the call. The server's instructions SHALL name it as a tool that changes data.

#### Scenario: Reading a course's events

- **WHEN** a teacher's LLM asks for the calendar of `WMC` of `5AHIF`, and the school holds a grade deadline on 2027-06-25 and the class Matura written from 2027-05-03 to 2027-05-07
- **THEN** the answer lists both events, the one as the school's, the other as the class's, each with its kind and its name

#### Scenario: Entering the written Matura

- **WHEN** the LLM of a teacher of `5AHIF` marks 2027-05-03 to 2027-05-07 as `matura-written` for the class
- **THEN** the class holds that event, and the answer lists the class's events with it

#### Scenario: A teacher sets the school's grade deadline

- **WHEN** the LLM of a teacher who is not an admin marks a grade deadline for the school
- **THEN** the call is refused, and the school's events are unchanged
