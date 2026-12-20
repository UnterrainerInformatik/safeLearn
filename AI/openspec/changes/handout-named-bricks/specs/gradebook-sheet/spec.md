## ADDED Requirements

### Requirement: A homework's or project's name follows its handout unless typed

A homework column and a project column added or changed with an empty name SHALL follow their handout: the name SHALL be the handout's title, and SHALL change with it whenever the handout changes, by the dialog, the project's page or a tool. The handout's title SHALL be:

- for a homework, the name of its handout page as material names read it (`material-names`), without position and kind;
- for a project, the leading words the names of all its group handouts have in common, without a trailing dash, colon or similar separator; when they have none in common, or the project has one handout, the name of group 1's handout.

A homework without a handout and a project without handouts SHALL be named by their date, as every column added without a name; a following name SHALL keep its last title when the handout is removed and SHALL follow again when one is chosen. A name typed by the teacher SHALL stop following; emptying the name field SHALL make it follow again. In the dialog of a homework or a project, the name field SHALL show a following name as its placeholder and stay empty, so that saving other fields keeps it following. Columns of every other kind SHALL keep their naming. Columns that existed before this rule SHALL keep their names and count as typed.

#### Scenario: A homework named by its handout

- **WHEN** a teacher adds a homework without a name, dated 2026-11-09, and then chooses the handout `TOPICS/4/(02) CDI/(01) CDI 1 (EXE).md`
- **THEN** the column is named by its date until the handout is chosen, and `CDI 1` afterwards, in the gradebook, in the students' grade view and in the lesson log

#### Scenario: The handout changes

- **WHEN** the homework `CDI 1` follows its handout and the teacher chooses `(02) CDI 2 (EXE).md` instead
- **THEN** the column is named `CDI 2`

#### Scenario: A typed name stays

- **WHEN** the teacher types `HÜ 3` as the name and then chooses another handout
- **THEN** the column stays `HÜ 3`; after emptying the name field it is named by the handout again

#### Scenario: A project with group handouts

- **WHEN** a project added without a name gets the handouts `(03) Web Shop A (PRJ).md` and `(03) Web Shop B (PRJ).md`
- **THEN** the project is named `Web Shop`

#### Scenario: Group handouts with nothing in common

- **WHEN** the project's handouts are `(04) Chat (PRJ).md` and `(05) Kanban (PRJ).md`
- **THEN** the project is named `Chat`, after group 1's handout

#### Scenario: A test keeps its rules

- **WHEN** a teacher adds a short test without a name
- **THEN** it is named by its date, as before
