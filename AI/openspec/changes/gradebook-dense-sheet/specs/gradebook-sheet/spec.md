## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: A cell's note opens in a popover at the focused cell

The sheet SHALL give a note no room of its own: a cell holding a note SHALL show a small note mark beside its value, offering a pointer target of at least 24 × 24 px, and a cell without a note SHALL show nothing for it. Hovering the mark SHALL show the note's text. No column SHALL widen for its notes.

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

## REMOVED Requirements

### Requirement: The active column opens its notes, every other column shows only a mark

**Reason**: Opening a 40-character note field for every student of the active column widened the sheet from 2,059 to 2,587 px and pushed the other columns out of view. The note now opens only for the focused cell, in a popover that leaves the sheet's width alone.

**Migration**: "A cell's note opens in a popover at the focused cell" takes over the note mark, the arrow-key movement into and between note fields, and clicking a note mark or an online-test cell. Checks that look for note fields across the active column look for the one popover at the focused cell instead.
