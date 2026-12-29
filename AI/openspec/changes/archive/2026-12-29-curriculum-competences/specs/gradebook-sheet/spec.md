## MODIFIED Requirements

### Requirement: Exams stand in a group of their own

The sheet SHALL show a group **Exams** after the last category, on every course whatever its category weights, with a heading that carries a `+` and no weight. An editable sheet SHALL show the group even while it holds no column; a sheet that cannot be edited SHALL show it only when it holds one. The `+` SHALL open the column's dialog, which SHALL ask for the kind, a determination exam, an exam on request or an oral exam required by the teacher, a name and a date; without a name the column SHALL be named by its date. The dialog SHALL also hold the mode, counts with or replaces, and one box per category the course uses, all ticked for a new column; it SHALL refuse a column that covers no category. The kind SHALL be fixed once the column exists; name, date, mode and covered categories SHALL stay changeable. An exam column SHALL have no maximum and no release. Each student's field SHALL take a whole grade from 1 to 5 and SHALL be saved, marked, noted and moved through with the arrow keys like a presentation's. The exams' columns SHALL be ordered by date like any category's, and each SHALL have its weight in the sheet's last row. Hovering an exam's header SHALL show, beside its name and date, its kind, its mode and the categories it covers. The popover of an exam's cell, the one that holds the cell's note, SHALL also hold that student's mode and one box per category the course uses, showing what applies to the student, and a way back to the column's. Changing them SHALL give the result a list and a mode of its own and SHALL be saved as it changes, like the note; it SHALL refuse a result that covers no category. For an exam's cell holding a result the popover SHALL therefore open with the focus, with or without a note. A cell whose result differs from its column in mode or covered categories SHALL show a small mark, with a name for assistive technology, and hovering it SHALL name the mode and the categories. A cell without a result SHALL offer neither. On a student's record as a teacher sees it, a category an exam replaces for that student SHALL name the exam.

#### Scenario: A course without any exam

- **WHEN** a teacher opens the sheet of a course that holds no exam column
- **THEN** the group Exams stands after the last category with its `+` and no column

#### Scenario: Adding a determination exam

- **WHEN** a teacher chooses the `+` of Exams, picks determination exam, names it `Feststellungsprüfung Huber` and gives a date
- **THEN** the dialog shows the mode counts with and every category of the course ticked, and saving adds the column to the group

#### Scenario: Adding an oral exam on request

- **WHEN** a teacher adds an exam on request named `Mündliche Prüfung`
- **THEN** the dialog shows the mode counts with and every category of the course ticked

#### Scenario: Grading one student

- **WHEN** the teacher types 3 into one student's field of the exam column
- **THEN** the field is saved and shows 3, that student's row takes the colour of the new effective grade, and no other row changes

#### Scenario: Another reach for one student

- **WHEN** an exam column covers every category and a teacher, in the popover of student A's cell, chooses replaces and unticks all but manual tests and short tests
- **THEN** it is saved, A's cell shows the mark, A's row takes the colour of the new effective grade, and every other student's cell and row stay as they were

#### Scenario: Reading a cell's reach

- **WHEN** a teacher hovers the mark of that cell
- **THEN** it names the mode replaces and the categories manual tests and short tests

#### Scenario: Back to the column's reach

- **WHEN** the teacher chooses the way back to the column's in that popover
- **THEN** the boxes show the column's categories again and the cell's mark is gone

#### Scenario: No category chosen

- **WHEN** a teacher unticks every category in an exam's dialog and saves
- **THEN** the dialog refuses it and the column stays as it was

#### Scenario: The header says what the exam does

- **WHEN** a teacher hovers the header of an exam that replaces manual tests and short tests
- **THEN** the hover names its kind, the mode replaces and those two categories

#### Scenario: A replaced category on the record

- **WHEN** a student's manual tests are replaced by the exam `Feststellungsprüfung Huber`
- **THEN** the student's record shows the manual-test category with the exam's grade and names the exam, and lists the student's test results below as before

#### Scenario: A closed year

- **WHEN** a teacher opens a closed year's sheet of a course without any exam column
- **THEN** the sheet shows no Exams group

#### Scenario: Adding an oral exam required by the teacher

- **WHEN** a teacher chooses the `+` of Exams
- **THEN** the dialog offers three kinds, the third named `Mündlich (vom Lehrer verlangt)` in German, and a column of that kind starts counting with, with every category of the course ticked

## ADDED Requirements

### Requirement: A column's dialog holds its competences

In a course whose curriculum holds competences, the dialog of every column that can assess competences (`competences`) SHALL hold a group **Competences** with one box per competence of the curriculum, in the curriculum's order, each named by its number and name, with its description on mouse-over and focus. A competence the column takes from the curriculum SHALL be shown ticked and unchangeable, with the words that it comes from the curriculum; every other box SHALL be the column's own tick and SHALL be saved as it changes. An exam's dialog SHALL show the same group with every box its own and none ticked for a new column; an exam without any competence SHALL be allowed. Hovering a column's header SHALL name, beside what it shows already, the competences the column assesses, by number and name. In a course without a curriculum, or whose curriculum holds no competence, the group SHALL NOT be shown. A sheet that cannot be edited SHALL name the competences on hover and SHALL change none.

The popover of an exam's cell that holds a result SHALL also hold one box per competence, showing what applies to the student, and the way back to the column's SHALL take the student's own competences away too. A cell whose result differs from its column in its competences SHALL show the mark of a cell that differs in mode or covered categories, and hovering it SHALL name the competences as well.

#### Scenario: A test planned in the curriculum

- **WHEN** a teacher opens the dialog of the test `1st test`, whose page carries the competences 1 and 2 in the curriculum
- **THEN** the boxes 1 and 2 are ticked and cannot be changed, and the boxes 3 and 4 can be ticked

#### Scenario: A participation column

- **WHEN** a teacher ticks competence 4 in the dialog of a participation column
- **THEN** it is saved without a further button, and the header's hover names competence 4

#### Scenario: An oral exam

- **WHEN** a teacher adds an oral exam required by the teacher and ticks the competences 1 and 2 in its dialog
- **THEN** the column assesses 1 and 2 for every student graded in it

#### Scenario: Another competence for one student

- **WHEN** a teacher unticks 1 and ticks 3 in the popover of student B's cell of that exam
- **THEN** B's cell shows the mark, its hover names the competences 2 and 3, and the way back to the column's removes the mark

#### Scenario: A course without a curriculum

- **WHEN** a teacher opens a column's dialog in a course that uses no curriculum
- **THEN** the dialog shows no group Competences

### Requirement: The sheet marks students who miss an assessment

On the sheet of a course of an open school year, a student who is missing competences (`competences`) SHALL carry a mark at their name: a sign with the number of missing competences, the same on the sheet of either semester. It SHALL NOT be told by colour alone, SHALL be named for assistive technology with that number, SHALL be reachable by keyboard, and SHALL show on mouse-over and focus the missing competences by number and name. The mark SHALL follow every saved result and every changed tick without a reload, and a student who is missing nothing SHALL carry none.

When competences of the curriculum are not assessed in the course yet, one line below the sheet's line of actions SHALL say how many, and SHALL name them by number and name on demand. Without such competences the line SHALL NOT be shown. A sheet that cannot be edited because its year is closed SHALL show neither.

#### Scenario: One student was absent

- **WHEN** `1st test` assesses the competences 1 and 2 and every student but C has a result in it
- **THEN** C's name carries the mark with the number 2, its hover names both competences, and no other row carries a mark

#### Scenario: The result is entered

- **WHEN** the teacher types C's points into `1st test`
- **THEN** the mark at C's name is gone without a reload

#### Scenario: Not assessed yet

- **WHEN** two of the four competences of `WMC 4` are assessed by no column with results
- **THEN** the line below the actions says that 2 competences are not assessed yet, and opening it names them

#### Scenario: Everything assessed

- **WHEN** every competence is assessed in the course and every student in every one of them
- **THEN** the sheet shows no mark and no line

### Requirement: A student's record lists the competences

A student's page as a teacher sees it SHALL show, in a course whose curriculum holds competences and whose school year is open, a section **Competences** with the competences in the curriculum's order, each with its number, its name and one of three states, in words: assessed, with the names of the columns in which the student has a result that assesses it; missing, with the names of the columns that assess it; or not assessed in the course yet. A missing competence SHALL stand out from the others by more than colour. The section SHALL start with the sentence that the person is missing an assessment of the competences that follow when there are any, and SHALL say that none is missing otherwise. A student SHALL NOT see this section on their own results.

#### Scenario: Two missing

- **WHEN** a teacher opens the record of C, who has no result in `1st test`, which assesses the competences 1 and 2
- **THEN** the section says that C is missing an assessment of the competences 1 and 2, names `1st test` at each, and shows competence 3 as assessed with the homework `CDI`

#### Scenario: The student's own view

- **WHEN** C opens their own results
- **THEN** no competence is named
