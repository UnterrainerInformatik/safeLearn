# legal-competence-floor Specification

## Purpose
The floor "at least one competence per legal competence" for the lines of a curriculum and for the classes planned for themselves: what counts as below it, the page per study programme that lists it over all subjects, who reads it, and the counter that tells a teacher on the curriculum's first page and on the board. It warns and refuses nothing.

## Requirements

### Requirement: A line is held to at least one competence per legal competence

For a line of a curriculum (`curriculum-lines`), a teachers' line and a class's own copy alike, each legal competence of the regulation the line belongs to (`regulations`) SHALL be in one of three states:

- **without a competence**: the line holds no competence under it;
- **not carried**: the line holds competences under it, and no block the line uses (`subject-blocks`) covers one of them in that line (`curriculum-lines`, "A block covers competences in a line");
- **met**: a block the line uses covers at least one of its competences.

A legal competence without a competence or not carried SHALL be **below the floor**, and the two SHALL always be named apart, in words. A legal competence that is not carried SHALL be told with its competences, each as covered by no block yet, or with the blocks that cover it and that the line does not use and the word for why (left out, or offered and not taken), as `subject-blocks` tells a missing competence. Every legal competence of that regulation SHALL count, in every grade, and none of another. The state SHALL be derived when it is shown and SHALL be stored nowhere.

The state SHALL follow from the line's competences and links alone. Which pages of a block a line takes or leaves out (`block-page-offers`), what a course marked as done earlier or as not done on purpose (`course-not-done`), what was held and what was assessed SHALL NOT change it. A competence without a legal competence SHALL be no finding.

Being below the floor SHALL refuse nothing: such a line SHALL still be created, copied, changed, followed by a class and set as the default line.

#### Scenario: A legal competence without a competence

- **WHEN** the line `Maier` of `WMC` holds no competence under legal competence `5.3`
- **THEN** `5.3` is without a competence in `Maier`, whatever `Standard` holds under it

#### Scenario: Competences that no used block covers

- **WHEN** `Maier` holds `4.1.4` and `4.1.5` under `4.1`, `Docker` alone covers `4.1.4` there and `Maier` leaves `Docker` out, and no block covers `4.1.5`
- **THEN** `4.1` is not carried in `Maier`, with `4.1.4` naming `Docker` as left out and `4.1.5` as covered by no block yet

#### Scenario: One carried competence is enough

- **WHEN** `Podman`, which `Maier` takes, then covers `4.1.5`
- **THEN** `4.1` is met in `Maier`, and `4.1.4` is still told as missing where `subject-blocks` tells it

#### Scenario: A page left out changes nothing

- **WHEN** `Maier` leaves out every page of `Podman` but one, and a course of a class that follows `Maier` marks that one as not done on purpose
- **THEN** `4.1` is still met in `Maier`

#### Scenario: Below the floor and the default line

- **WHEN** an admin sets `Maier`, in which `5.3` is without a competence, as the default line of `WMC`
- **THEN** it is set

#### Scenario: Two regulations

- **WHEN** the regulation of `WMC` from 2028 on holds `3.4`, which the first does not, and `Default 2028` holds no competence under it
- **THEN** `3.4` is without a competence in `Default 2028`, and `Default` has no finding for it

### Requirement: A page per study programme lists what is below the floor

The exam module SHALL have a page for each study programme (`study-programmes`), named **Coverage** (German *Abdeckung*), that lists what is below the floor over all subjects of the programme's tables of lessons, in the order of the newest table, those that stand in an older one alone last. The page SHALL say in one sentence what it checks: that every legal competence has a competence in each line, and that a block the line uses covers one of them; and in another that the section of the classes tells what they have been taught and assessed (`coverage-forecast`, "Coverage tells the classes of this school year"). That section SHALL stand between the summary and the subjects under a heading of its own, and nothing of it SHALL count in the summary. The page SHALL carry the bar (`exam-navigation`), SHALL offer the change between the programmes, and SHALL lead to the programme's board (`class-curriculum`).

Each subject SHALL carry the curriculum's name on its colour (`reader-course-colours`), its full name and the number of its legal competences, and below it, in this order, where the curriculum holds more than one regulation for each of them apart, the newest first, each named by its starting years and with the number of its legal competences (`regulations`):

1. the lines a class follows, the default line first and the others by name, each with its owners and the classes that follow it, as far as the session sees them;
2. the classes of the programme that are planned for themselves in that subject today and have a class in the current school year, as far as the session sees them, each named by its class of the current school year and with the line it was copied from;
3. set apart at the end and named as followed by no class: the lines no class follows.

Each of these SHALL list its legal competences below the floor, with number and name, under the two findings named apart: without a competence, and not carried with what "A line is held to at least one competence per legal competence" tells of it. A line or class with nothing below the floor SHALL say so in words. A legal competence of a grade for which no table of the programme that holds for classes of its regulation names lessons of the subject SHALL be listed and SHALL say that the grade is outside the table of lessons.

A subject or a regulation that holds no line SHALL say that it holds no line, with the number of its legal competences, and SHALL list no finding. A subject that holds no legal competence SHALL say that none is entered yet. The page SHALL begin with a summary: how many subjects, lines and classes are below the floor, counting the lines no class follows apart, or that nothing is.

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

#### Scenario: A new regulation without a line

- **WHEN** `WMC` holds a regulation from 2028 on with eighteen legal competences and no line
- **THEN** `WMC` lists it before the first regulation, says that it holds no line and names the eighteen as a number

### Requirement: Every teacher reads the page

The page and its data SHALL be open to every session acting as a teacher, admin or not, and refused to everybody else, as the board of a programme is (`class-curriculum`). A session SHALL be shown every teachers' line of every subject of the programme. A class planned for itself SHALL be listed only for a session that sees that class; for a class the session does not see the page SHALL tell nothing, not that it exists either. The page SHALL be reachable from the board of the programme, of each of its lines and of each of its classes, and from the bar's Planning list (`exam-navigation`).

#### Scenario: A teacher who owns no line

- **WHEN** a teacher who is not an admin and owns no line opens Coverage of `Informatik`
- **THEN** the page shows every line of every subject with its findings, and no control that changes anything

#### Scenario: A class the teacher does not see

- **WHEN** that teacher does not see `5CHIF`, which is planned for itself in `WMC`
- **THEN** the page lists no entry for `5CHIF` and counts none for it

#### Scenario: A student asks

- **WHEN** a student asks for the page or its data
- **THEN** the request is refused

#### Scenario: From the board

- **WHEN** a teacher on the board of `Informatik` chooses Coverage
- **THEN** the page of `Informatik` opens

### Requirement: The first page and the board count what is below the floor

The band of the curriculum's first page (`curriculum-grades`) SHALL say, for the line shown, how many legal competences are without a competence and how many are not carried, each with its number and in words, and SHALL lead from there to Coverage of each programme that holds the curriculum (`study-programmes`); a curriculum that no programme holds SHALL show the counts without such a way. A count of zero SHALL be left out, and with both at zero the band SHALL say nothing of the floor. A curriculum without a line SHALL show no count. The statements per grade of that page ("The first page tells where the school departs from the regulation") SHALL stay as they are.

On the board of a line and of a class (`class-curriculum`), the sheet of a subject SHALL say the same two counts for the line shown in that subject, or for the line the class follows or its own copy, above the subject's legal competences, and SHALL lead to Coverage of the board's programme. The sheet SHALL show no count for a subject shown as the school has it, and none on the board of the school's standard.

The counts SHALL be the ones the page lists for that line or class, SHALL be derived when shown, and SHALL be announced as text, not by colour or a sign alone.

#### Scenario: The band of the first page

- **WHEN** a teacher opens the first page of `WMC` with `Maier` chosen, in which `5.3` is without a competence and `4.1` is not carried
- **THEN** the band says that one legal competence is without a competence and one is not carried, and leads to Coverage of `Informatik`

#### Scenario: Nothing below the floor

- **WHEN** the teacher chooses `Standard`, which meets the floor
- **THEN** the band says nothing of the floor

#### Scenario: The sheet of a class

- **WHEN** a teacher chooses `WMC` on the board of `5CHIF`, whose own copy holds no competence under `5.2`
- **THEN** the sheet says that one legal competence is without a competence, above the list of legal competences

#### Scenario: The school's standard

- **WHEN** a teacher chooses `WMC` on the board of the school's standard of `Informatik`
- **THEN** the sheet shows no count
