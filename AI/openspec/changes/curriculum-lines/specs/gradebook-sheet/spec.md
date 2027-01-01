## MODIFIED Requirements

### Requirement: A column's dialog holds its competences

In a course whose class follows a line that holds competences (`curriculum-lines`), or is planned for itself with some, the dialog of every column that can assess competences (`competences`) SHALL hold a group **Competences** with one box per competence of that line, in the line's order, each named by the label and name it has in that line, with its description on mouse-over and focus. The boxes SHALL stand under the name of their legal competence, those without one under a last heading that says so; in a curriculum without legal competences they SHALL stand without headings. A legal competence SHALL have no box. A competence the column takes from the line's ticks SHALL be shown ticked and unchangeable, with the words that it comes from the curriculum; every other box SHALL be the column's own tick and SHALL be saved as it changes. An exam's dialog SHALL show the same group with every box its own and none ticked for a new column; an exam without any competence SHALL be allowed. Hovering a column's header SHALL name, beside what it shows already, the competences the column assesses, by label and name. In a course without a curriculum, or whose class follows no line or a line without competences, the group SHALL NOT be shown. A tick of a column or a result for a competence the class's line does not hold - after the class changed its line - SHALL stay stored, SHALL have no box and SHALL NOT be named, and SHALL be shown again once the class's line holds the competence again. A sheet that cannot be edited SHALL name the competences on hover and SHALL change none.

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

#### Scenario: The class changes its line

- **WHEN** a participation column of `WMC` of `5CHIF` holds its own tick for `Kafka Streams einsetzen`, which only the class's own planning holds, and the class goes back to the line `Standard`
- **THEN** the column's dialog shows the boxes of `Standard` and none for `Kafka Streams einsetzen`, and the tick is shown again once the class's line holds that competence

#### Scenario: A course without a curriculum

- **WHEN** a teacher opens a column's dialog in a course that uses no curriculum
- **THEN** the dialog shows no group Competences
