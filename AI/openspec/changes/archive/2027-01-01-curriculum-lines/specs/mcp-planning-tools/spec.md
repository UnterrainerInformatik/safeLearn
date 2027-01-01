## MODIFIED Requirements

### Requirement: Competences over MCP

The read-only tool that returns one curriculum SHALL also return the competences of one line of it (`curriculum-lines`) - the line named by `lineId`, the line or the own copy of the class named by `classId`, else the curriculum's default line - and SHALL name that line; it SHALL return them in order, each with its id, number, name, description and semester (`first`, `second` or `year`), for each block the competences it covers in that line, and for each page item and each online test the competences ticked on it in that line, an online test's told apart into derived and its own (`competences`). The tool that lists the curricula SHALL answer the number of lines of each, its default line, and the number of competences of that line.

A tool that changes data SHALL write the competences of a line as a whole, in the order sent, for the line named by `lineId` or for the class named by `classId` and `curriculumId`, which cuts the class loose when it still follows a line (`curriculum-lines`): an entry with the id of a competence of that line SHALL change that competence and keep its ticks, an entry without an id SHALL add one, and a competence of the line that is not sent SHALL be removed from it with its links and its ticks on pages and online tests. It SHALL be all or nothing: with a name that is refused, a description that is too long, an unknown semester, an id that is no competence of the line or more than 24 entries of a grade, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the line, the competences with their ids and, for each removed one, its name and the number of ticks that went with it, those on gradebook columns and results counted apart; for a class it SHALL say whether the call cut the class loose. Its description and the server's instructions SHALL say that a competence left out is removed with its ticks, and that the teacher is asked first.

A tool that changes data, `set_block_competences`, SHALL replace the competences one block covers in a line, addressed as above, SHALL refuse a block of another curriculum and a competence the line does not hold, and SHALL answer the links and the number of ticks that went with a removed link.

A tool that changes data SHALL set the ticks of a line, addressed as above, for the pages and online tests it names: each entry SHALL name a page by its path or an online test by its title, and the list of competences, by id, that replaces that page's ticks or that online test's own ticks; pages and online tests not named SHALL stay as they are. It SHALL be all or nothing: with a path that is no page item of the curriculum, a title that is no online test of it, an id that is no competence of the line, or a competence none of the page's or the test's blocks covers in the line, nothing SHALL be stored and the answer SHALL name every refused part, for the last with the blocks. An online test's derived competences SHALL NOT be writable.

The tool that writes a curriculum as a whole SHALL leave the lines, their competences, links and ticks as they are; a block that goes SHALL take its links with it.

The tool that reads SHALL be open to every teacher and refused to anybody else. The tools that write competences, links and ticks SHALL be open to whoever may change the line or the class's planning (`curriculum-lines`, "Who may change a line"), and SHALL refuse anybody else, naming the line's owners. A write SHALL be recorded with its author as the other planning writes are.

#### Scenario: Entering the official competences

- **WHEN** an LLM has read the official curriculum's text for the 7th and 8th semester and, after an owner of the line `Standard` agreed, writes four competences to `Standard` of `WMC`, two for each semester
- **THEN** the line holds the four in that order, and the answer carries their ids

#### Scenario: Correcting a name keeps the ticks

- **WHEN** the LLM sends the four competences again with their ids and another name for the second, which is ticked on nine pages
- **THEN** the second has the new name and its nine ticks

#### Scenario: One left out

- **WHEN** the LLM sends three of the four, leaving out one that is ticked on five pages
- **THEN** that competence is removed, and the answer names it with its five ticks

#### Scenario: Ticking forty pages

- **WHEN** the LLM sets the ticks of forty pages in `Standard` of `WMC` in one call, and one path is no item of the curriculum
- **THEN** nothing is stored, and the answer names that path

#### Scenario: A tick the block does not cover

- **WHEN** the LLM ticks `4.1.4` on a page of `JPA`, and `JPA` does not cover `4.1.4` in `Standard`
- **THEN** nothing is stored, and the answer names the page, the competence and `JPA`

#### Scenario: What a block covers

- **WHEN** the LLM calls `set_block_competences` for `Docker` in `Standard` with `4.1.4` and `4.2.5`
- **THEN** `Docker` covers the two in `Standard`

#### Scenario: For a class that follows

- **WHEN** the teacher of `WMC` in `4AHIF` has agreed and the LLM writes the competences for `classId` of `4AHIF`, which follows `Standard`
- **THEN** `4AHIF` is planned for itself with those competences, `Standard` is unchanged, and the answer says that the class was cut loose

#### Scenario: Not an owner

- **WHEN** a teacher who does not own `Standard` calls the tool that writes its competences
- **THEN** the call is refused, and the answer names the owners

#### Scenario: Replacing the curriculum's content

- **WHEN** the LLM writes `WMC 4` as a whole with reordered blocks
- **THEN** its competences are unchanged, and every page that is still an item carries its ticks

#### Scenario: A student's token

- **WHEN** a student calls one of these tools
- **THEN** the call is refused

### Requirement: The class curriculum over MCP

A read-only tool `get_class_curriculum` SHALL return the board (`class-curriculum`) of a programme's school standard, with `lineId` of a line, or with `classId` of a class: the subjects in order with the grades they are taught in; each block with its id, title, the school's grade and semester and, for a line and for a class, the grade and semester it is taught in there when that departs from the school; for a class, per subject the line it follows, or that it is planned for itself, since when and copied from which line, and the lines proposed for it; the needs between blocks; the blocks that stand before what they need and those in the same semester; and, for a class, per block what is held and what is assessed by `date`, today when it is left out. With `curriculumId` it SHALL also return that subject's legal competences and the competences of the layer shown, each competence with its label, its name and the blocks that cover it, and for a class planned for itself whether its copy words it differently than the line it was copied from, with that line's name, or holds it alone; for the school's standard it SHALL return no competences and SHALL name the default line. It SHALL be open to every teacher for the school's standard, for every line and for the classes the caller sees; another class SHALL be answered as not found.

Tools that change data SHALL do what the board does, with the rights and refusals of `class-curriculum`, "Who may change what":

- `set_class_block` SHALL place a block for a class in a grade and semester, or return it to the school's place, which cuts the class loose when it still follows a line, and SHALL answer where the block then stands for the class, whether the call cut the class loose, and the blocks that then stand before what they need.
- `set_line_block` SHALL do the same for a line.
- `set_class_line` SHALL let a class follow a line of one curriculum. For a class planned for itself it SHALL answer, without `confirm`, what the class would lose - the competences only the class holds with the number of ticks on gradebook columns and results, and the places in which it differs - and SHALL change nothing; with `confirm` it SHALL drop the class's copy and let the class follow the line.
- `set_block_needs` SHALL replace the blocks a block needs, SHALL be open to a session acting as an admin alone, and SHALL refuse a circle with the blocks of the circle.

There SHALL be no tool `set_class_competences` any more: a class's competences are written by the tool of "Competences over MCP" with `classId`.

Each write SHALL be recorded with its author, SHALL be listed among the tools that change data, and its description SHALL say whose layer it changes and that a write for a class that follows a line cuts the class loose. `set_class_line` with `confirm` SHALL be listed among the tools that cannot be undone. Every answer SHALL write a semester as a grade and `WS` or `SS`, or as the two numbers `grade` and `semester`, and never as `4.1`.

#### Scenario: Reading a class

- **WHEN** a teacher's client calls `get_class_curriculum` for `5CHIF`
- **THEN** the answer holds the subjects of `Informatik`, `Kubernetes` with the school's `4 SS` and the class's `5 WS`, and what `5CHIF` has held of each block today

#### Scenario: Moving a block for a class

- **WHEN** the teacher of `WMC` in `5CHIF` has agreed and the client calls `set_class_block` for `Kubernetes` with grade 5 and the first semester
- **THEN** `5CHIF` teaches it there, and the school's standard and the line `5CHIF` followed are unchanged

#### Scenario: Not the caller's subject

- **WHEN** that client calls `set_class_block` for a block of `DBI` in `5CHIF`
- **THEN** the call is refused, and nothing is stored

#### Scenario: A class the caller does not see

- **WHEN** a teacher not entered in `3AHIF` calls `get_class_curriculum` for it
- **THEN** the class is answered as not found

#### Scenario: Striking a competence

- **WHEN** the teacher of `WMC` in `5CHIF` has agreed and the client writes the competences of `WMC` for the `classId` of `5CHIF` without `5.2.4`
- **THEN** `5CHIF` no longer owes `5.2.4`, the answer names it as removed, and the line `5CHIF` was copied from keeps it

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_class_curriculum` with the `lineId` of `Maier`
- **THEN** the answer holds the subjects of the programme, the blocks of `WMC` where `Maier` places them and every other subject as the school has it

#### Scenario: Back to a line, asked first

- **WHEN** the client calls `set_class_line` for `WMC` of `5CHIF`, planned for itself, with the line `Standard` and without `confirm`
- **THEN** nothing changes, and the answer names what `5CHIF` would lose

#### Scenario: Back to a line

- **WHEN** the teacher has agreed and the client calls it again with `confirm`
- **THEN** `5CHIF` follows `Standard` and holds no copy

## ADDED Requirements

### Requirement: Lines over MCP

A read-only tool `list_lines` SHALL list the lines (`curriculum-lines`) of one curriculum, or of all: each with its `id`, name, curriculum, owners, the line it was copied from, whether it is the default line, the numbers of its competences and of the blocks it places elsewhere than the school, and the classes that follow it, as far as the caller sees them. A class's own copy SHALL NOT be listed there; it is read through the class.

Tools that change data SHALL do what the pages do, with the rights and refusals of `curriculum-lines`, "Who may change a line":

- `create_line` SHALL create a line in a curriculum with a name, empty or, with `copyOf`, as a copy of a line of the same curriculum, and SHALL answer its id; the caller SHALL become its owner.
- `update_line` SHALL change a line's name and replace its owners.
- `delete_line` SHALL delete a line and SHALL refuse one a class follows or that is the default line, naming the classes.
- `set_default_line` SHALL set a curriculum's default line and SHALL be open to a session acting as an admin alone.

Each write SHALL be recorded with its author and SHALL be listed among the tools that change data; `delete_line` SHALL be listed among those that cannot be undone. The tools' descriptions and the server's instructions SHALL call a line "line (German Vorlage)" and SHALL say in one place how the layers read: regulation, school, line, class.

#### Scenario: A line for a new colleague

- **WHEN** `gunter` has agreed and the client calls `create_line` for `WMC` with the name `Maier` and `copyOf` the line `Standard`, then `update_line` with the owners `gunter` and `amaier`
- **THEN** `WMC` holds `Maier` with what `Standard` holds, owned by the two

#### Scenario: Listing

- **WHEN** a teacher's client calls `list_lines` for `WMC`
- **THEN** the answer holds `Standard` as the default line and `Maier`, each with its owners and the classes that follow it, and no class's own copy

#### Scenario: A line in use

- **WHEN** the client calls `delete_line` for `Maier`, which `4AHIF` follows
- **THEN** the call is refused and names `4AHIF`

#### Scenario: A student's token

- **WHEN** a student calls one of these tools
- **THEN** the call is refused

### Requirement: A curriculum's names are changed over MCP

A tool that changes data, `rename_curriculum`, SHALL change the name, the full name, or both of one curriculum and nothing else of it, with the limits and refusals of `curriculum` for the two, and SHALL be open to a session acting as an admin alone. It SHALL be recorded with its author and listed among the tools that change data. The description of the tool that writes a curriculum as a whole SHALL point to it for a change of the names alone.

#### Scenario: A full name

- **WHEN** an admin has agreed and the client calls `rename_curriculum` for `WMC` with the full name `Webprogrammierung und Mobile Computing`
- **THEN** `WMC` carries that full name, and its blocks, items, lines and ticks are untouched

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls it
- **THEN** the call is refused
