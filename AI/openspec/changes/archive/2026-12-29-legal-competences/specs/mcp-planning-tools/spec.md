## ADDED Requirements

### Requirement: Legal competences over MCP

The read-only tool that returns one curriculum SHALL also return its legal competences in order, each with its id, number, name, description, subject matter, source and semester (`first`, `second` or `year`), and SHALL return each competence with the id of its legal competence, or null, and with its label (`competences`), in the competences' order; a competence's number SHALL stay a number, its place in that order. The tool that lists the curricula SHALL answer the number of legal competences of each.

A tool that changes data SHALL write the legal competences of a curriculum as a whole, in the order sent: an entry with the id of a legal competence of that curriculum SHALL change it and keep its competences, an entry without an id SHALL add one, and a legal competence of the curriculum that is not sent SHALL be removed, which SHALL leave its competences and their ticks in place, without a legal competence. It SHALL be all or nothing: with a name that is refused, a text that is too long, an unknown semester, an id of another curriculum or more than 24 entries, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the legal competences with their ids and, for each removed one, its name and the competences that lost it. Its description SHALL say that the description is the regulation's sentence word for word and that no competence and no tick is removed.

The tool that writes the competences of a curriculum SHALL take, per entry, an optional id of a legal competence: left out, a competence SHALL keep its legal competence and a new one SHALL have none; null SHALL take it away; an id that is no legal competence of the curriculum SHALL refuse the whole call. A call that names no legal competence anywhere SHALL do what it did before. Its answer SHALL carry each competence's legal competence and label, in the competences' order.

Each of these SHALL be open to every teacher and refused to anybody else, and a write SHALL be recorded with its author as the other planning writes are. The server's instructions SHALL list the new tool among those that change data, and SHALL say that an assistant proposes competences for a legal competence and writes them only after the teacher agreed.

#### Scenario: Reading both levels

- **WHEN** an LLM reads `WMC 4`
- **THEN** the answer carries the legal competences with sentence, subject matter and source, and each competence with `legalId` and a `label` such as `1.2`

#### Scenario: Completing the regulation's texts

- **WHEN** the LLM sends the legal competences of `WMC 4` again with their ids, adding subject matter and source to each
- **THEN** each has them, and every competence still belongs to its legal competence

#### Scenario: Splitting a legal competence

- **WHEN** the LLM, after the teacher agreed, writes the competences of `WMC 4` with four entries naming legal competence 1, one of them with the id of the competence that existed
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
