## MODIFIED Requirements

### Requirement: A column's dialog holds its competences

In a course whose curriculum holds competences, the dialog of every column that can assess competences (`competences`) SHALL hold a group **Competences** with one box per competence of the curriculum, in the curriculum's order, each named by its label and name, with its description on mouse-over and focus. The boxes SHALL stand under the name of their legal competence, those without one under a last heading that says so; in a curriculum without legal competences they SHALL stand without headings. A legal competence SHALL have no box. A competence the column takes from the curriculum SHALL be shown ticked and unchangeable, with the words that it comes from the curriculum; every other box SHALL be the column's own tick and SHALL be saved as it changes. An exam's dialog SHALL show the same group with every box its own and none ticked for a new column; an exam without any competence SHALL be allowed. Hovering a column's header SHALL name, beside what it shows already, the competences the column assesses, by label and name. In a course without a curriculum, or whose curriculum holds no competence, the group SHALL NOT be shown. A sheet that cannot be edited SHALL name the competences on hover and SHALL change none.

The popover of an exam's cell that holds a result SHALL also hold one box per competence, grouped the same way, showing what applies to the student, and the way back to the column's SHALL take the student's own competences away too. A cell whose result differs from its column in its competences SHALL show the mark of a cell that differs in mode or covered categories, and hovering it SHALL name the competences as well.

#### Scenario: A test planned in the curriculum

- **WHEN** a teacher opens the dialog of the test `1st test`, whose page carries the competences `1.1` and `1.2` in the curriculum
- **THEN** the boxes `1.1` and `1.2` are ticked and cannot be changed, and the other boxes can be ticked

#### Scenario: Grouped boxes

- **WHEN** a teacher opens a column's dialog in a course of `WMC 4`, which holds `1.1` to `1.4`, `2.1` and `–.1`
- **THEN** four boxes stand under `Verteilte Systeme entwickeln und testen`, one under `Sichere mobile Applikationen` and one under the heading for competences without a legal competence

#### Scenario: A participation column

- **WHEN** a teacher ticks `2.1` in the dialog of a participation column
- **THEN** it is saved without a further button, and the header's hover names `2.1` with its name

#### Scenario: An oral exam

- **WHEN** a teacher adds an oral exam required by the teacher and ticks `1.1` and `1.2` in its dialog
- **THEN** the column assesses both for every student graded in it

#### Scenario: Another competence for one student

- **WHEN** a teacher unticks `1.1` and ticks `1.3` in the popover of student B's cell of that exam
- **THEN** B's cell shows the mark, its hover names `1.2` and `1.3`, and the way back to the column's removes the mark

#### Scenario: A course without a curriculum

- **WHEN** a teacher opens a column's dialog in a course that uses no curriculum
- **THEN** the dialog shows no group Competences

### Requirement: The sheet marks students who miss an assessment

On the sheet of a course of an open school year, a student who is missing competences (`competences`) SHALL carry a mark at their name: a sign with the number of missing competences, the same on the sheet of either semester. It SHALL NOT be told by colour alone, SHALL be named for assistive technology with that number, SHALL be reachable by keyboard, and SHALL show on mouse-over and focus the missing competences by label and name, each under the name of its legal competence. The number SHALL count competences, not legal competences. The mark SHALL follow every saved result and every changed tick without a reload, and a student who is missing nothing SHALL carry none.

When competences of the curriculum are not assessed in the course yet, one line below the sheet's line of actions SHALL say how many, and SHALL name them on demand by label and name under their legal competences, each legal competence with its coverage for the course in words (`competences`). Without such competences the line SHALL NOT be shown. A sheet that cannot be edited because its year is closed SHALL show neither.

#### Scenario: One student was absent

- **WHEN** `1st test` assesses `1.1` and `1.2` and every student but C has a result in it
- **THEN** C's name carries the mark with the number 2, its hover names both competences under `Verteilte Systeme entwickeln und testen`, and no other row carries a mark

#### Scenario: One of four

- **WHEN** C is assessed in `1.1`, `1.2` and `1.3` and is missing `1.4` alone
- **THEN** the mark shows 1 and its hover names `1.4` and no other competence

#### Scenario: The result is entered

- **WHEN** the teacher types C's points into `1st test`
- **THEN** the mark at C's name is gone without a reload

#### Scenario: Not assessed yet

- **WHEN** `1.3` and `1.4` are assessed by no column with results and `1.1` and `1.2` are
- **THEN** the line below the actions says that 2 competences are not assessed yet, and opening it names both under legal competence 1 with the word for some

#### Scenario: Everything assessed

- **WHEN** every competence is assessed in the course and every student in every one of them
- **THEN** the sheet shows no mark and no line

### Requirement: A student's record lists the competences

A student's page as a teacher sees it SHALL show, in a course whose curriculum holds competences and whose school year is open, a section **Competences** with the competences in the curriculum's order, each with its label, its name and one of three states, in words: assessed, with the names of the columns in which the student has a result that assesses it; missing, with the names of the columns that assess it; or not assessed in the course yet. The competences SHALL stand under their legal competences, each legal competence with its number, its name and the student's coverage of it in words: all, some or none of its competences assessed, or no competence (`competences`). A legal competence SHALL carry no grade and no percentage. A missing competence SHALL stand out from the others by more than colour. The section SHALL start with the sentence that the person is missing an assessment of the competences that follow when there are any, and SHALL say that none is missing otherwise. A student SHALL NOT see this section on their own results.

#### Scenario: Two missing

- **WHEN** a teacher opens the record of C, who has no result in `1st test`, which assesses `1.1` and `1.2`
- **THEN** the section says that C is missing an assessment of `1.1` and `1.2`, names `1st test` at each, shows `1.3` as assessed with the homework `CDI`, and tells some for legal competence 1

#### Scenario: A legal competence without competences

- **WHEN** legal competence 3 has no competence
- **THEN** the record lists it with the words that it has no competence, and nothing below it

#### Scenario: The student's own view

- **WHEN** C opens their own results
- **THEN** no competence and no legal competence is named
