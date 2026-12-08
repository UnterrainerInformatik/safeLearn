## MODIFIED Requirements

### Requirement: An offline test's results reach its students only once the teacher releases them

An offline test SHALL be either released or not released; its release SHALL be the release of its column (`gradebook-sheet`), so releasing the test in its dialog, on its page or in its correction table and releasing its column are one and the same. A new offline test SHALL start not released, whether it is created with handouts, created from the pool or copied from another test. An offline test that existed before releases were introduced SHALL count as released.

While an offline test is not released, no student SHALL receive anything of its column by any page or request: neither a result nor a note in a cell of the column, and the column SHALL NOT be listed among the student's results. The test's results SHALL NOT count in the category fractions, the proposal or the year grade shown to a student (`gradebook`). Teachers SHALL see and count every result of the column, released or not, in the sheet, the overview, a student's record, the evaluation and every other teacher's view.

The release SHALL always apply to every result of the test at once: every student, both groups, and every result entered later. There SHALL be no release of a single student's result or of one group, so that a teacher who finds a mistake while correcting the last paper can correct every paper again before anyone sees a result. The button SHALL be labelled "Release all". A teacher SHALL be able to release the test with one click in the dialog of its column in the sheet, on the test's page, and, for a test with questions, in its correction table. Releasing SHALL change no result. From the release on, every result of the column and every note in it SHALL reach its student, and so SHALL every result entered, changed or deleted later, as for any other column. The time of the release SHALL be kept.

A teacher SHALL be able to take a release back at the same places. Taking it back SHALL need a second click to apply, because results students have already seen disappear from their view. Afterwards the test SHALL be not released again, and the time of the earlier release SHALL be dropped.

The column's header in the sheet SHALL mark a test that is not released so that it stands out from the other headers by more than a small icon, and hovering over the mark SHALL say that its students do not see the results yet. Above the sheet, for every offline test of the semester shown that is not released, the sheet SHALL show a notice, whether its column holds results or not, as for every column that is not released (`gradebook-sheet`). The notice SHALL be shown as long as the test is not released, and SHALL not be dismissable. It SHALL name the test and how many results its students do not see yet, or that no result is entered yet, SHALL say that the results become visible to the students on release, and SHALL carry the release button itself, so the teacher releases from the notice without opening anything else. On release the notice SHALL disappear and the header mark with it, without a reload. The column's dialog, the test's page and the correction table SHALL each say whether the test is released and, if so, since when. Release and its withdrawal SHALL be refused to any session that does not act as a teacher of the course, and SHALL be refused for an online test.

#### Scenario: Correcting at one's own pace

- **WHEN** a teacher types the points of twelve of twenty-four students into the column of the unreleased long test `POS Langtest 1`
- **THEN** none of the twelve students sees `POS Langtest 1` among their results, and their proposal shown to them is the same as before the points were typed
- **AND** the teacher's sheet shows the twelve results and counts them in the proposals

#### Scenario: Releasing with one click

- **WHEN** all twenty-four results are entered and the teacher clicks "Release all" in the column's dialog
- **THEN** every student with a result sees it the next time they open their results, with its grade and their note in the column, and their proposal counts it

#### Scenario: A make-up after the release

- **WHEN** the test is released and the teacher later types the result of a student who wrote the make-up
- **THEN** that student sees the result the next time they open their results, without another release

#### Scenario: A test on paper

- **WHEN** a teacher grades every question of every row in the correction table of the unreleased test `Quickie REST`
- **THEN** no student sees a result of `Quickie REST` until the teacher releases it in the correction table, the test's page or the column's dialog

#### Scenario: The header in the sheet

- **WHEN** a teacher opens the sheet of a course with an unreleased offline test
- **THEN** that column's header carries the mark, and hovering over it says that the students do not see the results yet

#### Scenario: The notice above the sheet

- **WHEN** a teacher opens the sheet of the semester in which the unreleased test `POS Langtest 1` holds twelve results
- **THEN** above the sheet a notice says that `POS Langtest 1` is not released yet and its students do not see 12 results, and it carries a "Release all" button

#### Scenario: Releasing from the notice

- **WHEN** the teacher clicks "Release all" in that notice
- **THEN** the test is released, the notice and the header mark disappear without a reload, and the students see their results the next time they open them

#### Scenario: Nothing entered yet

- **WHEN** an unreleased offline test's column holds no result
- **THEN** the sheet shows a notice for it saying that no result is entered yet, with "Release all", and its header carries the mark

#### Scenario: No release of a single student

- **WHEN** a teacher has corrected eleven of twelve papers and looks for a way to release one student's result
- **THEN** the sheet, the student's row, the column's dialog and the correction table offer none: the only release is "Release all" for the whole test

#### Scenario: A mistake found on the last paper

- **WHEN** a teacher finds a mistake in their marking while correcting the last paper of an unreleased test and changes the results of every student
- **THEN** no student has seen any of the earlier results, and after "Release all" every student sees only the corrected result

#### Scenario: Taking a release back

- **WHEN** a teacher clicks "Take back release" on a released test and confirms with the second click
- **THEN** the test is not released, its students no longer see its results or notes, and their proposals shown to them are computed without it

#### Scenario: Only one click to take back

- **WHEN** a teacher clicks "Take back release" once and does not confirm
- **THEN** the test stays released

#### Scenario: An existing test after the update

- **WHEN** an offline test had results that students saw before releases were introduced
- **THEN** after the update the test counts as released, and its students still see those results

#### Scenario: A copied test

- **WHEN** a teacher copies a released offline test into another course
- **THEN** the copy is not released

#### Scenario: A student asks to release

- **WHEN** a student sends the request that releases an offline test
- **THEN** it is refused, and the test stays not released
