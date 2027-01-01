## ADDED Requirements

### Requirement: Study programmes over MCP

A read-only tool `list_programmes` SHALL list the study programmes (`study-programmes`) with id, name, code, source and the number of their subjects. A read-only tool `get_programme` SHALL return one programme with its subjects in order, each with the curriculum's id, name and full name and the weekly lessons of each grade, and the classes of the current school year that belong to it, as far as the caller sees them. Both SHALL be open to every teacher and refused to anybody else.

A tool `set_programme` that changes data SHALL write a programme as a whole: without an id it SHALL create one, with an id it SHALL replace that programme's name, code, source and subjects by what is sent. It SHALL be all or nothing and SHALL name every refused part. A tool `delete_programme` SHALL delete a programme and SHALL say in its description that no curriculum goes with it. Both SHALL be open to a session acting as an admin alone, SHALL be recorded with their author, and SHALL be listed among the tools that change data.

#### Scenario: The table of lessons, entered in one call

- **WHEN** an admin's client calls `set_programme` with the name `Informatik`, the code `hif` and fourteen subjects with their lessons per grade
- **THEN** the programme exists with the fourteen in that order, and the answer carries its id

#### Scenario: A curriculum that does not exist

- **WHEN** one of the subjects names a curriculum id that does not exist
- **THEN** nothing is stored, and the answer names that subject

#### Scenario: A teacher

- **WHEN** a teacher who is not an admin calls `set_programme`
- **THEN** the call is refused

### Requirement: The class curriculum over MCP

A read-only tool `get_class_curriculum` SHALL return the board (`class-curriculum`) of a programme's school standard, or with `classId` of a class: the subjects in order with the grades they are taught in; each block with its id, title, the school's grade and semester and, for a class, the class's grade and semester when it departs; the needs between blocks; the blocks that stand before what they need and those in the same semester; and, for a class, per block what is held and what is assessed by `date`, today when it is left out. With `curriculumId` it SHALL also return that subject's legal competences and competences as the class sees them, each competence with its label, its name, the school's name when the class changed it, and whether it is struck or the class's own. It SHALL be open to every teacher for the school's standard and for the classes the caller sees; another class SHALL be answered as not found.

Tools that change data SHALL do what the board does, with the rights and refusals of `class-curriculum`, "Who may change what":

- `set_class_block` SHALL place a block for a class in a grade and semester, or return it to the school's standard, and SHALL answer where the block then stands for the class and the blocks that then stand before what they need.
- `set_class_competences` SHALL write a class's layer of one curriculum's competences as a whole: the changed, the struck and the class's own, an own one with an id changed and without an id added; an own competence of the class that is not sent SHALL be removed with its ticks. It SHALL be all or nothing, SHALL name every refused part, and SHALL answer the layer and, for each removed own competence, its name and the number of ticks that went with it.
- `set_block_needs` SHALL replace the blocks a block needs, SHALL be open to a session acting as an admin alone, and SHALL refuse a circle with the blocks of the circle.

Each write SHALL be recorded with its author, SHALL be listed among the tools that change data, and its description SHALL say whose layer it changes. Every answer SHALL write a semester as a grade and `WS` or `SS`, or as the two numbers `grade` and `semester`, and never as `4.1`.

#### Scenario: Reading a class

- **WHEN** a teacher's client calls `get_class_curriculum` for `5CHIF`
- **THEN** the answer holds the subjects of `Informatik`, `Kubernetes` with the school's `4 SS` and the class's `5 WS`, and what `5CHIF` has held of each block today

#### Scenario: Moving a block for a class

- **WHEN** the teacher of `WMC` in `5CHIF` has agreed and the client calls `set_class_block` for `Kubernetes` with grade 5 and the first semester
- **THEN** `5CHIF` teaches it there, and the school's standard is unchanged

#### Scenario: Not the caller's subject

- **WHEN** that client calls `set_class_block` for a block of `DBI` in `5CHIF`
- **THEN** the call is refused, and nothing is stored

#### Scenario: A class the caller does not see

- **WHEN** a teacher not entered in `3AHIF` calls `get_class_curriculum` for it
- **THEN** the class is answered as not found

#### Scenario: Striking a competence

- **WHEN** the client calls `set_class_competences` for `WMC` of `5CHIF` with `5.2.4` struck
- **THEN** `5CHIF` no longer owes `5.2.4`, and the answer lists it as struck

## MODIFIED Requirements

### Requirement: Curricula over MCP

A read-only tool SHALL list the curricula with their names, the number of their items and the courses of the current school year that use each, as far as the calling teacher sees those courses' classes. A read-only tool SHALL return one curriculum: its name and its blocks in order, each with its semester, its title and its items in order — a page with its path, its kind, its note and whether it is dead, a text, or a divider.

A tool that changes data SHALL write a curriculum as a whole: without an id it SHALL create one, with an id it SHALL replace that curriculum's name, blocks and items by what is sent. It SHALL be all or nothing: with a name that is refused (`curriculum`), a block without a title or a semester, a text or note that is too long, or a page path that names no page of the corpus, nothing SHALL be stored and the answer SHALL name every refused part. A plan entry made from an item that the new content no longer holds SHALL stay as it is.

A tool that changes data SHALL delete a curriculum; its description and the server's instructions SHALL say that this cannot be undone, and its answer SHALL name the courses that used the curriculum.

The tools that read SHALL be open to every teacher and refused to anybody else. Creating and deleting a curriculum SHALL be open to a session acting as an admin alone. The tool that writes a curriculum as a whole SHALL also take and return the curriculum's full name; from a teacher who is not an admin it SHALL be accepted only for an existing curriculum and only when it leaves the name, the full name and the blocks, with their titles, grades, semesters and order, as they are and changes items alone, and it SHALL otherwise be refused, naming each part of the frame it would change (`curriculum`). The tools' descriptions and the server's instructions SHALL say which writes are an admin's.

#### Scenario: Transferring a curriculum

- **WHEN** an admin's LLM has read a Markdown curriculum from the corpus and calls the writing tool without an id, with the name `WMC 4`, two semesters of blocks and the paths of the linked pages
- **THEN** the curriculum exists with those blocks and items in that order, and the answer carries its id

#### Scenario: A path that names no page

- **WHEN** one of forty items carries a path the corpus does not hold
- **THEN** nothing is stored, and the answer names that path

#### Scenario: Replacing keeps the plans

- **WHEN** the writing tool replaces `WMC 4` with a content that no longer holds the page `(06) GraphQL (PRES)`, which the plan of `4BHIF` has in one lesson
- **THEN** the curriculum no longer holds the item, and the lesson still holds its entry

#### Scenario: Deleting

- **WHEN** an admin has agreed and the LLM deletes a curriculum that two courses use
- **THEN** the curriculum is gone, and the answer names the two courses

#### Scenario: A teacher writes items

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with the blocks as they are and one more page in `JPA`
- **THEN** the page is added

#### Scenario: A teacher writes the frame

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with `Kubernetes` in another grade and a new block `GraphQL`
- **THEN** nothing is stored, and the answer names the moved block and the new block as an admin's to change

### Requirement: Competences over MCP

The read-only tool that returns one curriculum SHALL also return its competences in order, each with its id, number, name, description and semester (`first`, `second` or `year`), and for each page item and each online test the competences it carries, an online test's told apart into derived and its own (`competences`). The tool that lists the curricula SHALL answer the number of competences of each.

A tool that changes data SHALL write the competences of a curriculum as a whole, in the order sent: an entry with the id of a competence of that curriculum SHALL change that competence and keep its ticks, an entry without an id SHALL add one, and a competence of the curriculum that is not sent SHALL be removed with its ticks. It SHALL be all or nothing: with a name that is refused, a description that is too long, an unknown semester, an id of another curriculum or more than 24 entries, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the competences with their ids and, for each removed one, its name and the number of ticks that went with it. Its description and the server's instructions SHALL say that a competence left out is removed with its ticks, and that the teacher is asked first.

A tool that changes data SHALL set the ticks of a curriculum for the pages and online tests it names: each entry SHALL name a page by its path or an online test by its title, and the list of competences, by id, that replaces that page's ticks or that online test's own ticks; pages and online tests not named SHALL stay as they are. It SHALL be all or nothing: with a path that is no page item of the curriculum, a title that is no online test of it, or an id that is no competence of it, nothing SHALL be stored and the answer SHALL name every refused part. An online test's derived competences SHALL NOT be writable.

The tool that writes a curriculum as a whole SHALL leave the competences and the ticks as they are.

The tool that reads and the tool that sets ticks SHALL be open to every teacher and refused to anybody else. The tool that writes the competences of a curriculum writes the school's competences and SHALL be open to a session acting as an admin alone (`competences`); a class's layer is written by the tool of "The class curriculum over MCP". A write SHALL be recorded with its author as the other planning writes are.

#### Scenario: Entering the official competences

- **WHEN** an LLM has read the official curriculum's text for the 7th and 8th semester and, after the admin agreed, writes four competences to `WMC 4`, two for each semester, each with the official sentence as its description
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

### Requirement: Legal competences over MCP

The read-only tool that returns one curriculum SHALL also return its legal competences in order, each with its id, number, name, description, subject matter, source and semester (`first`, `second` or `year`), and SHALL return each competence with the id of its legal competence, or null, and with its label (`competences`), in the competences' order; a competence's number SHALL stay a number, its place in that order. The tool that lists the curricula SHALL answer the number of legal competences of each.

A tool that changes data SHALL write the legal competences of a curriculum as a whole, in the order sent: an entry with the id of a legal competence of that curriculum SHALL change it and keep its competences, an entry without an id SHALL add one, and a legal competence of the curriculum that is not sent SHALL be removed, which SHALL leave its competences and their ticks in place, without a legal competence. It SHALL be all or nothing: with a name that is refused, a text that is too long, an unknown semester, an id of another curriculum or more than 24 entries, nothing SHALL be stored and the answer SHALL name every refused part. Its answer SHALL carry the legal competences with their ids and, for each removed one, its name and the competences that lost it. Its description SHALL say that the description is the regulation's sentence word for word and that no competence and no tick is removed.

The tool that writes the competences of a curriculum SHALL take, per entry, an optional id of a legal competence: left out, a competence SHALL keep its legal competence and a new one SHALL have none; null SHALL take it away; an id that is no legal competence of the curriculum SHALL refuse the whole call. A call that names no legal competence anywhere SHALL do what it did before. Its answer SHALL carry each competence's legal competence and label, in the competences' order.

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

### Requirement: Grades over MCP

The planning tools SHALL carry what `curriculum-grades` adds, with the rights the pages give:

- `get_curriculum` SHALL return each block's `grade`; each legal competence's `grade` and `semester` as the regulation names them, its `number` (such as `4.1`) and `taughtGrade` and `taughtSemester`, null while it is not assigned elsewhere; each competence's `label` (such as `5.1.3`), its own `grade` or null, the grade it is taught in as `taughtGrade`, and `shift`: `forward`, `back` or null; and each lesson plan's `grade`. With `grade` it SHALL return the blocks, lesson plans and competences of that grade alone, as the grade's page shows them.
- `set_curriculum` SHALL take a `grade` for each block and SHALL refuse a block without one.
- `set_legal_competences` SHALL take `grade`, `taughtGrade` and `taughtSemester`, and `set_competences` SHALL take `grade`; each SHALL refuse what the pages refuse.
- `list_curricula` SHALL name the grades each curriculum holds blocks or legal competences in.
- `set_lesson_plan` SHALL take the `grade` of a new lesson plan, and `list_lesson_plans` SHALL return it.
- `get_course` SHALL return the course's `grade`, or null, and `get_lesson_log` the blocks of another grade that the course's class places in the course's grade (`class-curriculum`). There SHALL be no tool `set_course_blocks`.

Every answer that names a competence SHALL name it by its label, as the pages do.

#### Scenario: Reading one grade

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with `grade` 4
- **THEN** it returns the blocks and lesson plans of grade 4 and the competences taught in grade 4, among them `5.1.3` with `taughtGrade` 4 and `shift` `forward`

#### Scenario: The regulation, entered in one call

- **WHEN** a client calls `set_legal_competences` for `POSE` with twelve legal competences over the grades 1 to 5
- **THEN** each is stored under its grade and numbered within it

#### Scenario: A block without a grade

- **WHEN** a client calls `set_curriculum` with a block that has no `grade`
- **THEN** the call is refused and nothing is written

#### Scenario: Taking a block in

- **WHEN** a teacher's client calls `set_course_blocks` for `WMC` of `5AHIF` with the block `Kubernetes` of grade 4
- **THEN** the server knows no such tool, and nothing is stored

#### Scenario: A course the teacher does not see

- **WHEN** a teacher who is not entered in `5BHIF` calls `get_lesson_log` for its course
- **THEN** the course is answered as not found

#### Scenario: A block the class moved

- **WHEN** the class `5CHIF` places the grade 4 block `Kubernetes` in grade 5
- **THEN** `get_lesson_log` for `WMC` of `5CHIF` names `Kubernetes` among the blocks of another grade
