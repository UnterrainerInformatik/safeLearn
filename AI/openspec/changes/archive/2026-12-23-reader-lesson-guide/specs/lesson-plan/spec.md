## ADDED Requirements

### Requirement: The students' plan feeds the reader's sidebar

The module SHALL answer the reader's pages with the courses of the signed-in user that have a plan, and with a span of one course's lesson log as that user may see it, for the reader's lesson log view (`reader-lesson-guide`). For a student the span SHALL hold exactly what the students' page of the plan shows that student for the same lessons, and the rule that a student is never told whether an entry is held SHALL hold here as well. The answer SHALL be given only to an authenticated session, SHALL treat a course that is not the user's as one that does not exist, and SHALL hold nothing of a closed school year.

#### Scenario: A student asks for their course

- **WHEN** a student of `4AHIF` asks for the current weeks of `WMC`
- **THEN** the answer holds the lessons, entries and links the students' page of that plan shows them for these weeks, and no field says that an entry is held

#### Scenario: A closed year

- **WHEN** the school year of a course has been closed
- **THEN** the course is not among the user's courses and a request for it is answered as for a course that does not exist

#### Scenario: Without a session

- **WHEN** the request comes without an authenticated session
- **THEN** it is refused as every request to the module is
