# mcp-gradebook-tools Specification

## Purpose

Lets a teacher's LLM enter what it graded into the gradebook over MCP: the course's grading scale, creating and deleting a column, a column's settings, every student's result and note, and the release of a test's, a short test's or a homework's column. Results are checked first, then entered as one batch.

## Requirements

### Requirement: The LLM can set a course's grading scale

A tool SHALL set the thresholds of grades 1 to 4 of one course and return the course's scale. It SHALL refuse thresholds that are not strictly descending or lie outside 0 to 100, naming the field, as the browser does. The grades of that course SHALL follow at once; no other course SHALL change.

#### Scenario: A valid scale

- **WHEN** the LLM sets course 1's scale to 87/74/62/50
- **THEN** the result is that scale and the gradebook of course 1 shows grades on it

#### Scenario: Wrong order

- **WHEN** the LLM sets thresholds 74/87/62/50
- **THEN** the call is refused with a `400` naming the threshold, and the scale is unchanged

### Requirement: The LLM can change a column's settings

A tool SHALL change a gradebook column's name, date, maximum points and group factor with the browser's rules: a column computed from a paper test SHALL be refused with `409`; switching between points and percent while results exist SHALL be refused; a new maximum below an existing result SHALL be refused with `400`; a new maximum SHALL rescale the column's results in one step.

#### Scenario: Raising the maximum

- **WHEN** the LLM sets the maximum of an offline test's column to 100
- **THEN** the column reports 100 points and the existing results keep their fractions

#### Scenario: A result above the new maximum

- **WHEN** a student has 60 points and the LLM sets the maximum to 50
- **THEN** the call is refused with `400` and nothing changes

### Requirement: Results are checked before they are entered

A read-only tool SHALL take the same batch as the entering tool and return its problems and a plan without changing anything. The plan SHALL list per entry the student, the result before and after, the grade on the course's current scale, and whether the note is new, changed, deleted or unchanged, and SHALL list the students of the roster the batch leaves out.

#### Scenario: A missing student

- **WHEN** the LLM checks a batch for a column of a class with `anna` and `ben` that holds only `anna`
- **THEN** the plan lists `anna`'s change and names `ben` as not in the batch, and the database is unchanged

### Requirement: A batch of results and notes is entered all or nothing

A tool SHALL enter up to 200 entries of one column, each with the student's username and one of points, percent, grade or mark, and optionally a note. Each entry SHALL be checked as the sheet checks it (student on the roster, value within the column's range). If any entry is invalid the call SHALL be refused with one `results[i].field: message` line per problem and nothing SHALL be written. A note given as empty text SHALL delete the student's note in that column; an entry without a note SHALL leave the note as it is; a result given as `null` SHALL delete the result. Students not in the batch SHALL stay untouched. Entering the same batch twice SHALL give the same state. Live views of the test SHALL receive each new result after the batch is written, as if entered in the sheet.

#### Scenario: One unknown student

- **WHEN** the LLM enters a batch with `anna` and a username that is not on the roster
- **THEN** the call is refused naming that entry, and `anna` has neither result nor note

#### Scenario: A valid batch

- **WHEN** the LLM enters 80 points and a note for `anna`
- **THEN** `anna` has 80 points and the note in that column, and `ben` has no entry

#### Scenario: The same batch again

- **WHEN** the LLM enters the same batch a second time
- **THEN** the column is as after the first time

#### Scenario: The live view hears it

- **WHEN** a teacher has the live view of the offline test's sitting open and the LLM enters a batch
- **THEN** the live view shows each student's new grade

#### Scenario: Another teacher's column

- **WHEN** the LLM of a teacher not entered in the class enters results for its column
- **THEN** the call is refused as not found

### Requirement: The LLM can release a column's results

A tool SHALL release the results and notes of a gradebook column of kind test, short test or homework to its students, an offline test's column included, and SHALL take the release back when asked. The column SHALL be named by its id. A column of a kind without a release (participation, presentation, project, a project's `+`/`−` column) SHALL be refused with `409`, and so SHALL a column in a closed year. A column of a class the teacher is not entered in SHALL be refused as not found. The tool releasing an offline test by the test's id SHALL remain, SHALL release the test's column in the same way, and SHALL refuse an online test with `409`. Until release a student SHALL see neither result nor note of the column. The gradebook as the LLM reads it SHALL say for every column with a release whether it is released and since when, and a column created by the LLM SHALL start not released, so that entering results and releasing them are two steps.

#### Scenario: Release

- **WHEN** the LLM releases offline test 12
- **THEN** its students see their result and note, and taking the release back hides them again

#### Scenario: A homework entered and released

- **WHEN** the LLM creates the homework column `Greeting service`, enters its results and then releases the column by its id
- **THEN** the students see no result of `Greeting service` before the release and see their result and note after it

#### Scenario: The gradebook shows what is open

- **WHEN** the LLM reads the gradebook of a course with an unreleased short test
- **THEN** that column is reported as not released, and every released column with the time of its release

#### Scenario: Participation has no release

- **WHEN** the LLM releases a participation column
- **THEN** the call is refused with `409`, and the column stays as it is

### Requirement: The LLM can create a column of every hand-entered kind

A tool SHALL create a gradebook column in a course, with the same rules and the same result as the sheet's "new column": a manual test, a short test, a presentation, a project, a project's `+`/`−` column, a participation round or a homework. The call SHALL name the kind, a date within the course's school year and optionally a name; without a name the column SHALL be named by its date. A manual test, a short test and a homework SHALL take an optional maximum in points; without one their results SHALL be in percent. A presentation, a project, a project's `+`/`−` column and participation SHALL refuse a maximum. A project's `+`/`−` column SHALL name a project of the same course. A kind whose category weighs 0 % in the course SHALL be refused. Every refusal SHALL be a `400` naming the field, and nothing SHALL be created. The tool SHALL return the new column as the gradebook reads it (id, kind, category, name, date, maximum), so its id can go straight into entering results. A course of a class the teacher is not entered in SHALL be refused as not found. Online and offline tests SHALL remain created as tests, which bring their own column.

#### Scenario: A homework out of 10

- **WHEN** the LLM creates a column of kind homework named `Greeting service`, dated within the school year, with a maximum of 10, in a course that weighs homework
- **THEN** the sheet shows the column `Greeting service` among the homework, out of 10, and results can be entered into it by its returned id

#### Scenario: A homework in percent

- **WHEN** the LLM creates a homework column without a maximum
- **THEN** the column takes its results in percent

#### Scenario: A participation round

- **WHEN** the LLM creates a column of kind participation without a name
- **THEN** the column is named by its date and takes grades and the marks `+`, `o`, `-`

#### Scenario: A maximum for participation

- **WHEN** the LLM creates a participation column with a maximum of 10
- **THEN** the call is refused with `400` naming the maximum, and no column is created

#### Scenario: A category at 0 %

- **WHEN** the LLM creates a presentation column in a course whose presentations weigh 0 %
- **THEN** the call is refused with `400` saying the category is not in use

#### Scenario: A project's marks

- **WHEN** the LLM creates a `+`/`−` column naming the project `Webshop` of the same course
- **THEN** the column stands within `Webshop` in the sheet

#### Scenario: A date outside the school year

- **WHEN** the LLM creates a column dated before the course's school year begins
- **THEN** the call is refused with `400` naming the date

### Requirement: The LLM can delete a column, confirming what goes

A destructive tool SHALL delete a hand-entered gradebook column with every result and note in it. A project SHALL go with its `+`/`−` columns and their results and notes. The call SHALL state how many results and how many notes go, counting a project's `+`/`−` columns. If either number differs from what the column holds, the call SHALL be refused with `409` and nothing SHALL be deleted. An offline test's column SHALL be refused with `409`, because it goes with its test. A column of a class the teacher is not entered in SHALL be refused as not found. The tool SHALL return what was deleted: the column, the number of results, notes and `+`/`−` columns.

#### Scenario: An empty column

- **WHEN** the LLM deletes a homework column without results or notes, stating 0 results and 0 notes
- **THEN** the column is gone from the sheet

#### Scenario: The counts have changed

- **WHEN** the LLM deletes a column stating 3 results while the column holds 4
- **THEN** the call is refused with `409` and the column and its 4 results remain

#### Scenario: A project with its marks

- **WHEN** the LLM deletes the project `Webshop`, which holds two `+`/`−` columns, stating the results and notes of all three columns
- **THEN** the project, both `+`/`−` columns and all their results and notes are gone

#### Scenario: An offline test's column

- **WHEN** the LLM deletes the column of an offline test
- **THEN** the call is refused with `409` and the column remains

### Requirement: The LLM can set a column's weight

The tools that create a column and change a column's settings SHALL take an optional `weight`, a whole percentage from 0 to 200, with the sheet's rules: a new column without a weight SHALL weigh 100 %; a weight that is not a whole number from 0 to 200 SHALL be refused with `400` naming the weight, and nothing SHALL change; a project's `+`/`−` column SHALL refuse a weight with `400`; the computed column of an offline test on paper SHALL accept a weight although its other settings are refused with `409`; an online test's column, named by the id the gradebook lists for it (`test-<id>`), SHALL accept a weight and refuse every other setting with `409`. Every column the tools return SHALL include its weight.

#### Scenario: Devaluing a homework

- **WHEN** the LLM changes the weight of a homework column to 90
- **THEN** the column reports weight 90 and the sheet shows 90 in the weight row below it

#### Scenario: Creating a column with a weight

- **WHEN** the LLM creates a short-test column with weight 50
- **THEN** the column counts half as much as a short-test column at 100 % in every student's short-test category

#### Scenario: A weight out of range

- **WHEN** the LLM sets a column's weight to 300
- **THEN** the call is refused with `400` naming the weight, and the column keeps its weight

#### Scenario: A paper test's column

- **WHEN** the LLM sets the weight of a column computed from an offline test on paper to 80
- **THEN** the column reports weight 80, while a change of its maximum in the same column is still refused with `409`

#### Scenario: An online test's column

- **WHEN** the LLM sets the weight of the column `test-12` to 50
- **THEN** the column reports weight 50 and the online test counts half in every student's online-test category
- **AND** renaming the column `test-12` in the same tool is refused with `409`

### Requirement: Creating a homework or project column creates its assignment

With a submission platform configured (`submission-platform`), `create_column` for a homework or a project SHALL accept the assignment option, which defaults to on in a bound course, and a template. The result SHALL carry the assignment's state and accept link. A refused template or a platform failure SHALL NOT refuse the call: the column SHALL be created and the result SHALL carry the failure and its reason. Reading the gradebook SHALL show each column's assignment state and link. Deleting a column with an assignment SHALL name the assignment's slug among what stays in Classroom 50.

#### Scenario: A homework over MCP

- **WHEN** the LLM creates the homework "HÜ 4" in a bound course without naming the option
- **THEN** the column and its assignment are created, and the result carries the accept link

#### Scenario: Opting out

- **WHEN** the LLM creates a project with the assignment option off
- **THEN** the project is created without an assignment

### Requirement: The LLM can set a homework's handout

`create_column` for a homework and the tool changing a column's settings SHALL accept, for a homework only, these arguments:
- `handout`: a corpus path, or none to remove the handout.
- `visibleFrom`: a date in the course's school year.
- `variables`: values by name, where an empty value removes one.

The tools SHALL apply the rules and refusals of the column's dialog (`homework-handout`):
- A path that does not resolve SHALL be refused with `400` naming it.
- A value for `CLASS`, `DATE` or `DUE_DATE` SHALL be refused, and so SHALL a value for `REPO_LINK` while the homework has an assignment with a link.
- A date outside the year SHALL be refused with `400`.
- These arguments on a column of another kind SHALL be refused with `400`.
- A refused call SHALL change nothing.

A file the class can already read SHALL be set, and the result SHALL carry the warning. The result, and reading the gradebook, SHALL return each homework's handout with these fields:
- its path and whether it resolves,
- its visible-from date and whether it is served to students now,
- its variables in the handout's order, each with its value, or marked as missing, or as filled by the module.

The tools SHALL be marked as changing data and not as destructive.

#### Scenario: A homework with its handout

- **WHEN** the LLM creates the homework `HÜ 4` with the handout `WMC/HÜ 4.md` and `visibleFrom` next Monday
- **THEN** the column is created with that handout, and the result shows the handout's variables with `CLASS`, `DATE` and `DUE_DATE` filled by the module and that it is not served yet

#### Scenario: Filling a variable

- **WHEN** the LLM sets `DEADLINE_TIME` to `23:59` on `HÜ 4` through the column tool
- **THEN** the result no longer lists `DEADLINE_TIME` as missing

#### Scenario: A handout on a participation column

- **WHEN** the LLM passes `handout` for a participation column
- **THEN** the call is refused with `400` naming `handout`, and nothing changes

### Requirement: The column tools let a homework's or project's name follow its handout

The tools that create a column and change a column's settings SHALL apply the sheet's rule for names that follow a handout (`gradebook-sheet`): a homework or project created without a name, or changed with an empty name, SHALL follow its handout, and a name given SHALL stop it following. The tools that set a homework's handout and a project's handouts SHALL rename a column that follows. Every homework and project column the tools return, the gradebook read included, SHALL say whether its name follows the handout. The tools' descriptions SHALL say so.

#### Scenario: Creating a homework without a name

- **WHEN** the LLM creates a homework column without a name and then sets its handout to `(01) CDI 1 (EXE).md`
- **THEN** the gradebook read lists the column as `CDI 1` with its name following the handout

#### Scenario: Naming it

- **WHEN** the LLM changes that column's name to `HÜ 1`
- **THEN** the column is `HÜ 1` and no longer follows the handout

### Requirement: A homework is created by its hand-out day, and its due date follows
`create_column` for a homework SHALL accept `visibleFrom` without a date: the homework's due date SHALL then be `visibleFrom` + 7 days and follow its hand-out day (`homework-handout`); a call with a date SHALL make it not follow. The tool changing a column's settings SHALL stop a homework's due date from following when it is sent a date, and SHALL make it follow again when it is sent an empty date. A homework without a handout SHALL still need a date. Both tools SHALL say in their descriptions that the date of a homework is its due date and `visibleFrom` its hand-out day, and SHALL answer whether the due date follows.

When the homework's course is bound to a classroom (`submission-platform`) and its handout does not use the variable `REPO_LINK`, the answer SHALL carry a warning that says so; the call SHALL succeed.

#### Scenario: A homework by its hand-out day

- **WHEN** the LLM creates a homework with the handout `WMC/(03) First Backend 3 - Queries (HW).md` and `visibleFrom` 2027-01-18, without a date
- **THEN** the column is dated 2027-01-25, and the answer says that its due date follows the hand-out day

#### Scenario: A date given

- **WHEN** the LLM creates the same homework with the date 2027-01-27
- **THEN** it is due on 2027-01-27, and the answer says that its due date does not follow

#### Scenario: Back to following

- **WHEN** the LLM sends an empty date for that homework
- **THEN** it is due on 2027-01-25 and follows

#### Scenario: A handout without the repository link

- **WHEN** the course is bound to a classroom and the handout of the new homework contains no `REPO_LINK`
- **THEN** the column is created, and the answer warns that the handout does not use `REPO_LINK`

### Requirement: The gradebook can be read without its students

`get_gradebook` SHALL accept `students: false`. It SHALL then answer the course, the semester and the columns as with students, with every field a column carries, but without the rows: no student, result, grade, note or feedback. Left out or `true`, it SHALL answer as before. The description SHALL recommend `students: false` for reading a course's columns.

#### Scenario: Only the columns

- **WHEN** Claude reads 4BHIF's gradebook with `students: false`
- **THEN** the answer has every column with its kind, name, date, handout and `dueFollows`, and no student's name or result

### Requirement: A homework column without a handout is given a suggestion

`get_gradebook` SHALL give a homework column without a handout `handoutSuggestion`: the path of the HW page of the course's lesson plan whose title matches the column's name (ignoring case, spaces and punctuation), and only when exactly one page matches. When none or several match, or the course has no lesson plan, it SHALL be absent. The description SHALL say to set it with `update_column`'s `handout` after asking the teacher.

#### Scenario: One match

- **WHEN** the column `CDI 1` has no handout and the lesson plan `WMC 4` holds `CDI 1 (HW)`
- **THEN** the column carries `handoutSuggestion` with that page's path

#### Scenario: A column with a handout

- **WHEN** the column already has a handout
- **THEN** it carries no `handoutSuggestion`

### Requirement: The column tools create, change and read an exam column

The tool that creates a column SHALL also create an exam column of any kind, a determination exam, an exam on request or an oral exam required by the teacher, in a course of any category weights: the rule that refuses a kind whose category weighs 0 % SHALL NOT apply, since an exam belongs to no category. The call SHALL take, beside the kind, the date and an optional name, an optional mode (counts with or replaces) and an optional list of covered categories. Without them the column SHALL start as the sheet's does: covering every category and counting with. An exam column SHALL refuse a maximum. A list without any category, an unknown category or an unknown mode SHALL be refused with `400` naming the field, and nothing SHALL be created. The tool that changes a column's settings SHALL change an exam's mode and covered categories with the same rules; a column of any other kind SHALL refuse a mode or covered categories with `400`. The tools that check and enter results SHALL take, for a result in an exam column, an optional mode and an optional list of covered categories of that student's own, with the same refusals, and a way to take them away again; a result in a column of any other kind SHALL refuse them. The plan of a check SHALL show a result's own mode and categories before and after. Reading the gradebook SHALL answer, for an exam column, its kind, mode and covered categories, and for each of its results the mode and categories of its own where it has them, and an exam's results SHALL be checked and entered as grades from 1 to 5 like a presentation's.

#### Scenario: A determination exam by default

- **WHEN** the LLM creates a column of the kind determination exam with a date and the name `Feststellungsprüfung Huber`, in a course whose presentations weigh 0 %
- **THEN** the column is created, counts with, covers every category, and stands in the sheet's Exams group

#### Scenario: An oral exam that counts with the tests

- **WHEN** the LLM creates an exam on request covering manual tests alone
- **THEN** the gradebook answers the column with the mode counts with and that one category

#### Scenario: No category

- **WHEN** the LLM creates an exam column with an empty list of categories
- **THEN** the call is refused with `400` naming the categories, and no column is created

#### Scenario: A mode for a homework

- **WHEN** the LLM changes a homework column and names a mode
- **THEN** the call is refused with `400` naming the mode, and the column stays as it was

#### Scenario: Different categories per student

- **WHEN** the LLM enters, in one exam column, the grade 3 for student A covering manual tests and short tests and the grade 4 for student B covering short tests, participation and homework
- **THEN** the plan shows both with their categories, and after entering, each student's proposal follows the exam in those categories alone

#### Scenario: Entering an exam's grade

- **WHEN** the LLM checks and then enters the grade 3 for one student in an exam column
- **THEN** the plan shows that student's result before and after, and after entering, the student's proposal follows the exam

#### Scenario: An oral exam required by the teacher

- **WHEN** the LLM creates a column of the kind oral exam required by the teacher with a date
- **THEN** the column is created, counts with, covers every category, and reading the gradebook answers that kind

### Requirement: The gradebook tools read and write competences

Reading the gradebook of a course SHALL answer the competences of the line its class follows in the course's curriculum, or of the class's own planning (`curriculum-lines`), with id, number, name, description and semester as that line holds them; for each column the competences it assesses, told apart into those it takes from the line's ticks and its own; for each result in an exam column the competences of its own where it has them; for each student the competences they are missing; and the competences not assessed in the course yet (`competences`). Reading the gradebook without its students SHALL answer all of these but the students' and the results'. For a closed school year the missing competences SHALL NOT be answered.

The tools that create a column and that change a column's settings SHALL take an optional list of competences, by id, as the column's own ticks; the list SHALL replace the column's own ticks as a whole, and an empty list SHALL clear them. The tools that check and enter results SHALL take, for a result in an exam column, an optional list of competences of that student's own and a way to take them away again; the plan of a check SHALL show them before and after. An id that is no competence of the line the course's class follows, a list for a project's `+`/`−` column, and a result's list in a column that is no exam SHALL be refused with `400` naming the field, and nothing SHALL be stored. A course whose class follows no line SHALL answer no competences, and nobody SHALL be missing any.

#### Scenario: Who is missing what

- **WHEN** the LLM reads the gradebook of `WMC` of `4AHIF`, in which student C has no result in the only test that assesses the competences 1 and 2
- **THEN** the answer names 1 and 2 as missing for C, nothing for the others, and the competences not assessed in the course yet

#### Scenario: An oral exam with competences

- **WHEN** the LLM creates an oral exam required by the teacher with the competences 1 and 2 and, after the teacher agreed, enters the grade 3 for C
- **THEN** reading the gradebook answers the column with both competences as its own, and C is missing nothing

#### Scenario: A competence of another line

- **WHEN** the LLM changes a column of `WMC` of `4AHIF`, which follows `Standard`, and names the id of a competence only the line `Gunter` holds
- **THEN** the call is refused with `400` naming the competences, and the column stays as it was

#### Scenario: A competence of another curriculum

- **WHEN** the LLM changes a column and names the id of a competence of `WMC 5` in a course that uses `WMC 4`
- **THEN** the call is refused with `400` naming the competences, and the column stays as it was

### Requirement: Reading the gradebook answers the coverage of legal competences

Reading the gradebook of a course whose curriculum holds legal competences SHALL answer them with id, number, name, description, subject matter, source and semester; each competence with the id of its legal competence, or null, and its label; and for each legal competence the course's coverage (`competences`): its state, `all`, `some`, `none` or `empty`, and the ids of its competences that are assessed in the course and of those that are not. Read with its students, it SHALL answer the same per student, counting the competences that student is assessed in. It SHALL answer no grade and no percentage for a legal competence. What each student is missing SHALL stay a list of competences. For a closed school year no coverage SHALL be answered.

The tools that write a column's or a result's competences SHALL refuse the id of a legal competence as they refuse any id that is no competence of the course's curriculum.

#### Scenario: Coverage of the course

- **WHEN** the LLM reads the gradebook of `WMC` of `4AHIF`, in which columns with results assess `1.1` and `1.2` of the four competences of legal competence 1
- **THEN** the answer tells `some` for legal competence 1, with the ids of `1.1` and `1.2` as assessed and of `1.3` and `1.4` as open

#### Scenario: Coverage of one student

- **WHEN** student C has no result in the only column that assesses `1.2`
- **THEN** C's coverage of legal competence 1 names `1.1` as assessed, and C's missing competences name `1.2`

#### Scenario: Without students

- **WHEN** the LLM reads the gradebook without its students
- **THEN** the course's coverage is answered and no student's

### Requirement: Reading the gradebook answers what is assessed earlier

Reading the gradebook of a course SHALL answer, beside the competences not assessed in the course yet, those told as assessed earlier for the course (`competences`, "A student's missing assessments are told to teachers"), each with the school year and the class it was assessed in. Read with its students, it SHALL answer for each student the competences they are assessed in earlier and not in the course, each with the school year and the class of the result, and SHALL answer no value, no points and no note of such a result. What each student is missing and the coverage of the legal competences (`competences`) SHALL count what is assessed earlier, and the coverage SHALL name the competences that count by an earlier school year.

Read without its students, the answer SHALL hold the course's part alone. For a closed school year none of this SHALL be answered.

#### Scenario: Last year's competence

- **WHEN** a teacher's client reads the gradebook of `WMC` of `5CHIF`, and `4.2.5` was assessed in `4CHIF` in `2026/27` for every student but E, who joined later
- **THEN** the answer tells `4.2.5` as assessed earlier in `2026/27` by `4CHIF`, names it for each student but E as assessed earlier, and names it as missing for E

#### Scenario: A student who repeats

- **WHEN** the client reads the gradebook of `4BHIF` with its students, and F was assessed in `4.1.4` in `4CHIF` of `2026/27`
- **THEN** F carries `4.1.4` as assessed earlier in `2026/27` in `4CHIF`, without a value

#### Scenario: Without students

- **WHEN** the client reads the gradebook of `5CHIF` without its students
- **THEN** the answer tells `4.2.5` as assessed earlier for the course, and nothing per student
