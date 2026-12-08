## MODIFIED Requirements

### Requirement: The evaluation shows the grade distribution, the averages and the missing results

A column's evaluation SHALL show:

- the column's name, its date and its category;
- the **grade distribution**: for each grade from 1 to 5, the number of results with that grade, as a number and as a bar whose length is proportional to that number. The bars SHALL take the grade colours - 1 light green, 2 dark green, 3 yellow, 4 orange, 5 red - following the grade colours (`gradebook-sheet`, "Rows are coloured by their grade"). Each number SHALL stay visible beside its bar, so the colour is never its only carrier. A grade with no result SHALL be shown with 0;
- the **average grade**: the mean of the results' grades, with one decimal;
- the **average percentage**: the mean of the results' fractions, as a whole percentage;
- the **number of results** and the **number of students without a result**.

A result's grade SHALL be the grade the sheet shows for it: the grading scale applied to its fraction, and for a result entered as a grade, that grade. Numbers SHALL be written in the teacher's locale (`locale-formats`). While the column holds no result, the evaluation SHALL show the distribution with 0 for every grade, no averages, and the number of students without a result.

#### Scenario: A test out of 24

- **WHEN** the scale is 88/75/63/50, the manual-test column `1st test` is out of 24, and four students have the results 22, 18, 16 and 11
- **THEN** the distribution reads one 1, one 2, one 3, none 4 and one 5
- **AND** the average grade is 2,8 and the average percentage 70 %

#### Scenario: Results still missing

- **WHEN** a course's roster has 25 students who have not left, and 22 of them have a result in a column
- **THEN** the evaluation shows 22 results and 3 without a result

#### Scenario: Nothing entered yet

- **WHEN** a teacher opens the evaluation of a column that holds no result, in a course of 25 students
- **THEN** every grade shows 0, no average is shown, and 25 are shown without a result

#### Scenario: A German-speaking teacher

- **WHEN** the average grade is 2.75 and the teacher's locale is German
- **THEN** the evaluation shows `2,8`

### Requirement: The evaluation opens as a popup

The evaluation SHALL be shown as a popup over the page it was opened from, without leaving that page. It SHALL be closed with a close button, with Escape, and by choosing the shaded page behind it. Closing it SHALL leave the page as it was. The popup SHALL follow the page's light or dark mode, like the sheet's column dialog (`gradebook-sheet`, "The column dialog follows light and dark mode"), and every text and bar in it SHALL be legible in either mode. It SHALL show the results as they are when it is opened.

#### Scenario: Closing with Escape

- **WHEN** a teacher opens a column's evaluation from the sheet and presses Escape
- **THEN** the popup closes, and the sheet shows the same semester at the same scroll position

#### Scenario: Dark mode

- **WHEN** a teacher opens an evaluation in dark mode
- **THEN** the popup's background, text and neutral bars are dark-mode colours, and the five coloured bars are legible against it
