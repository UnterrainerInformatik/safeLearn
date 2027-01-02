## ADDED Requirements

### Requirement: The coverage forecast over MCP

A read-only tool `check_coverage_forecast` SHALL return the forecast of `coverage-forecast` for the classes of the current school year of one study programme, named by its id, or for one class, named by its id; a call that names neither or both SHALL be refused. With a class it MAY name a curriculum to return that subject alone. Only classes the caller sees SHALL be returned or counted, and a class the caller does not see SHALL be refused as one that does not exist. A class of another school year SHALL be refused with the reason.

Per class and subject it SHALL return the class's and the curriculum's id and name; its courses, each with id, subject, the lesson plan chosen or none, and the lessons left; each legal competence of this year with id, number, name, its state, and its competences not assessed with label and name; for one not taught any more its blocks with their reason and semester and the blocks of later grades that cover it too; those open from earlier years with the school year and whether something was taught; and the grades nothing is known of. For a programme it SHALL return the same counts as the page's section.

The tool SHALL be open to every teacher and refused to anybody else, SHALL change nothing, and SHALL be listed among the tools that only read. Its description SHALL say what each state means, that the forecast reaches to the end of the current school year, that without a lesson plan nothing is forecast, and how it differs from `check_competence_floor`.

#### Scenario: A class

- **WHEN** a teacher's client calls `check_coverage_forecast` for `4BHIF`, in which `4.3` of `WMC` is not taught any more because `Android & Kotlin` finds no room in the second semester
- **THEN** the answer holds `WMC` with `4.3` in that state, and `Android & Kotlin` with the reason and the semester

#### Scenario: A programme

- **WHEN** the client calls it for `Informatik`
- **THEN** the answer holds the classes the caller sees, and the counts of the page Coverage for that caller

#### Scenario: Without a lesson plan

- **WHEN** the client calls it for `4AHIF`, whose course of `WMC` chose no lesson plan
- **THEN** the course names no lesson plan and the lessons left, and no legal competence of it is told as not taught any more

#### Scenario: Neither named

- **WHEN** the tool is called without a programme and without a class
- **THEN** the call is refused and says what to name

#### Scenario: A student

- **WHEN** a student's client calls the tool
- **THEN** the call is refused
