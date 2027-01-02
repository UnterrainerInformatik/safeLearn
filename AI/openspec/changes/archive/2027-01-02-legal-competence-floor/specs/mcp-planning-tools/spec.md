## ADDED Requirements

### Requirement: The floor over MCP

A read-only tool `check_competence_floor` SHALL return what is below the floor (`legal-competence-floor`) for one study programme, named by its id, or for one curriculum, named by its id; a call that names neither or both SHALL be refused. For each curriculum it SHALL return its id and name, the number of its legal competences, whether it holds a line, and:

- its teachers' lines, each with `id`, name, owners, whether it is the default line, the classes that follow it as far as the caller sees them, and whether any class follows it;
- the classes planned for themselves in it today that have a class in the current school year, as far as the caller sees them, each with the class's id and name and the line it was copied from.

Each line and class SHALL carry `withoutCompetence`, the legal competences under which it holds no competence, and `notCarried`, those whose competences no block it uses covers, each legal competence with its id, number and name, and under `notCarried` its competences with label and name and, for each, the blocks that cover it and are not used with `left` or `notTaken`. Called for a programme it SHALL say, per legal competence listed, whether its grade is outside the programme's table of lessons, and SHALL return the same counts as the page's summary.

The tool SHALL be open to every teacher and refused to anybody else, SHALL change nothing, SHALL be listed among the tools that only read, and its description SHALL say what the floor is, that being below it refuses nothing, and that it says nothing of what a class has held or assessed.

#### Scenario: A programme

- **WHEN** a teacher's client calls `check_competence_floor` for `Informatik`, in which the line `Maier` of `WMC` holds no competence under `5.3`
- **THEN** the answer lists `WMC` with `Maier`, and `5.3` under `withoutCompetence` of `Maier`

#### Scenario: One curriculum

- **WHEN** the client calls it for the curriculum `WMC`
- **THEN** the answer holds `WMC` alone, with every line and the classes planned for themselves that the caller sees

#### Scenario: Done

- **WHEN** an assistant has given every legal competence of `POSE` a competence in `Standard` and let a used block cover one of each, and calls the tool for `POSE`
- **THEN** `Standard` carries an empty `withoutCompetence` and an empty `notCarried`

#### Scenario: Neither named

- **WHEN** the tool is called without a programme and without a curriculum
- **THEN** the call is refused and says what to name

#### Scenario: A student

- **WHEN** a student's client calls the tool
- **THEN** the call is refused
