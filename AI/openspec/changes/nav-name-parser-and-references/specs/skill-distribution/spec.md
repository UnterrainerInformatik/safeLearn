## ADDED Requirements

### Requirement: Core skills name material by the name pattern unless the instance says otherwise

A core skill that writes teaching material SHALL, where the instance's conventions state no name, name the file by safeLearn's pattern (`material-names`): an optional position, the title and the kind of material in capitals.

#### Scenario: An exercise without conventions

- **WHEN** a teacher asks for an exercise for the fourth unit of a topic on an instance without conventions
- **THEN** the skill proposes a file named `(04) <Title> (EXE).md` in its default folder

### Requirement: A skill leaves no link ambiguous when it adds a file

Before a core skill writes a page, it SHALL check whether a page of the same file name already exists in the corpus. If one does, the skill SHALL tell the teacher, SHALL rewrite the links and embeds that name the existing page, in the teacher's working folder, to that page's full path from the corpus root, keeping their display text, heading and block parts, and SHALL write its own links to either page with the full path.

#### Scenario: A second "Basics"

- **WHEN** `TOPICS/WMC 4/JPA/(01) Basics (PRES).md` exists, is linked as `[[(01) Basics (PRES)]]` from two lesson plans, and a teacher asks for a deck `(01) Basics (PRES)` in `TOPICS/WMC 4/Docker/`
- **THEN** the skill names the clash, rewrites both links to `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)]]` and then writes the new deck

#### Scenario: A link with display text

- **WHEN** one of those links is written `[[(01) Basics (PRES)|JPA basics]]`
- **THEN** it becomes `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)|JPA basics]]`

#### Scenario: A new name

- **WHEN** no page of the new file's name exists
- **THEN** the skill writes the file and changes no other file

### Requirement: A core skill keeps existing material consistent

A core skill SHALL tell an LLM how to repair dead and ambiguous links and stored handout paths, to rename or move a page with every link to it, and to take over finished material into the corpus. It SHALL have the LLM show old and new before it writes, back up the files it changes outside the corpus, treat proposed pages as guesses, check that code a page links to exists and fits, and ask before it publishes code.

#### Scenario: Dead links after a renaming

- **WHEN** a teacher asks an LLM connected to the instance to repair the dead links
- **THEN** it shows each link with its proposed target, changes only the targets in the teacher's working folder, and checks again once the instance has scanned the files

#### Scenario: A colleague's exercise whose starter code is missing

- **WHEN** a teacher asks to take over an exercise and the folder it names in the code repository holds no starter code
- **THEN** the exercise is placed under its name by the conventions, the teacher is told that the code is missing, and nothing is published without their yes
