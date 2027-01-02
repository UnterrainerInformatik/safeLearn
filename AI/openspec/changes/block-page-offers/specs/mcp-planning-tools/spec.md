## ADDED Requirements

### Requirement: Offers among the pages of a block over MCP

The reads SHALL say what `block-page-offers` holds:

- `get_curriculum` SHALL carry on each page and online test `offered`, and for the line shown `used`, whether that line uses it. Without a line `used` SHALL say what the school's standard uses.
- `get_class_curriculum` with `curriculumId` SHALL carry the same on the items of each block for the layer shown.
- `get_lesson_log` SHALL carry, on each item of the curriculum it lists for the course, `used`, and for an item that is not used `reason` (`left` or `notTaken`). Every number a tool tells of what is not planned yet, and of what a class held of a block, SHALL count as the pages do.
- `compare_class_line` SHALL count the pages and online tests the compared line uses.

Tools that change data SHALL do what the pages do, with the rights and refusals of `block-page-offers`:

- The tool that writes a curriculum as a whole SHALL take and return `offered` on each page and online test: left out, an item of a page the block holds already SHALL stay what it is, and a new one SHALL be part of the standard. It SHALL accept `offered` on items from every teacher. A line's choice for a page the block still holds SHALL stay, and the choices for a page the block holds no more SHALL stay stored and count for nothing.
- `set_line_pages` SHALL take a line, a block, a list of pages (`path`) and online tests (`setupId`) of that block and `use`: `true` SHALL take an offer and use a page left out again, `false` SHALL give an offer back and leave a page of the standard out. It SHALL be open to those who may change the line, SHALL be all or nothing, and SHALL refuse a page the block does not hold, naming it. The answer SHALL say for each item whether the line then uses it.
- `set_class_pages` SHALL do the same for a class's planning of a subject, SHALL cut a class loose that still follows a line, and SHALL say so in its answer.

Each write SHALL be recorded with its author and listed among the tools that change data. The descriptions SHALL say that an offer counts for a course only once its line takes it, that every teacher may add one, and that `set_class_pages` for a class that follows a line cuts the class loose.

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with the line `Maier`, which takes the offer `Docker Lernstrecke` and leaves `Images` out
- **THEN** the Lernstrecke carries `offered: true` and `used: true`, and `Images` carries `offered: false` and `used: false`

#### Scenario: Reading a lesson log

- **WHEN** the client calls `get_lesson_log` for `WMC` of `4BHIF`, which follows `Standard`
- **THEN** the Lernstrecke carries `used: false` with the reason `notTaken`, and it is not among what is not planned yet

#### Scenario: Adding an offer with the whole write

- **WHEN** a teacher who is not an admin has agreed and the client writes `WMC` with the blocks as they are and one more page in `Docker` with `offered: true`
- **THEN** the page is an offer in `Docker`, and no line uses it

#### Scenario: Taking for a line

- **WHEN** an owner of `Maier` has agreed and the client calls `set_line_pages` for `Docker` with the Lernstrecke and `use: true`
- **THEN** `Maier` uses it, and the answer says so

#### Scenario: Leaving out for a class

- **WHEN** the teacher of `WMC` in `4BHIF` has agreed and the client calls `set_class_pages` for `Kubernetes` with `(06) Complex Deployment (PRES)` and `use: false`
- **THEN** `4BHIF` does not count that page, and the answer says that the call cut the class loose

#### Scenario: A page of another block

- **WHEN** a client calls `set_line_pages` for `Docker` with a page only `Kubernetes` holds
- **THEN** nothing is stored, and the answer names the page

#### Scenario: Not the owner

- **WHEN** a teacher who neither owns `Maier` nor is an admin calls `set_line_pages` for `Maier`
- **THEN** it is refused and names the owners
