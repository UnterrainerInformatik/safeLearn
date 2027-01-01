# gradebook-sheet Specification

## Purpose
Defines the gradebook as a sheet - one column per assessment, one row per student, every field saved as it changes - and the table conventions the module's other tables share with it.

## Requirements

### Requirement: Results are recorded in assessment columns

A course's manual results SHALL be organized in columns. A column SHALL belong to one category - manual tests, short tests, presentations, projects, participation or homework - and SHALL carry a name, a date and, for manual tests, short tests and homework, optionally a maximum number of points. The date SHALL lie in the course's school year and SHALL decide the semester of every result in the column; a project's `+`/`−` column is the exception, see "A project has an end grade and `+`/`−` columns for the record". A student SHALL have at most one result per column. Every rule of the gradebook about results stays as it is: a test, short-test or homework result is points out of the column's maximum or, without a maximum, a percentage, and a participation, presentation or project result is a grade from 1 to 5.

#### Scenario: A paper test as a column

- **WHEN** a teacher adds a manual-test column `1st test`, dated 2026-11-03, out of 24, and enters 17 for a student
- **THEN** the student has a result of 17/24 in the manual-test category, dated 2026-11-03

#### Scenario: A short test as a column

- **WHEN** a teacher adds a short-test column `Quiz 1`, dated 2026-11-10, out of 6, and enters 5 for a student
- **THEN** the student has a result of 5/6 in the short-test category, dated 2026-11-10, and none in the manual-test category

#### Scenario: Two results in one column

- **WHEN** a result for a student exists in a column and a teacher enters another value in the same field
- **THEN** the student still has exactly one result in that column, with the new value

### Requirement: A column is added with the + of its category

The sheet SHALL show a `+` at the top of each of the categories manual tests, short tests, presentations, projects, participation and homework, as long as the category is in use. Using it SHALL open a dialog asking for the column's name, date and, where the category has one, maximum, and SHALL add a column to that category; in the projects category it SHALL add a project. A column added without a name SHALL be named by its date. The online-test category SHALL have no `+`: its columns are the online tests themselves. A column's name, date and maximum SHALL be changed in the same dialog, opened by choosing the column's header. Each of its fields SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field. Changing the maximum SHALL be refused while a result in the column has more points than the new maximum. The dialog SHALL offer to delete the column. Deleting a column SHALL remove its results and its notes, and SHALL ask for confirmation first when it has any of either.

#### Scenario: A participation column

- **WHEN** a teacher uses the `+` of participation and enters the date 2026-11-04
- **THEN** a participation column dated 2026-11-04 appears, without a maximum, and each student has a field for a grade from 1 to 5 in it

#### Scenario: Changing the maximum

- **WHEN** a column out of 24 holds a result of 20 points and a teacher chooses its header and changes the maximum to 30
- **THEN** the result becomes 20/30 and the proposals follow
- **AND** changing the maximum to 18 instead is refused at the field, and the column keeps 24

#### Scenario: Renaming a column

- **WHEN** a teacher chooses the header of the column `1st test`, changes its name to `1st test (group A)` and closes the dialog
- **THEN** the header shows `1st test (group A)`, without any further save action

#### Scenario: Deleting a column

- **WHEN** a teacher chooses the header of a column holding 25 results and deletes it from the dialog
- **THEN** the dialog asks for confirmation first, and only after it the column and its results are gone

#### Scenario: Deleting a column holding only notes

- **WHEN** a teacher deletes a column that holds no result but two notes
- **THEN** the dialog asks for confirmation first, and only after it the column and its notes are gone

#### Scenario: A presentation column

- **WHEN** a teacher uses the `+` of presentations and enters the name `Referat Git`
- **THEN** a presentation column `Referat Git` appears, asking for no maximum, and each student has a field for a grade in it

### Requirement: Columns are grouped by category, newest furthest right

The sheet SHALL show the columns grouped by category, in the category order of the config sheet - online tests, manual tests, short tests, presentations, projects, participation, homework - each category's columns side by side, leaving out every category weighted 0 %. The category SHALL be a heading row above its columns, spanning all of them, with the category's weight and `+` in it, and the columns' own headers below it. Within a category the columns SHALL be ordered by date, the newest furthest right, and columns of the same date by when they were added. Within the projects category each project SHALL be a group of its own, ordered by the project's date, as defined by "A project has an end grade and `+`/`−` columns for the record".

#### Scenario: Two header rows

- **WHEN** the manual-test category holds the columns `1st test` and `2nd test`
- **THEN** one heading `Manual tests` with its `+` spans both, and below it each column shows its name, date and maximum

#### Scenario: A column for an earlier date

- **WHEN** a manual-test column dated 2026-10-20 is added after one dated 2026-11-03
- **THEN** it stands left of the 2026-11-03 column, within the manual-test group

#### Scenario: Short tests beside the manual tests

- **WHEN** a course has columns in every category
- **THEN** the short-test group stands right of the manual-test group and left of the presentation group, and the project group stands right of the presentation group and left of the participation group

### Requirement: Every field is saved as it changes

Every field of the sheet SHALL be saved as soon as its value changes, without a separate save action. An entered value SHALL be saved, an emptied field SHALL remove the student's result in that column, and a value the server refuses SHALL be marked at the field with the reason while the stored value stays as it was. A field SHALL show while it is being saved and that it was saved. The proposal, the override and the grade of the student's row SHALL be updated from the server's answer.

#### Scenario: Entering a result

- **WHEN** a teacher types 18 into a student's field of a column out of 24 and leaves the field
- **THEN** the result is stored without any further action, and the row's proposal reflects it

#### Scenario: Emptying a field

- **WHEN** a teacher empties a field that held a result
- **THEN** that result no longer exists

#### Scenario: A refused value

- **WHEN** a teacher types 30 into a field of a column out of 24
- **THEN** the field is marked as refused with the reason, and the stored result is unchanged

### Requirement: Arrow keys move between the sheet's result fields

While a result field of the sheet has the focus, the arrow keys SHALL move the focus between result fields, for points, percent, grade and `+`/`−` fields alike. The down arrow SHALL move to the same column's field of the next student, the up arrow to that of the previous student. The right arrow SHALL move to the same student's field in the next column to the right, and the left arrow to the one to the left, but only while the text cursor stands at the end (right) or the start (left) of the field's text, so that the arrows still move the cursor inside a value being typed. An empty field counts as both. Moving SHALL save the field being left, as leaving it by any other means does. At the edge of the sheet the focus SHALL stay where it is. Left and right SHALL pass over category boundaries as if the columns were one row. The arrows SHALL NOT change a field's value: a `+`/`−` field (a project's mark) is set by typing `+` or `-`, a grade field by typing the grade, and a participation field also by typing `+`, `o` or `-`, which it shows as the grade 1, 3 or 5 once saved. The grade cell and its popover SHALL NOT take part in arrow movement. Tab and Shift+Tab SHALL move along the row as the browser does. Enter in a result field SHALL do what the down arrow does: save the field and move the focus to the same column's field of the next student.

#### Scenario: Entering a test for the class

- **WHEN** a teacher types 18 into the first student's field of a column and presses the down arrow
- **THEN** 18 is saved for the first student and the focus is in the second student's field of the same column

#### Scenario: Along a row

- **WHEN** a teacher types 18 into a field, so the cursor stands at the end of `18`, and presses the right arrow
- **THEN** 18 is saved and the focus is in the same student's field of the next column
- **AND** pressing the left arrow there, in an empty field, brings the focus back to the field holding 18

#### Scenario: Moving the cursor inside a value

- **WHEN** a field holds `17.5` with the cursor at its end and the teacher presses the left arrow
- **THEN** the cursor moves one character to the left inside the field, and the focus stays in the field

#### Scenario: Participation marks down the list

- **WHEN** a teacher in a participation column types `+`, presses the down arrow, types `o`, presses the down arrow, types `-`, presses the down arrow, types `2` and presses the down arrow again
- **THEN** the first four students show the grades 1, 3, 5 and 2, and the focus is in the fifth student's field

#### Scenario: Enter down the list

- **WHEN** a teacher types 18 into the first student's field of a column and presses Enter
- **THEN** 18 is saved for the first student and the focus is in the second student's field of the same column

#### Scenario: The first column's left edge

- **WHEN** the focus is in a student's field of the leftmost result column and the teacher presses the left arrow in the empty field
- **THEN** the focus stays in that field and does not move to the grade cell

### Requirement: The sheet keeps the student and the grade in view

Each row SHALL begin, from the left, with the student's name and the student's grade cell; the Matura toggle stands between them where the sheet offers it (`exam-participant-role`), and the whole year adds the winter grade before the grade cell (`year-grade`). Above 700 px these leading columns SHALL stay in place when the sheet is wider than the screen. Up to 700 px only the name SHALL stay in place, showing the last name and the first name's initial ("Aigner L."), with the full name on hover and as its accessible name, and the grade cell SHALL scroll with the other columns. Every other column SHALL scroll horizontally within the sheet, not the page. The explanation that a result without a maximum is a percentage SHALL stand once above or below the sheet, not in its cells.

The grade cell SHALL hold, in one column, what proposal, override and grade held before: the effective grade, large; beside it the percentage the proposal rests on; a mark where the teacher's override decides the grade, distinct without colour; and the marks of the semester's private note and feedback ("Private note and feedback are written in the sheet"). Hovering the cell SHALL show the proposal with its percentage, the override if there is one, and the texts that exist. A row without a proposal SHALL show `–`. Choosing the grade cell SHALL open the popover that holds the proposal, the override, the private note and the feedback; the override SHALL be chosen there, saved as it changes like every field of the sheet, and the row's grade, mark and colour SHALL follow at once.

#### Scenario: A wide sheet

- **WHEN** a course has thirty columns and the sheet is wider than the screen at 1440 px
- **THEN** a horizontal scrollbar belongs to the sheet, and while scrolling the names and grade cells stay visible

#### Scenario: Setting an override in the sheet

- **WHEN** a student's proposal is 3 at 61 %, and a teacher chooses the student's grade cell and sets the override to 2
- **THEN** the override is stored, and the grade cell shows 2, large, with 61 % beside it and the override mark, and hovering it names the proposal 3 and the override 2

#### Scenario: Removing the override

- **WHEN** the teacher sets that override back to none
- **THEN** the grade cell shows 3 without the override mark, and the row's colour follows

#### Scenario: Opening the sheet

- **WHEN** a teacher opens the winter sheet of a course with 22 students and 15 columns at 1440×900, with the corpus sidebar folded
- **THEN** at least twelve student rows and ten result columns are visible without scrolling

#### Scenario: On a phone

- **WHEN** a teacher opens the same sheet at 390 px
- **THEN** the name column shows `Aigner L.`, stays in place while the sheet scrolls sideways, and at least two result columns are visible beside it

### Requirement: A row can be marked

A click on a row of the sheet SHALL mark it visibly. Marking another row SHALL unmark the first, so at most one row is marked. Clicking into a field of a row SHALL mark that row as well. The marking SHALL be a reading aid only: it SHALL NOT be stored and SHALL NOT change any data.

#### Scenario: Following a student across

- **WHEN** a teacher clicks the row of one student and then the row of another
- **THEN** only the second row is marked

### Requirement: The module's other tables follow the same conventions

The module's other tables - the classes of a school year, a class's roster, a course's config sheet, and a student's entries - SHALL mark rows on click in the same way. A table whose first column names the row SHALL keep that column in place when the table scrolls horizontally. A field that can be stored on its own SHALL be saved as it changes, with the same marking of saving, saved and refused. The config sheet's weights SHALL be saved as they change whenever they add up to 100 %, and SHALL show the sum and not be saved while they do not.

#### Scenario: Changing weights

- **WHEN** a teacher changes manual tests from 25 % to 35 %, and then participation from 25 % to 15 %
- **THEN** nothing is saved after the first change, which leaves the sum at 110 %, and the weights are saved after the second, which brings it back to 100 %

### Requirement: Results recorded before the sheet keep their place

Results recorded before columns existed SHALL be placed into columns when the module's database is migrated: results of the same course, kind, date, maximum and note SHALL share one column, named by the note or, without one, by the kind and date. No result, proposal or override SHALL change in the move.

#### Scenario: A class's paper test entered before

- **WHEN** a course holds 25 manual-test entries dated 2026-11-03, out of 24, with the note `1st test`
- **THEN** after the migration they form one column `1st test`, dated 2026-11-03, out of 24, and every student's proposal is the same as before

### Requirement: The student sees a result by its column

A student's own results SHALL show each result with its column's name and date, and with the cell's note beside it where there is one. A column in which the student has a note but no result SHALL be shown to them with its name and date, no result, and the note. A student SHALL see nothing else of the sheet: neither other students' results or notes nor columns in which they have neither a result nor a note.

#### Scenario: A named test

- **WHEN** a student has 18 points in the column `1st test` out of 24
- **THEN** their results show `1st test`, its date and 18/24

#### Scenario: A result with a note

- **WHEN** a student has 9 points in the homework column `Greeting service` out of 10, with the note "You forgot GreetingService.java (-1)\nOtherwise great."
- **THEN** their results show `Greeting service`, its date, 9/10 and the note on two lines

#### Scenario: Only a note

- **WHEN** a student has no result but the note "Not handed in, due Friday" in the homework column `Greeting service`
- **THEN** their results show `Greeting service`, its date, no result and the note, and their homework category is the same as without that column

### Requirement: Online tests are read-only columns of their category

Every online test of a course SHALL be a column of the online-test category of the course's sheet, named by the test and dated by the start of its first sitting, ordered among the category's columns like any other column. A test without any sitting SHALL have no column yet. The column's fields SHALL show each participant's submitted result as points out of the test's total weight, and SHALL NOT be editable in the sheet: a result of an online test is changed only by the test itself. The date in the column's header SHALL link to the test. The arrow keys SHALL pass over the column's fields to the next editable field. Deleting a test's column from the sheet SHALL NOT be offered.

#### Scenario: A test written by the class

- **WHEN** the test `HTTP caching` with 4 questions, each weighing 1, had its first sitting on 2026-12-01 and a student submitted 3 correct
- **THEN** the online-test group shows a column dated 2026-12-01 whose details on hover name `HTTP caching`, its date links to the test, and that student's field shows 3/4 and cannot be typed into

#### Scenario: A weighted test

- **WHEN** the questions of `HTTP caching` weigh 1, 1, 1 and 3 and a student scored on the three of weight 1
- **THEN** that student's field shows 3/6

#### Scenario: Moving across an online-test column

- **WHEN** the focus is in the last manual column left of an online-test column and the teacher presses the right arrow at the end of the field's text
- **THEN** the focus moves to the next editable field to the right, past the online-test column

#### Scenario: A test only assembled

- **WHEN** a test exists but no sitting has been scheduled for it
- **THEN** the sheet shows no column for it

### Requirement: A student's page leads to the neighbouring students and back

A student's page in a course SHALL offer, at its top, a way back to the course's sheet for the shown semester, and ways to the previous and the next student in the sheet's order. The previous way SHALL be missing for the first student and the next way for the last. The semester SHALL be kept.

#### Scenario: Going through the class

- **WHEN** a teacher on the winter page of the third student of the sheet chooses the next student
- **THEN** the winter page of the fourth student opens

#### Scenario: Back to the sheet

- **WHEN** a teacher on a student's summer page chooses the way back
- **THEN** the course's sheet opens on the whole year

### Requirement: Private note and feedback are written in the sheet

Each student's grade cell SHALL show which of the shown semester's two texts (`gradebook`) exist: one mark for the private note and another for the feedback. Each mark SHALL be visibly filled while its text exists and SHALL be distinct from the other without colour alone. Hovering the cell SHALL show the existing texts, each labelled with its kind.

Choosing the grade cell - by click, by tap, or by Enter or Space while it has the focus - SHALL open a popover anchored at the cell, which SHALL hold the proposal with its percentage, the override, and two labelled multi-line fields: the private note and the feedback, holding the semester's texts. The feedback's label SHALL say that the student sees it, and the private note's label SHALL say that only teachers see it. At most one such popover SHALL be open; opening another SHALL close the first. Escape, choosing the cell again or a click outside SHALL close it, and closing it by key SHALL put the focus back on the grade cell. The fields SHALL grow with their text up to six lines high and scroll beyond that. Enter SHALL insert a line break. Each field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field of the sheet, and leaving it or closing the popover SHALL save it as leaving any field does. Once a field is saved, the cell's marks SHALL show the new state. The popover SHALL stay within the screen and SHALL NOT widen the sheet.

Where the sheet cannot be edited, the popover SHALL show the proposal, the override and the texts without fields. Either way, the texts SHALL be readable without hovering, also on a touch screen.

#### Scenario: Writing feedback for a student

- **WHEN** a teacher chooses the grade cell of a student without either text, types "Gut gemacht!" into the feedback field and closes the popover with Escape
- **THEN** the feedback is stored without any further save action, the private note is still empty, the cell's feedback mark is filled, and the focus is on the grade cell

#### Scenario: Going down the class

- **WHEN** a teacher opens the popover of one student, writes a private note, and then chooses the grade cell of the next student
- **THEN** the first popover closes, the first student's private note is saved, and the second student's popover is open with the focus in it

#### Scenario: Reading on a tablet

- **WHEN** a teacher on a tablet taps the grade cell of a student who has a private note
- **THEN** the private note's text is shown in the popover at the cell

#### Scenario: Another semester

- **WHEN** a student has feedback in the winter semester and none in the summer, and a teacher switches the sheet to the summer
- **THEN** the cell's feedback mark is empty, and the opened popover shows the summer's texts

#### Scenario: A closed year

- **WHEN** a teacher chooses the grade cell of a student in a closed year's sheet
- **THEN** the popover shows the proposal, the override and the texts, and offers no field

### Requirement: The module's table headings show names as they were entered

The headings of the gradebook and of the module's other tables SHALL show column names, test names and labels exactly as they were entered, without changing their case. Where the gradebook sheet shows a column's name only in the header's details on hover and in the column's dialog, it SHALL show it there as it was entered. Tables written in a corpus page's Markdown are not the module's tables and keep their own styling.

#### Scenario: A test name with lower-case words

- **WHEN** a test named "Quiz: HTTP and databases" appears as a column of the gradebook
- **THEN** the details of its column head read "Quiz: HTTP and databases", not "Quiz: HTTP And Databases"

#### Scenario: A column a teacher named

- **WHEN** a teacher names a gradebook column "oral check of chapter 3"
- **THEN** the sheet's details on hover and the column's dialog show it as "oral check of chapter 3", and so do the results of the students it concerns

### Requirement: Short tests count with a weight of their own

Short tests SHALL be a category of their own with their own weight on a course's config sheet, beside online tests, manual tests, presentations, projects, participation and homework. The seven weights SHALL add up to 100 %. The short-test category SHALL enter a semester's proposal like every other category: as the mean of its results, weighted by its weight, and left out with the remaining weights scaled up while it has no result. A new course SHALL start with 20 % for each of online tests, manual tests, short tests, participation and homework, and 0 % for presentations and projects. A course that existed before short tests SHALL get a short-test weight of 0 %, keeping its other weights, so that none of its proposals changes until a teacher changes its weights.

#### Scenario: A quiz weighs less than a test

- **WHEN** the weights are manual tests 60 % and short tests 40 %, the others 0 %, a student has 12/24 in one manual-test column and 6/6 in one short-test column
- **THEN** the student's fraction is 0.6 × 0.5 + 0.4 × 1 = 0.7

#### Scenario: A course from before

- **WHEN** a course had the weights 40/30/15/15 before short tests existed
- **THEN** its config sheet shows online tests 40 %, manual tests 30 %, short tests 0 %, presentations 0 %, projects 0 %, participation 15 %, homework 15 %, and every proposal is what it was

#### Scenario: A new course

- **WHEN** a teacher creates a course without setting weights
- **THEN** online tests, manual tests, short tests, participation and homework have 20 % each, and presentations and projects 0 %

### Requirement: A column's header is compact and shows its details on hover

A column's header SHALL show the column's name on at most two lines, cut off with an ellipsis beyond that, and below it, in smaller text, its date as day and month and, for a column with a maximum, the maximum, as text and not as input fields. A column named by its date SHALL show that date once, without a name line. A column's width SHALL follow its result fields, and its name SHALL wrap within about twelve characters, not widen the column beyond that; the width SHALL NOT follow editing controls. The header row SHALL be as high as its highest header, not higher. Hovering anywhere over the header cell, not only over its text, SHALL show the column's full name, its full date with the year, and its maximum or that it takes percent. Where the header can be chosen, the whole header cell SHALL be the area that is chosen and that is marked on hover. A category's heading SHALL wrap between words, so that a category without columns takes up a single column no wider than the longest word of its heading or its placeholder. The leading columns' headings SHALL be short enough that none of them is wider than what the column holds.

#### Scenario: A test column

- **WHEN** a German-speaking teacher's course has the manual-test column `1st test`, dated 2026-09-27, out of 24
- **THEN** its header reads `1st test` and, smaller below, `27.09.` and `/24`, and hovering over it shows `1st test`, `27.09.2026` and the maximum 24

#### Scenario: A long name

- **WHEN** a homework column is named `HÜ 4 Fetch, Promises and the event loop`
- **THEN** its header shows the name on two lines, cut off with an ellipsis, the column is no wider than about twelve characters, and hovering shows the whole name

#### Scenario: A participation round

- **WHEN** a participation column was added without a name and dated 2026-09-17
- **THEN** its header shows `17.09.` once, and hovering over it shows `17.09.2026` once, not the date twice

#### Scenario: Hovering beside the text

- **WHEN** a teacher points at the header cell of a column out of 24 below its `/24`, where the cell has no text
- **THEN** the column's details are shown and the header is marked as chosen on hover, as when pointing at the date itself
- **AND** clicking there opens the column's dialog

#### Scenario: A sheet of nine columns

- **WHEN** a course has three manual-test, four participation and two homework columns, each named in at most twelve characters, and no online test
- **THEN** each column is about as wide as its result field or its name, whichever is wider, and no column is wider than about twelve characters

#### Scenario: A low header

- **WHEN** every column of a course has a name of one line
- **THEN** the header row is as high as one name line and the date line, without empty space below

#### Scenario: An empty category

- **WHEN** a course has no online test and no short-test column
- **THEN** the online-test and the short-test categories each take up a single column whose width is set by the longest word of its heading, with the weight on a line of its own where it does not fit

### Requirement: The column dialog follows light and dark mode

The dialog for adding a column through a category's `+` and for changing a column through its header SHALL be shown in the page's light or dark mode, for every category that has one: its background, its text, its fields, its date picker and its buttons, and the shading of the page behind it. Every text in it SHALL be legible against its background in either mode.

#### Scenario: Adding a homework column in dark mode

- **WHEN** a teacher with dark mode chosen uses the `+` of homework
- **THEN** the dialog has a dark background with light text, its name, date and maximum fields are dark with light text, and its buttons look like the module's buttons in dark mode

#### Scenario: Editing a column in light mode

- **WHEN** a teacher with light mode chosen opens a manual-test column's dialog through its header
- **THEN** the dialog is light with dark text, as before

#### Scenario: Switching the mode with the dialog closed

- **WHEN** a teacher switches from light to dark mode and then opens a participation column's dialog
- **THEN** the dialog is shown in dark mode without reloading the page
### Requirement: A category weighted 0 % is not in use and is hidden

A category whose weight on the config sheet is 0 % SHALL be treated as not in use. Its column group, its heading and its `+` SHALL be absent from the sheet. Its category line SHALL be absent from a student's record for teachers. Its entries and its category line SHALL be absent from the student's own results. A category not in use SHALL count in no proposal. The config sheet SHALL keep showing every category with its weight, so that a teacher can bring a hidden category back. For a category at 0 % that holds columns, it SHALL say how many columns are hidden. Columns and results of a category not in use SHALL stay stored unchanged. When its weight rises above 0 % they SHALL show and count again as they were. Weights SHALL be changeable at any time of the school year, as long as the year is not closed, and every view SHALL follow a change the next time it is shown.

#### Scenario: Not using homework

- **WHEN** a teacher sets homework to 0 % and raises participation by the same amount
- **THEN** the sheet shows no homework group and no homework `+`, and neither the student's record nor the student's own results show a homework line

#### Scenario: Bringing a category back mid-semester

- **WHEN** a course held two homework columns with results, a teacher set homework to 0 % in October and sets it to 10 % again in December
- **THEN** both columns and every result in them show again as they were, and from then on they count in the proposals with 10 %

#### Scenario: Results of a hidden category do not count

- **WHEN** homework is 0 % and a student has 0/10 in a homework column
- **THEN** the student's proposal is the same as without that result

### Requirement: Presentations count with a grade each

Presentations SHALL be a category of their own with their own weight on the config sheet. A course SHALL be able to hold any number of presentation columns. A presentation column SHALL have a name and a date and no maximum. Each student's field in it SHALL take a whole grade from 1 to 5, and SHALL show the grade as entered. The field SHALL be saved, marked and moved through with the arrow keys like every other result field.

#### Scenario: Grading a presentation

- **WHEN** a teacher types 2 into a student's field of the presentation column `Referat Git`
- **THEN** the field is saved and shows 2, and the student's presentations category counts it as the middle of grade 2's band

#### Scenario: Several presentations in a year

- **WHEN** a course holds the presentation columns `Referat Git` in November and `Referat Docker` in March
- **THEN** the winter sheet shows `Referat Git` in the presentation group and the summer sheet shows `Referat Docker`, each counting in its own semester

### Requirement: A project has an end grade and `+`/`−` columns for the record

Projects SHALL be a category of their own with their own weight on the config sheet. A course SHALL be able to hold any number of projects. A project SHALL have a name and a date, and SHALL be a column taking each student's end grade: a whole grade from 1 to 5, entered by the teacher. A project SHALL be able to hold any number of `+`/`−` columns, each with a name and a date in the school year. A student's field in one SHALL take `+` or `−` like a participation field. The marks SHALL be for the record only: they SHALL enter no category and no proposal, and SHALL not change the end grade.

In the sheet each project SHALL be a group within the projects category, headed by the project's name. Below the heading come its `+`/`−` columns ordered by date, and then its end-grade column, furthest right. The project's heading SHALL hold a `+` that adds a `+`/`−` column to that project. The project's date SHALL decide the semester of its end grade and the semester's sheet in which the project appears with all of its `+`/`−` columns, whatever their own dates. Choosing a project's heading SHALL open the dialog for its name and date. That dialog SHALL link to the project's page in the exam module (`project-handout`), and SHALL show whether the project has handouts and whether it is running. That dialog SHALL offer to delete the project. Deleting a project SHALL remove its `+`/`−` columns, every result in the project, and its handouts, groups and variable values, and SHALL ask for confirmation first when there is any result or handout. Deleting a running project SHALL be refused until it is ended.

#### Scenario: Notes during a project

- **WHEN** a teacher adds the project `Webshop` dated 2027-01-20, then uses the project's `+` twice and marks a student `+` and then `−`
- **THEN** the project group `Webshop` shows two `+`/`−` columns followed by its end-grade column, and the student's proposal is unchanged

#### Scenario: Entering the end grade

- **WHEN** the project `Webshop` is over and the teacher types 1 into a student's end-grade field
- **THEN** the student's projects category counts the grade 1, and the marks still count nowhere

#### Scenario: Marks dated before the project's semester

- **WHEN** the project `Webshop` is dated 2027-03-01, in the summer semester, and one of its `+`/`−` columns is dated 2027-01-15
- **THEN** that column appears in the summer sheet within `Webshop`, and the winter sheet shows nothing of `Webshop`

#### Scenario: Deleting a project

- **WHEN** a teacher deletes the project `Webshop`, which holds two `+`/`−` columns with marks and some end grades
- **THEN** the dialog asks for confirmation first, and afterwards the project, its `+`/`−` columns and all their results are gone

#### Scenario: From the sheet to the project page

- **WHEN** a teacher opens the dialog of the project `Webshop`, which has three handouts and is running
- **THEN** the dialog says that it has three handouts and is running, and links to the project page of `Webshop`

#### Scenario: Deleting a running project

- **WHEN** a teacher deletes the running project `Webshop`
- **THEN** it is refused with a message to end the project first, and the project is unchanged

### Requirement: Rows are coloured by their grade

Wherever a row of the gradebook stands for a grade, it SHALL be coloured by that grade, following the module's row colours (`exam-ui-conventions`): a **1** light green, a **2** dark green, a **3** yellow, a **4** orange, a **5** red, and a row **without a grade** neutral.

- **The sheet:** each student's row SHALL be coloured by the student's effective grade for the semester or the year shown: the teacher's override, or else the proposal. The colour SHALL follow every saved change of a result or of the override at once, without a reload. The rows of students who left SHALL be coloured the same way.
- **A student's record**, as a teacher sees it: the rows of the categories SHALL be coloured by each category's grade, the winter row by the winter grade, the proposal row by the proposal, and the row of the actual grade by the effective grade.
- **The results tables**, the student's own results and the entries on a student's record: each result's row SHALL be coloured by the grade of that result. A row without a grade, such as a project's mark, SHALL stay neutral.

The grade itself SHALL stay visible in the row, so the colour is never its only carrier.

#### Scenario: A failing student

- **WHEN** a student's effective grade in the winter semester is 5
- **THEN** the student's row in the winter sheet is red

#### Scenario: A good student

- **WHEN** a student's proposal is 2 and there is no override
- **THEN** the student's row is dark green

#### Scenario: Neither

- **WHEN** one student's effective grade is 3 and another's is 4
- **THEN** the first row is yellow and the second orange

#### Scenario: No grade

- **WHEN** a student has no result yet
- **THEN** the student's row is not coloured

#### Scenario: The override decides

- **WHEN** a student's proposal is 5 and the teacher sets the override to 4
- **THEN** the row turns from red to orange as soon as the override is saved

#### Scenario: A new result changes the colour

- **WHEN** a teacher enters a result that moves a student's proposal from 3 to 2
- **THEN** the student's row turns from yellow to dark green once the result is saved, without a reload

#### Scenario: The student's own results

- **WHEN** a student opens their results and one test was graded 5 and another 1
- **THEN** the row of the first is red and the row of the second is light green

### Requirement: Every cell can hold a note

Every cell of the sheet - one student in one column - SHALL be able to hold a note: a text of up to 4000 characters, kept as it was entered, line breaks included. This SHALL hold for every column: online tests, manual tests, short tests, presentations, a project's end grade, a project's `+`/`−` columns, participation and homework. A cell SHALL hold at most one note. A note SHALL NOT need a result: a cell can hold a note without a value, a value without a note, or both. Removing a cell's value SHALL leave its note in place, and removing its note SHALL leave its value in place. A note SHALL count in no calculation. A text that is empty or consists only of white space SHALL remove the note. A text longer than 4000 characters SHALL be refused, and the stored note SHALL stay as it was. Notes SHALL be editable and removable by any teacher, as results are.

#### Scenario: A note beside a homework's grade

- **WHEN** a teacher enters 9 in a student's field of the homework column `Greeting service` out of 10, and the note "You forgot GreetingService.java (-1)\nOtherwise great."
- **THEN** the cell holds the result 9/10 and the note with its line break, and the student's proposal is the same as without the note

#### Scenario: A note without a result

- **WHEN** a teacher sets the note "Not handed in, due Friday" in a student's empty cell of a homework column
- **THEN** the cell holds the note and no result, and the student's homework category is computed without an entry for that column

#### Scenario: Emptying the value keeps the note

- **WHEN** a cell holds the result 9/10 and a note, and a teacher empties the field
- **THEN** the result no longer exists and the note is still there

#### Scenario: A note that is too long

- **WHEN** a teacher enters a note of 4001 characters
- **THEN** it is refused with the reason, and the cell keeps the note it had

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

### Requirement: The column of an offline test with questions is computed and read-only

The column of an offline test with questions SHALL show each student's result as a percentage, computed from the correction table (`offline-test-questions`), and SHALL NOT be editable in the sheet. A student whose grades are not complete SHALL have an empty field. The arrow keys SHALL pass over the column's fields as over an online test's. The column's header SHALL link to the test, and its dialog SHALL offer the way to the correction table. The column's name, date and maximum SHALL follow the test, and its dialog SHALL NOT offer to change the maximum or to delete the column. Notes on its fields SHALL work as on any column.

#### Scenario: A computed field

- **WHEN** a student of `Quickie REST` has a complete row with the result 70.5 %
- **THEN** their field in the short-test column shows 70.5 % and cannot be typed into

#### Scenario: From the header to the grading

- **WHEN** a teacher opens the dialog of the column of `Quickie REST`
- **THEN** it offers the way to the test's correction table, and no field for a maximum and no delete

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

### Requirement: A test, a short test or a homework reaches its students only once released

Every column of kind test, short test or homework SHALL be either released or not released, whether it was created in the sheet, by an LLM or with an offline test. A new column of these kinds SHALL start not released. A column of these kinds that existed before releases of columns were introduced SHALL count as released, except the column of an offline test, which SHALL keep the release state its test had. Columns of participation, presentations, projects and their `+`/`−` columns, and online tests SHALL have no release: their results SHALL reach the student as soon as they are saved.

While a column is not released, no student SHALL receive anything of it by any page or request: neither a result nor a note in a cell of the column, and the column SHALL NOT be listed among the student's results. Its results SHALL NOT count in the category fractions, the proposal or the year grade shown to a student (`gradebook`). Teachers SHALL see and count every result of the column, released or not, in the sheet, the overview, a student's record, the evaluation and every other teacher's view.

The release SHALL always apply to every result of the column at once: every student, and every result entered later. There SHALL be no release of a single student's result. The button SHALL be labelled "Release all", and a teacher SHALL be able to release a column with it in the column's dialog and in the list of the notice above the sheet. Releasing SHALL change no result. From the release on, every result of the column and every note in it SHALL reach its student, and so SHALL every result entered, changed or deleted later. The time of the release SHALL be kept. A teacher SHALL be able to take a release back in the column's dialog; taking it back SHALL need a second click to apply, and afterwards the column SHALL be not released again and the time of the earlier release SHALL be dropped.

The header of a column that is not released SHALL be marked so that it stands out from the other headers by more than a small icon, and hovering over the mark SHALL say that the students do not see the results yet. Above the sheet, while the semester shown holds at least one column that is not released, the sheet SHALL show one notice of one line, whether the columns hold results or not. The notice SHALL say how many columns the students do not see and how many results they hold. It SHALL NOT be dismissable. Choosing it SHALL open a list with one line per such column, in the order of the columns in the sheet; each line SHALL name the column, say how many results its students do not see yet or that no result is entered yet, and carry its own "Release all" button. On release, the column's line and its header mark SHALL disappear and the notice's counts SHALL follow, without a reload; the notice SHALL disappear with the last such column. The column's dialog SHALL say whether the column is released and, if so, since when. A closed year's sheet SHALL show the marks and the notice, and its list without buttons. Release and its withdrawal SHALL be refused to any session that does not act as a teacher of the course, SHALL be refused for a column of a kind without a release, and SHALL be refused in a closed year.

#### Scenario: Grading a homework before releasing it

- **WHEN** a teacher creates the homework column `Greeting service` and types the grades of fifteen of twenty-four students
- **THEN** none of the fifteen students sees `Greeting service` among their results, and their proposal shown to them is the same as before
- **AND** the teacher's sheet shows the fifteen results and counts them in the proposals

#### Scenario: Releasing a short test from the notice

- **WHEN** the teacher opens the sheet in which the unreleased short test `Quickie 3` holds 24 results, chooses the notice and clicks "Release all" in the line of `Quickie 3`
- **THEN** the line, the notice and the header mark disappear without a reload, and every student sees their result of `Quickie 3` the next time they open their results

#### Scenario: A new column without results

- **WHEN** a teacher creates the test column `SEW Test 2` and has not typed a result yet
- **THEN** above the sheet one notice says that 1 column is hidden from the students, its list says that `SEW Test 2` holds no result yet, with "Release all", and its header carries the mark

#### Scenario: One notice per open column

- **WHEN** the semester shown holds the unreleased homework `HÜ 4` with 20 results, the unreleased short test `Quickie 3` with 8 and the unreleased offline test `POS Langtest 1` with none
- **THEN** one notice of one line stands above the sheet, saying 3 columns and 28 results, and its list holds three lines in the sheet's column order, each with its own "Release all"

#### Scenario: Releasing one of three

- **WHEN** the teacher releases `Quickie 3` from that list
- **THEN** the notice says 2 columns and 20 results, and the list holds the two other lines

#### Scenario: A participation round

- **WHEN** a teacher creates a participation column and types a `+` for a student
- **THEN** the student sees it the next time they open their results, and the sheet shows neither a notice nor a header mark for it

#### Scenario: A project

- **WHEN** a teacher enters the end grade of the project `Webshop` and a `+` in one of its `+`/`−` columns
- **THEN** the student sees both at once, and the column's dialog offers no release

#### Scenario: Existing columns after the update

- **WHEN** a homework column held results that students saw before releases of columns were introduced
- **THEN** after the update the column counts as released, its students still see those results, and the sheet shows no notice for it

#### Scenario: A result entered after the release

- **WHEN** a homework column is released and the teacher later types a late student's grade
- **THEN** that student sees it the next time they open their results, without another release

#### Scenario: Taking a release back

- **WHEN** a teacher clicks "Take back release" in the dialog of a released homework column and confirms with the second click
- **THEN** the column is not released, its students no longer see its results or notes, and the notice above the sheet counts it

#### Scenario: A student asks to release

- **WHEN** a student sends the request that releases a homework column
- **THEN** it is refused, and the column stays not released

### Requirement: The sheet's last row holds each column's weight

Every column of the categories online tests, manual tests, short tests, presentations, projects, participation and homework, including the computed column of an offline test on paper, SHALL carry a weight within its category, a whole percentage from 0 to 200, starting at 100 % for a new column and for every column that existed before. The sheet SHALL end with a row labelled as the weights, below every student, holding one field per column with the column's weight in percent; its label SHALL stay in place with the leading columns when the sheet scrolls sideways. Each field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field; a value that is not a whole number from 0 to 200 SHALL be refused at the field and the column SHALL keep its weight. The weight of an online test's column and of a computed paper-test column SHALL be changeable there although their results and other settings follow the test. A project's `+`/`−` column counts nowhere and SHALL have an empty cell in that row. A weight other than 100 % SHALL stand out from the weights at 100 %, and hovering over the column's header SHALL then also show that it counts with that weight. The arrow keys SHALL NOT move into the row of weights; it is reached by pointer or Tab. In a school year that is no longer current, the weights SHALL be shown but not changed, like every other field. A student SHALL see the weight beside their result in a column whose weight is not 100 %. Changing a weight SHALL change the proposals of every student with a result in that column the next time any page shows them.

#### Scenario: Devaluing one homework

- **WHEN** a teacher types 90 into the weight row below the homework column `HÜ 3` and leaves the field
- **THEN** the field is marked as saved and stands out, hovering over the header of `HÜ 3` says that it counts 90 %, and every student's homework category weighs `HÜ 3` with 90 against 100 for the other homework columns

#### Scenario: Devaluing an online test

- **WHEN** a teacher types 50 into the weight row below the online test `HTTP caching`
- **THEN** the test counts with 50 against 100 for the other online tests in every student's online-test category, and its header still links to the test

#### Scenario: An invalid weight

- **WHEN** a teacher types 250 or 92.5 into a weight field
- **THEN** the field is marked as refused and the column keeps its weight

#### Scenario: A new column

- **WHEN** a teacher adds a short-test column
- **THEN** its field in the weight row shows 100

#### Scenario: Arrow keys stop at the last student

- **WHEN** the focus is in the last student's field of a column and the teacher presses the down arrow
- **THEN** the focus stays in the sheet's student rows and does not move into the weight row

#### Scenario: The student sees the weight

- **WHEN** a student has 6/10 in the homework column `HÜ 3` weighing 90 %
- **THEN** their results show `HÜ 3`, its date, 6/10 and that it counts 90 %

#### Scenario: A project's marks

- **WHEN** a project has a `+`/`−` column
- **THEN** the weight row's cell below it is empty

### Requirement: A cell's note opens in a popover at the focused cell

The sheet SHALL give a note no room of its own: a cell holding a note SHALL show a small note mark beside its value, offering a pointer target of at least 24 × 24 px, and a cell without a note SHALL show nothing for it, except the outlined mark that offers a note where the sheet can be edited ("An empty cell offers its note"). Hovering the mark SHALL show the note's text. No column SHALL widen for its notes.

A cell's note field SHALL open in a popover beside the cell, at most for one cell at a time: the cell whose result field or note field has the focus. While a result field has the focus, the popover SHALL be open if the cell holds a note, so that the note can be read while entering the result, and closed if it holds none. The popover SHALL stand beside the cell, not over the cells of the same column below it, and SHALL stay within the screen. Its field SHALL be about 40 characters wide and SHALL grow with its text up to six lines high and scroll beyond that. Enter in it SHALL insert a line break and SHALL NOT move the focus. The field SHALL be saved as it changes, with the same marking of saving, saved and refused as every other field of the sheet, and leaving it SHALL save it as leaving any field does. When the focus leaves the cell, its popover SHALL close.

The note fields SHALL take part in arrow-key movement as they did in the active column: the right arrow at the end of a result field's text SHALL open the cell's popover, also for a cell without a note, and move the focus into its field; from there the right arrow at the end of its text SHALL move to the next column's result field. The left arrow SHALL move back the same way, at the start of the text. The up and down arrows SHALL move to the previous or next student's note field of the same column, opening that cell's popover, but only while the text cursor stands in the first or the last line of the note, so that they still move the cursor between its lines. Escape in a note field SHALL close the popover and put the focus back into the cell's result field.

An online-test column's result fields cannot be edited and the arrow keys pass over them. Clicking a cell of such a column, or its note mark, SHALL put the focus into that cell's note field, for every participant on the roster, whether they submitted an attempt or not. The same SHALL hold for any column: clicking a note mark SHALL put the focus into that cell's note field.

#### Scenario: Writing a note

- **WHEN** a teacher types 9 into a student's field of a homework column, presses the right arrow at the end of the text, types a note and presses the down arrow
- **THEN** 9 and the note are stored without any further save action, the focus is in the next student's note field of that column, the first student's popover is closed, and the first student's cell shows a note mark

#### Scenario: The sheet keeps its width

- **WHEN** a teacher puts the cursor into a result field of a homework column whose cells hold notes
- **THEN** the sheet is as wide as before, and only the focused cell's note is open, beside it

#### Scenario: Reading the note while entering points

- **WHEN** a student's cell of a test column holds a four-line note and the teacher moves into that student's points field with the down arrow
- **THEN** the popover beside the cell shows all four lines, and moving on with the down arrow to a student without a note closes it

#### Scenario: Removing a note

- **WHEN** a teacher empties a cell's note field and leaves it
- **THEN** the note no longer exists, the cell's value is unchanged, and the cell shows no note mark

#### Scenario: Back to the value

- **WHEN** the focus is in a cell's note field and the teacher presses Escape
- **THEN** the note is saved, the popover is closed, and the focus is in the cell's result field

#### Scenario: A note on an online test

- **WHEN** a student missed the online test `HTTP caching` and a teacher clicks that student's cell of the test's column and types "Ill, make-up on 12 Dec"
- **THEN** the focus is in the cell's note field in its popover, the note is stored, and the cell still shows no result and cannot be typed into

#### Scenario: Two lines in a note

- **WHEN** a teacher types "You forgot GreetingService.java (-1)", presses Enter and types "Otherwise great."
- **THEN** the note is stored on two lines, and pressing the up arrow on the second line moves the cursor to the first line instead of to the previous student

#### Scenario: An empty cell at rest

- **WHEN** a cell holds no note, the pointer is elsewhere and the focus is in another cell
- **THEN** the cell shows no note mark, neither filled nor outlined

### Requirement: The header stays in view and a reached cell is fully visible

While the page scrolls down past the top of the sheet, the sheet's header rows - the categories and the columns' headers - SHALL stay in view directly below the module's bar above 700 px, and directly below the instance's top bar up to 700 px, as long as student rows of the sheet are in view. They SHALL scroll sideways with their columns. Before the sheet's top reaches that line, the header SHALL stand in its place in the page and SHALL NOT cover the page's title or anything else above the sheet.

When a field of the sheet receives the focus - by an arrow key, Enter, Tab or Shift+Tab, by the save status leading to a refused field, or by a click - the sheet and the page SHALL scroll, where needed, so that the whole field is visible: not covered by the columns that stay in place, not covered by the header that stays in view, and not cut off at the sheet's right or bottom edge.

#### Scenario: Scrolling down a long class

- **WHEN** a teacher scrolls the page down by 700 px in a sheet of 30 students at 1440×900
- **THEN** the categories and the columns' headers stand directly below the bar, and the students' rows pass beneath them

#### Scenario: The page title

- **WHEN** the page is at its top
- **THEN** the page's title is fully visible, and no part of the sheet's header lies over it

#### Scenario: Walking left with the keyboard

- **WHEN** the focus is in the last column of a wide sheet and the teacher presses Shift+Tab five times
- **THEN** after each step the field holding the focus is entirely visible right of the columns that stay in place

#### Scenario: Far right

- **WHEN** the teacher moves with the right arrow into the last column of a sheet wider than the screen
- **THEN** the field is entirely visible at the right, not cut off by the sheet's edge

#### Scenario: Under the header

- **WHEN** the page is scrolled so that a student's row lies under the header that stays in view, and the teacher moves the focus into that row with the up arrow
- **THEN** the page scrolls so that the field is visible below the header

### Requirement: The sheet's head shows one line of actions

Above the sheet, the page SHALL show one line holding the save status and a button to the course's weights, labelled "Weights" ("Gewichtung"). Where the module's bar is shown, the line SHALL NOT repeat a way the bar offers, such as the grading scale. An embedded sheet, which has no bar, SHALL also offer the grading scale and the way to open the sheet as a page. The explanation of how to use the sheet SHALL stand behind the help control at the page's title (`exam-ui-conventions`). The release notice, where there is one ("A test, a short test or a homework reaches its students only once released"), SHALL stand on that line or directly below it.

#### Scenario: The sheet as a page

- **WHEN** a teacher opens a course's gradebook from the bar
- **THEN** above the sheet stand the save status and "Weights", and no "Grading scale" button, which the bar's tab offers

#### Scenario: An embedded sheet

- **WHEN** a content page embeds a course's sheet
- **THEN** its line offers "Weights", the grading scale and opening the sheet as a page

### Requirement: A student's page shows the whole year once it holds something

A teacher's page of one student in a course SHALL show the winter semester always, and the whole year only once it holds something for that student: a result or a note dated in the summer semester, an override of the year grade, or a private note or feedback on the year. Until then, the whole year's section SHALL NOT be shown.

#### Scenario: In November

- **WHEN** a teacher opens the page of a student in November, before any column is dated in the summer
- **THEN** the page shows the winter semester and no whole-year section

#### Scenario: The first summer result

- **WHEN** a summer-dated homework holds a result for that student
- **THEN** the page shows the whole year as well

#### Scenario: Feedback for the year

- **WHEN** a teacher set feedback on the year for a student who has no summer result yet
- **THEN** the page shows the whole year with that feedback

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

### Requirement: An empty cell offers its note

Where the sheet can be edited, a cell without a note SHALL show the note mark as an outline while the pointer is over the cell or the focus is in the cell's result field, and at no other time. The outlined mark SHALL stand where the filled mark stands, in the same colour, and SHALL differ from it by its shape - an outline for "no note yet", filled for "holds a note" - not by colour alone. It SHALL be shown for every column a note can be set in, an online test's column included.

Choosing the outlined mark SHALL open the cell's note popover with the focus in its note field, as the right arrow at the end of the result field does. Hovering it SHALL name the action and the key: "Add note (→)" ("Notiz hinzufügen (→)"). Its accessible name SHALL name the student and the column. Like the filled mark, it SHALL NOT be a stop of the Tab key.

The outlined mark SHALL offer a pointer target of at least 16 × 16 px in the cell's corner and no more than 24 × 24 px, and a click on the rest of the result field SHALL put the cursor into the field as before. Showing or hiding it SHALL NOT change the width or height of the cell, its column or its row, and SHALL NOT move the result.

Once the cell's note is saved, the mark SHALL be the filled one. When a note field is left empty, the cell SHALL again offer the outlined mark under the same conditions. Where the sheet cannot be edited - a closed school year, the row of a student who left - no outlined mark SHALL be shown.

#### Scenario: Hovering an empty cell

- **WHEN** a teacher moves the pointer over a student's cell of the short-test column `Quickie 3`, which holds 5 points and no note
- **THEN** the cell shows the outlined note mark in its corner, the column is as wide as before, and the 5 stands where it stood

#### Scenario: Adding a note with the pointer

- **WHEN** the teacher clicks that outlined mark and types "Redo task 2"
- **THEN** the note popover is open beside the cell with the focus in its field, the note is stored, and the cell shows the filled mark

#### Scenario: The focused cell

- **WHEN** a teacher moves with the down arrow into the result field of a cell without a note
- **THEN** that cell shows the outlined mark, the cell left shows none, and no popover is open

#### Scenario: Clicking into the result

- **WHEN** a teacher clicks on the digits of an empty cell's result while its outlined mark is shown
- **THEN** the cursor is in the result field and no popover opens

#### Scenario: A note left empty

- **WHEN** a teacher opens the note field of an empty cell by the outlined mark, types nothing and presses Escape
- **THEN** no note is stored, the focus is in the result field, and the cell shows the outlined mark again

#### Scenario: A closed year

- **WHEN** a teacher hovers a cell without a note in the sheet of a closed school year
- **THEN** no note mark is shown

### Requirement: The sheet's line names the keys for notes

Where the sheet can be edited, the line above the sheet ("The sheet's head shows one line of actions") SHALL show a short key hint that follows the focus. While the focus is in a result field, it SHALL read "→ Note" ("→ Notiz"). While the focus is in a cell's note field, it SHALL read "Esc back · ↑ ↓ next student" ("Esc zurück · ↑ ↓ nächster Schüler"). While the focus is anywhere else, the line SHALL show no key hint. The hint SHALL be set as secondary text.

The hint appearing, changing or disappearing SHALL NOT change the line's height and SHALL NOT move the line's other items. The hint SHALL NOT be announced as it changes; the same keys SHALL be told in the sheet's explanation behind the help control. Where the sheet cannot be edited, no key hint SHALL be shown.

#### Scenario: In a result field

- **WHEN** a teacher puts the cursor into a student's points field of a homework column
- **THEN** the line above the sheet reads "→ Notiz" beside the save status, and the save status and "Gewichtung" stand where they stood

#### Scenario: In a note field

- **WHEN** the teacher presses the right arrow at the end of that field's text
- **THEN** the focus is in the cell's note field and the line reads "Esc zurück · ↑ ↓ nächster Schüler"

#### Scenario: Outside the sheet

- **WHEN** the teacher then clicks the page's title
- **THEN** the line shows no key hint

#### Scenario: A note on an online test

- **WHEN** a teacher clicks a student's cell of an online test's column
- **THEN** the focus is in the cell's note field and the line reads "Esc zurück · ↑ ↓ nächster Schüler"
