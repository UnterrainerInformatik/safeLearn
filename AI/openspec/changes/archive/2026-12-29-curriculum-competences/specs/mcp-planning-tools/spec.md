## ADDED Requirements

### Requirement: Competences over MCP

The read-only tool that returns one curriculum SHALL also return its competences in order, each with its id, number, name, description and semester (`first`, `second` or `year`), and for each page item and each online test the competences it carries, an online test's told apart into derived and its own (`competences`). The tool that lists the curricula SHALL answer the number of competences of each.

A tool that changes data SHALL write the competences of a curriculum as a whole, in the order sent: an entry with the id of a competence of that curriculum SHALL change that competence and keep its ticks, an entry without an id SHALL add one, and a competence of the curriculum that is not sent SHALL be removed with its ticks. It SHALL be all or nothing: with a name that is refused, a description that is too long, an unknown semester, an id of another curriculum or more than 24 entries, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the competences with their ids and, for each removed one, its name and the number of ticks that went with it. Its description and the server's instructions SHALL say that a competence left out is removed with its ticks, and that the teacher is asked first.

A tool that changes data SHALL set the ticks of a curriculum for the pages and online tests it names: each entry SHALL name a page by its path or an online test by its title, and the list of competences, by id, that replaces that page's ticks or that online test's own ticks; pages and online tests not named SHALL stay as they are. It SHALL be all or nothing: with a path that is no page item of the curriculum, a title that is no online test of it, or an id that is no competence of it, nothing SHALL be stored and the answer SHALL name every refused part. An online test's derived competences SHALL NOT be writable.

The tool that writes a curriculum as a whole SHALL leave the competences and the ticks as they are.

Each of these SHALL be open to every teacher and refused to anybody else, as the curricula's pages are, and a write SHALL be recorded with its author as the other planning writes are.

#### Scenario: Entering the official competences

- **WHEN** an LLM has read the official curriculum's text for the 7th and 8th semester and, after the teacher agreed, writes four competences to `WMC 4`, two for each semester, each with the official sentence as its description
- **THEN** the curriculum holds the four in that order, and the answer carries their ids

#### Scenario: Correcting a name keeps the ticks

- **WHEN** the LLM sends the four competences again with their ids and another name for the second, which is ticked on nine pages
- **THEN** the second has the new name and its nine ticks

#### Scenario: One left out

- **WHEN** the LLM sends three of the four, leaving out one that is ticked on five pages
- **THEN** that competence is removed, and the answer names it with its five ticks

#### Scenario: Ticking forty pages

- **WHEN** the LLM sets the ticks of forty pages of `WMC 4` in one call, and one path is no item of the curriculum
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing the curriculum's content

- **WHEN** the LLM writes `WMC 4` as a whole with reordered blocks
- **THEN** its competences are unchanged, and every page that is still an item carries its ticks

#### Scenario: A student's token

- **WHEN** a student calls one of these tools
- **THEN** the call is refused
