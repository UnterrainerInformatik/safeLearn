## ADDED Requirements

### Requirement: Not done on purpose over MCP

`get_lesson_log` SHALL list the pages and online tests that are not done on purpose in the course (`course-not-done`), apart from those done earlier, and SHALL carry `offered` on each page and online test of the curriculum it lists for the course. Every number a tool tells of what is not planned yet, of what a class held of a block (`get_class_curriculum`) and of the blocks open in a comparison (`compare_class_line`) SHALL count as the pages do, and `get_class_curriculum` and `compare_class_line` SHALL name, per block, the pages and online tests the class did not do on purpose.

A tool `set_not_done` SHALL mark and unmark a list of pages (`path`) and online tests (`setupId`) of the course's curriculum, with the rights and refusals of the page, all or nothing. It SHALL take no block. It SHALL answer what is not done and what is done earlier afterwards, SHALL be recorded with its author, and SHALL be listed among the tools that change data. Its description SHALL say how it differs from `set_done_earlier` - the class did not have the matter, nothing counts as held or covered -, that it does not cut the class loose from its line as `set_class_pages` does, and that marking takes "done earlier" away from the same page.

#### Scenario: Reading a lesson log

- **WHEN** a teacher's client calls `get_lesson_log` for `WMC` of `4BHIF`, in which `(06) Complex Deployment (PRES)` is not done
- **THEN** the answer lists that page as not done, and it is not among what is not planned yet

#### Scenario: Marking

- **WHEN** the teacher has agreed and the client calls `set_not_done` for the course of `4BHIF` with `Complex Deployment`
- **THEN** the page is not done in that course, `4BHIF` follows its line as before, and the answer lists the page

#### Scenario: A page the line does not use

- **WHEN** the client calls `set_not_done` with a page the course's line leaves out
- **THEN** nothing is stored, and the answer names the page and the reason

#### Scenario: A closed year

- **WHEN** the course's school year is closed
- **THEN** the call is refused with the reason
