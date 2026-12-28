## RENAMED Requirements

- FROM: `### Requirement: A points test shows its grade, its points in the marked row`
- TO: `### Requirement: A typed column shows its grade, the typed value in the marked row`

## MODIFIED Requirements

### Requirement: A typed column shows its grade, the typed value in the marked row

In a manual-test, short-test or homework column, whose results are typed as points out of a maximum or as a percentage, a cell holding a result SHALL show that result's grade on the course's grading scale, computed from the value the result counts as (after a group factor A:B). In a row that is not marked, the cell SHALL show the grade alone, and hovering it SHALL show the typed value: the points out of the maximum and the percentage for a column with a maximum, the percentage for a column without one. In the marked row, the cell SHALL show the field with the typed value, editable as before, with the grade beside it as text. The grade SHALL be display only: it SHALL NOT be editable and SHALL NOT be stored. After a result is saved, its grade SHALL show the new value without reloading the sheet. A cell without a result SHALL show no grade. Arrow-key movement SHALL reach the field of every row, and moving into a row SHALL mark it and show its typed value. A sheet that cannot be edited, such as a closed year's, SHALL show the grade with the typed value on hover. Columns of grades and a project's `+`/`−` columns SHALL show their results as before.

#### Scenario: Reading the grades

- **WHEN** a manual-test column is out of 24 on a course with the scale 88/75/63/50, a student has 17 points, and the student's row is not marked
- **THEN** the cell shows 3, and hovering it shows 17/24 and 70.8 %

#### Scenario: Changing the points in the marked row

- **WHEN** a teacher clicks that student's cell, which marks the row, and changes 17 to 19
- **THEN** the field shows 19 with the grade 2 beside it, and after the save the result is 19/24

#### Scenario: Leaving the row

- **WHEN** the teacher moves with the down arrow to the next student
- **THEN** the first student's cell shows the grade 2 alone, and the next student's cell shows its field and grade

#### Scenario: A raised result

- **WHEN** a student's 18/24 is raised by the group factor to 90 %
- **THEN** the cell shows the grade 1

#### Scenario: A column in percent

- **WHEN** a manual-test column has no maximum, the scale is 88/75/63/50, a student has 75 %, and the student's row is not marked
- **THEN** the cell shows 2, hovering it shows 75 %, and marking the row shows the field with 75 and the grade 2 beside it

#### Scenario: A homework in points

- **WHEN** a homework column is out of 10, the scale is 88/75/63/50, a student has 9 points, and the student's row is not marked
- **THEN** the cell shows 1, and hovering it shows 9/10 and 90 %

#### Scenario: A homework not handed in

- **WHEN** a student has no result in a homework column, whatever the cell's note says
- **THEN** the cell shows no grade, and the student's homework category is computed without that column

#### Scenario: A column of grades

- **WHEN** a participation column holds the grade 2 for a student
- **THEN** the cell shows the field with 2 in every row, as before

### Requirement: Participation marks recorded before grades become grades

A participation result recorded as `+` or `−` before participation took grades SHALL become a grade once, when the module's database is upgraded: `+` SHALL become the grade 1 and `−` the grade 5. From then on it SHALL count and show like every other participation grade. This SHALL hold for results of closed school years as well, so that a closed year's participation shows as grades too. The upgrade SHALL keep every result's column, student, date and note, and SHALL NOT touch a project's `+`/`−` marks.

#### Scenario: A + from October

- **WHEN** a student had `+` in a participation column dated 2026-10-02 before the upgrade, and the scale is 88/75/63/50
- **THEN** after the upgrade the field shows the grade 1 and the result counts as 1.00

#### Scenario: A − from October

- **WHEN** a student had `−` in a participation column before the upgrade, and the scale is 88/75/63/50
- **THEN** after the upgrade the field shows the grade 5 and the result counts as 0.25

#### Scenario: A project's marks stay marks

- **WHEN** a project's mark column holds `+` and `−` before the upgrade
- **THEN** after the upgrade it still holds `+` and `−` and counts in no category

## ADDED Requirements

### Requirement: A typed column can be switched to its typed values

The dialog of a manual-test, short-test or homework column that a teacher types results into SHALL offer a switch that shows the column's typed values in place of its grades. While it is on, every row of that column SHALL show the field with the typed value and the grade beside it as text, as the marked row does, and the column's header SHALL carry a mark that says so, with a name for assistive technology. The switch SHALL apply to that column alone. It SHALL NOT be stored: it SHALL hold while the sheet stays open, across a change of the semester shown, and SHALL be off again after the page is loaded anew. Switching SHALL NOT change any result, weight or grade. A column of grades, a project's `+`/`−` column, an online test's column and the computed column of a test on paper SHALL offer no such switch. A sheet that cannot be edited, whose columns have no dialog, SHALL offer no switch either; its typed values stay on hover.

#### Scenario: Reading a column's points

- **WHEN** a teacher switches the manual-test column `1st test`, out of 24, to its typed values
- **THEN** every row of that column shows its points with the grade beside it, the header is marked, and every other column still shows grades

#### Scenario: Back to grades

- **WHEN** the teacher switches the column back
- **THEN** only the marked row shows its points, and the header's mark is gone

#### Scenario: After a reload

- **WHEN** a column is switched to its typed values and the teacher loads the sheet anew
- **THEN** the column shows grades again

#### Scenario: A closed year

- **WHEN** a teacher opens the sheet of a closed year, which holds a homework column out of 10 with 9 points for a student
- **THEN** the column offers no switch, its cell shows the grade 1, and hovering it shows 9/10 and 90 %

#### Scenario: A participation column

- **WHEN** a teacher opens the dialog of a participation column
- **THEN** it offers no such switch

### Requirement: Exams stand in a group of their own

The sheet SHALL show a group **Exams** after the last category, on every course whatever its category weights, with a heading that carries a `+` and no weight. An editable sheet SHALL show the group even while it holds no column; a sheet that cannot be edited SHALL show it only when it holds one. The `+` SHALL open the column's dialog, which SHALL ask for the kind, a determination exam or an exam on request, a name and a date; without a name the column SHALL be named by its date. The dialog SHALL also hold the mode, counts with or replaces, and one box per category the course uses, all ticked for a new column; it SHALL refuse a column that covers no category. The kind SHALL be fixed once the column exists; name, date, mode and covered categories SHALL stay changeable. An exam column SHALL have no maximum and no release. Each student's field SHALL take a whole grade from 1 to 5 and SHALL be saved, marked, noted and moved through with the arrow keys like a presentation's. The exams' columns SHALL be ordered by date like any category's, and each SHALL have its weight in the sheet's last row. Hovering an exam's header SHALL show, beside its name and date, its kind, its mode and the categories it covers. The popover of an exam's cell, the one that holds the cell's note, SHALL also hold that student's mode and one box per category the course uses, showing what applies to the student, and a way back to the column's. Changing them SHALL give the result a list and a mode of its own and SHALL be saved as it changes, like the note; it SHALL refuse a result that covers no category. For an exam's cell holding a result the popover SHALL therefore open with the focus, with or without a note. A cell whose result differs from its column in mode or covered categories SHALL show a small mark, with a name for assistive technology, and hovering it SHALL name the mode and the categories. A cell without a result SHALL offer neither. On a student's record as a teacher sees it, a category an exam replaces for that student SHALL name the exam.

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
