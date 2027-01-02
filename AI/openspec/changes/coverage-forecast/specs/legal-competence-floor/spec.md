## MODIFIED Requirements

### Requirement: A page per study programme lists what is below the floor

The exam module SHALL have a page for each study programme (`study-programmes`), named **Coverage** (German *Abdeckung*), that lists what is below the floor over all subjects of the programme, in the programme's order. The page SHALL say in one sentence what it checks: that every legal competence has a competence in each line, and that a block the line uses covers one of them; and in another that the section of the classes tells what they have been taught and assessed (`coverage-forecast`, "Coverage tells the classes of this school year"). That section SHALL stand between the summary and the subjects under a heading of its own, and nothing of it SHALL count in the summary. The page SHALL carry the bar (`exam-navigation`), SHALL offer the change between the programmes, and SHALL lead to the programme's board (`class-curriculum`).

Each subject SHALL carry the curriculum's name on its colour (`reader-course-colours`), its full name and the number of its legal competences, and below it, in this order:

1. the lines a class follows, the default line first and the others by name, each with its owners and the classes that follow it, as far as the session sees them;
2. the classes of the programme that are planned for themselves in that subject today and have a class in the current school year, as far as the session sees them, each named by its class of the current school year and with the line it was copied from;
3. set apart at the end and named as followed by no class: the lines no class follows.

Each of these SHALL list its legal competences below the floor, with number and name, under the two findings named apart: without a competence, and not carried with what "A line is held to at least one competence per legal competence" tells of it. A line or class with nothing below the floor SHALL say so in words. A legal competence of a grade for which the programme names no lessons of the subject SHALL be listed and SHALL say that the grade is outside the table of lessons.

A subject that holds no line SHALL say that it holds no line, with the number of its legal competences, and SHALL list no finding. A subject that holds no legal competence SHALL say that none is entered yet. The page SHALL begin with a summary: how many subjects, lines and classes are below the floor, counting the lines no class follows apart, or that nothing is.

Each line SHALL lead to the curriculum's first page with that line chosen (`curriculum-grades`), each class to the board of that class with the subject chosen (`class-curriculum`), and each legal competence to the place it is opened in there. The page SHALL change nothing and SHALL offer no control that changes anything. Everything SHALL be derived when the page is shown. Nothing SHALL be told by colour alone, the page SHALL read in the light and in the dark scheme and SHALL fit a screen 390 pixels wide without scrolling sideways, and its texts SHALL follow the session's language (`ui-language`).

#### Scenario: Informatik

- **WHEN** an admin opens Coverage of `Informatik`, in which `WMC` holds the default line `Standard` with nothing below the floor and the line `Maier`, followed by `4AHIF`, with `5.3` without a competence and `4.1` not carried
- **THEN** `WMC` lists `Standard` as having nothing below the floor, and `Maier` with `4AHIF`, `5.3` under "without a competence" and `4.1` under "not carried", and the summary counts one line below the floor

#### Scenario: A class planned for itself

- **WHEN** `5CHIF` is planned for itself in `WMC`, copied from `Standard`, and its copy holds no competence under `5.2`
- **THEN** `WMC` lists `5CHIF` after the lines a class follows, names `Standard` as what it was copied from, and tells `5.2` as without a competence

#### Scenario: A line no class follows

- **WHEN** `gunter` created the line `Entwurf` in `WMC` yesterday, which holds no competence and which no class follows
- **THEN** `Entwurf` stands at the end of `WMC`, named as followed by no class, with every legal competence of `WMC` as without a competence, and the summary counts it apart

#### Scenario: A subject without a line

- **WHEN** `DBI` holds twelve legal competences and no line
- **THEN** `DBI` says that it holds no line and names the twelve as a number, and lists no finding

#### Scenario: A subject without legal competences

- **WHEN** `GGP` holds no legal competence
- **THEN** `GGP` says that no legal competence is entered yet

#### Scenario: Outside the table of lessons

- **WHEN** `SYP` holds legal competence `1.1`, `Informatik` names no lessons of `SYP` in grade 1, and the default line of `SYP` holds no competence under `1.1`
- **THEN** `1.1` is listed as without a competence and says that grade 1 is outside the table of lessons

#### Scenario: Nothing below the floor

- **WHEN** every line and every class planned for itself of every subject of `Elektronik` meets the floor
- **THEN** the summary says that nothing is below the floor, and each subject still names its lines

#### Scenario: To where it is mended

- **WHEN** the admin chooses `Maier` in that list
- **THEN** the first page of `WMC` opens with `Maier` chosen

#### Scenario: A phone

- **WHEN** the page is opened on a screen 390 pixels wide
- **THEN** the subjects stand below each other and nothing scrolls sideways

#### Scenario: The plan and the classes apart

- **WHEN** nothing is below the floor in `Informatik`, and `4.3` is not taught any more in `WMC` of `4BHIF` (`coverage-forecast`)
- **THEN** the summary says that nothing is below the floor, and the section of the classes names `4.3`
