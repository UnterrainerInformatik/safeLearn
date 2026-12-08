## ADDED Requirements

### Requirement: A test, a short test or a homework reaches its students only once released

Every column of kind test, short test or homework SHALL be either released or not released, whether it was created in the sheet, by an LLM or with an offline test. A new column of these kinds SHALL start not released. A column of these kinds that existed before releases of columns were introduced SHALL count as released, except the column of an offline test, which SHALL keep the release state its test had. Columns of participation, presentations, projects and their `+`/`−` columns, and online tests SHALL have no release: their results SHALL reach the student as soon as they are saved.

While a column is not released, no student SHALL receive anything of it by any page or request: neither a result nor a note in a cell of the column, and the column SHALL NOT be listed among the student's results. Its results SHALL NOT count in the category fractions, the proposal or the year grade shown to a student (`gradebook`). Teachers SHALL see and count every result of the column, released or not, in the sheet, the overview, a student's record, the evaluation and every other teacher's view.

The release SHALL always apply to every result of the column at once: every student, and every result entered later. There SHALL be no release of a single student's result. The button SHALL be labelled "Release all", and a teacher SHALL be able to release the column with one click in the column's dialog and in the notice above the sheet. Releasing SHALL change no result. From the release on, every result of the column and every note in it SHALL reach its student, and so SHALL every result entered, changed or deleted later. The time of the release SHALL be kept. A teacher SHALL be able to take a release back in the column's dialog; taking it back SHALL need a second click to apply, and afterwards the column SHALL be not released again and the time of the earlier release SHALL be dropped.

The header of a column that is not released SHALL be marked so that it stands out from the other headers by more than a small icon, and hovering over the mark SHALL say that the students do not see the results yet. Above the sheet, for every column of the semester shown that is not released, the sheet SHALL show a yellow notice, whether the column holds results or not, in the order of the columns in the sheet. The notice SHALL be shown as long as the column is not released and SHALL NOT be dismissable. It SHALL name the column, say how many results its students do not see yet or that no result is entered yet, and carry the "Release all" button itself. On release the notice and the header mark SHALL disappear without a reload. The column's dialog SHALL say whether the column is released and, if so, since when. A closed year's sheet SHALL show the marks and notices without buttons. Release and its withdrawal SHALL be refused to any session that does not act as a teacher of the course, SHALL be refused for a column of a kind without a release, and SHALL be refused in a closed year.

#### Scenario: Grading a homework before releasing it

- **WHEN** a teacher creates the homework column `Greeting service` and types the grades of fifteen of twenty-four students
- **THEN** none of the fifteen students sees `Greeting service` among their results, and their proposal shown to them is the same as before
- **AND** the teacher's sheet shows the fifteen results and counts them in the proposals

#### Scenario: Releasing a short test from the notice

- **WHEN** the teacher opens the sheet in which the unreleased short test `Quickie 3` holds 24 results and clicks "Release all" in its notice
- **THEN** the notice and the header mark disappear without a reload, and every student sees their result of `Quickie 3` the next time they open their results

#### Scenario: A new column without results

- **WHEN** a teacher creates the test column `SEW Test 2` and has not typed a result yet
- **THEN** above the sheet a yellow notice says that `SEW Test 2` is not released and holds no result yet, with "Release all", and its header carries the mark

#### Scenario: One notice per open column

- **WHEN** the semester shown holds the unreleased homework `HÜ 4`, the unreleased short test `Quickie 3` and the unreleased offline test `POS Langtest 1`
- **THEN** three notices stand above the sheet, one per column, each with its own "Release all"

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
- **THEN** the column is not released, its students no longer see its results or notes, and its notice appears above the sheet

#### Scenario: A student asks to release

- **WHEN** a student sends the request that releases a homework column
- **THEN** it is refused, and the column stays not released
