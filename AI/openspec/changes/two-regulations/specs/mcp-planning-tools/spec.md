## ADDED Requirements

### Requirement: Regulations over MCP

A tool `start_regulation` that changes data SHALL do what the step on the page does (`regulations`, "An admin starts a regulation in one step"): with a starting year, a programme whose table of lessons is to be copied, curricula whose legal competences are to be copied, or both. Without `confirm` it SHALL store nothing and SHALL answer what it would create, the programmes that share a curriculum and the classes it changes something for; with `confirm` it SHALL create them and SHALL answer their ids. A tool `update_regulation` SHALL change the starting year of one regulation or table and a tool `delete_regulation` SHALL delete one, with the refusals of the page and each answering without `confirm` what would change. The three SHALL be open to a session acting as an admin alone, SHALL be recorded with their author and SHALL be listed among the tools that change data; `delete_regulation` SHALL be listed among those that cannot be undone.

`list_curricula` and `get_curriculum` SHALL return each curriculum's regulations with id, starting year (null for the first), number of legal competences and default line. `list_lines` SHALL name the regulation of each line. `create_line` SHALL take the regulation the line is to belong to, also together with `copyOf`, and SHALL then name the competences that are left without a legal competence; for a curriculum with several regulations it SHALL be refused when it names neither a regulation nor a line to copy. `set_default_line` SHALL set the default line of the regulation the line belongs to; to take one away it SHALL be told the regulation where the curriculum holds several. `get_class_curriculum` SHALL take a starting year for the school's standard and for a line, and SHALL name for each subject the regulation shown. `check_competence_floor` SHALL name the regulation of each line and class and the number of legal competences of each.

For a curriculum with one regulation and a programme with one table, every call that worked before SHALL work as before, and every field it answered SHALL be there with its meaning.

#### Scenario: A package

- **WHEN** an admin's client calls `start_regulation` with 2028, `Informatik` and ten curricula without `confirm`, and again with `confirm` after the admin agreed
- **THEN** the first answer names what would be created and nothing is stored, and the second carries the ids of the table and the ten regulations

#### Scenario: A line for the new regulation

- **WHEN** the client calls `create_line` for `WMC` with `copyOf` `Default`, the name `Default 2028` and the regulation from 2028 on
- **THEN** the line belongs to that regulation, and the answer names the competences whose legal competence has no counterpart

#### Scenario: An old call

- **WHEN** a client calls `set_legal_competences` for `DBI`, which holds one regulation, without naming it
- **THEN** it does what it did before

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls `start_regulation`
- **THEN** the call is refused

## MODIFIED Requirements

### Requirement: Legal competences over MCP

The read-only tool that returns one curriculum SHALL also return its legal competences in order, each with its id, number, name, description, subject matter, source and semester (`first`, `second` or `year`), and SHALL return each competence with the id of its legal competence, or null, and with its label (`competences`), in the competences' order; a competence's number SHALL stay a number, its place in that order. The tool that lists the curricula SHALL answer the number of legal competences of each.

Where a curriculum holds more than one regulation (`regulations`), the read SHALL return the legal competences of one: that of the line it shows, or the one named by its id; and it SHALL list all of them.

A tool that changes data SHALL write the legal competences of one regulation of a curriculum as a whole, in the order sent, and SHALL be told which by its id; left out, it SHALL be the only one, and for a curriculum that holds several the call SHALL be refused and SHALL name them: an entry with the id of a legal competence of that regulation SHALL change it and keep its competences, an entry without an id SHALL add one, and a legal competence of the regulation that is not sent SHALL be removed, which SHALL leave its competences and their ticks in place, without a legal competence. It SHALL be all or nothing: with a name that is refused, a text that is too long, an unknown semester, an id of another curriculum or regulation, or more than 24 entries in a grade, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the legal competences with their ids and, for each removed one, its name and the competences that lost it. Its description SHALL say that the description is the regulation's sentence word for word that no competence and no tick is removed, and that an entry keeps its id only while it is still the same legal competence, since two regulations are compared by it.

The tool that writes the competences of a curriculum SHALL take, per entry, an optional id of a legal competence: left out, a competence SHALL keep its legal competence and a new one SHALL have none; null SHALL take it away; an id that is no legal competence of the line's regulation SHALL refuse the whole call. A call that names no legal competence anywhere SHALL do what it did before. Its answer SHALL carry each competence's legal competence and label, in the competences' order.

The read SHALL be open to every teacher and refused to anybody else; the tool that writes legal competences SHALL be open to a session acting as an admin alone. A write SHALL be recorded with its author as the other planning writes are. The server's instructions SHALL list the new tool among those that change data, and SHALL say that an assistant proposes competences for a legal competence and writes them only after the teacher agreed.

#### Scenario: Reading both levels

- **WHEN** an LLM reads `WMC 4`
- **THEN** the answer carries the legal competences with sentence, subject matter and source, and each competence with `legalId` and a `label` such as `1.2`

#### Scenario: Completing the regulation's texts

- **WHEN** the LLM sends the legal competences of `WMC 4` again with their ids, adding subject matter and source to each
- **THEN** each has them, and every competence still belongs to its legal competence

#### Scenario: Splitting a legal competence

- **WHEN** the LLM, after the admin agreed, writes the competences of `WMC 4` with four entries naming legal competence 1, one of them with the id of the competence that existed
- **THEN** the existing one keeps its ticks, three are new, and the four are labelled `1.1` to `1.4`

#### Scenario: A legal competence left out

- **WHEN** the LLM sends two of the three legal competences, leaving out one with four competences
- **THEN** that one is removed, the answer names it with its four competences, and the four keep every tick

#### Scenario: An old call

- **WHEN** the LLM writes the competences with their ids and without any `legalId`
- **THEN** names, order within the groups and ticks follow the call, and every competence belongs to the legal competence it had

#### Scenario: Unlinking

- **WHEN** an entry carries `legalId: null`
- **THEN** that competence has no legal competence and keeps its ticks

#### Scenario: A legal competence of another curriculum

- **WHEN** an entry for `WMC 4` names a legal competence of `WMC 5`
- **THEN** nothing is stored, and the answer names that entry

#### Scenario: A student's token

- **WHEN** a student calls the tool that writes legal competences
- **THEN** the call is refused

#### Scenario: Which regulation

- **WHEN** the client writes legal competences of `WMC`, which holds two regulations, without naming one
- **THEN** nothing is stored, and the answer names both with their ids and starting years

### Requirement: Study programmes over MCP

A read-only tool `list_programmes` SHALL list the study programmes (`study-programmes`) with id, name, code, source and the number of their subjects. A read-only tool `get_programme` SHALL return one programme with its subjects in order, each with the curriculum's id, name and full name and the weekly lessons of each grade, and the classes of the current school year that belong to it, as far as the caller sees them. Both SHALL be open to every teacher and refused to anybody else.

Where a programme holds more than one table of lessons (`regulations`), `get_programme` SHALL return each with its id, starting year, source and subjects, and each class SHALL say which one holds for it.

A tool `set_programme` that changes data SHALL write a programme as a whole: without an id it SHALL create one, with an id it SHALL replace that programme's name and code and the source and subjects of one table by what is sent. It SHALL be told which table by its id; left out, it SHALL be the only one, and for a programme that holds several the call SHALL be refused and SHALL name them. The other tables SHALL stay. It SHALL be all or nothing and SHALL name every refused part. A tool `delete_programme` SHALL delete a programme and SHALL say in its description that no curriculum goes with it. Both SHALL be open to a session acting as an admin alone, SHALL be recorded with their author, and SHALL be listed among the tools that change data.

#### Scenario: The table of lessons, entered in one call

- **WHEN** an admin's client calls `set_programme` with the name `Informatik`, the code `hif` and fourteen subjects with their lessons per grade
- **THEN** the programme exists with the fourteen in that order, and the answer carries its id

#### Scenario: A curriculum that does not exist

- **WHEN** one of the subjects names a curriculum id that does not exist
- **THEN** nothing is stored, and the answer names that subject

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls `set_programme`
- **THEN** the call is refused

#### Scenario: The new lessons

- **WHEN** an admin's client calls `set_programme` for `Informatik` with the id of the table from 2028 on and the new lessons
- **THEN** that table holds them, and the first is unchanged
