# competences Specification

## Purpose
Holds, per curriculum, the competences the official curriculum demands, assigns them to the curriculum's pages and online tests, and derives from that which competences each gradebook column assesses and in which of them a student has not been assessed yet.

## Requirements

### Requirement: A curriculum holds competences

A curriculum SHALL hold competences in its lines (`curriculum-lines`, "A line holds the competences"): each line its own list, at most 24 in each grade (`curriculum-grades`), and the school's standard none. In a line a competence SHALL have a name of 1 to 80 characters, unique among that line's competences whatever its capitalization; a description of at most 1000 characters, which MAY be empty; the semester it belongs to: the first, the second, or the whole year; and the legal competence of the same curriculum it belongs to, or none. A name that is empty, only whitespace, too long or taken in the line, a description that is too long, a legal competence that does not exist or belongs to another curriculum, and a twenty-fifth competence of a grade in a line SHALL be refused. A competence's semester SHALL be independent of its legal competence's semester.

The competences of a line SHALL be ordered by their legal competence, in the legal competences' order, those without a legal competence last, and within one legal competence in an order of their own. A competence SHALL be shown with its label: the number of its legal competence, which starts with the grade the regulation names (see "A curriculum holds legal competences"), a full stop and its place among that legal competence's competences in the line shown, starting at 1. A competence without a legal competence SHALL be labelled by its own grade, `.–.` and its place among the competences of that grade that have none. A label SHALL NOT change when a competence is taught in another grade than the regulation names. The label SHALL be computed in one place and SHALL be stored nowhere; every page and every tool SHALL show that label and SHALL compute none of its own.

Giving a competence another legal competence, or none, SHALL leave every tick that names it as it is: on pages, on online tests, on gradebook columns and on results.

Competences SHALL belong to their curriculum alone: two curricula SHALL share none, and closing a school year, deleting a class or deleting a course SHALL leave them as they are. Deleting a curriculum SHALL delete its competences. Every teacher SHALL be able to read the competences of every line of every curriculum. Only who may change a line (`curriculum-lines`, "Who may change a line") SHALL be able to add, change, reorder and remove its competences, to assign them to a grade and to tick them (see "Competences are assigned to the pages of a curriculum"); any other such write SHALL be refused and SHALL change nothing. What a class changes for itself is changed in the class's copy of its line (`curriculum-lines`, "A class that is planned for itself holds a copy"). In German a competence SHALL be called "Kernkompetenz" on every page and in every tool's description. A student SHALL be told nothing of competences or of legal competences: not on a page, not in the data of a page, and not through the reader.

Removing a competence from a line SHALL remove every tick on pages and online tests that names it in that line. The ticks on gradebook columns and on results SHALL go when no line of the curriculum holds the competence any more (`curriculum-lines`).

#### Scenario: The competences of WMC 4

- **WHEN** `WMC` holds, as the first two legal competences of grade 4, `Verteilte Systeme entwickeln und testen` and `Sichere mobile Applikationen`, and an owner of the line `Standard` gives the first the competences `Backend und REST entwickeln`, `Datenanbindung mit JPA`, `Deployment mit Docker und Kubernetes` and `Testen und Analysieren` and the second the competence `Authentifizierung mit OIDC`
- **THEN** the curriculum holds the five, labelled `4.1.1`, `4.1.2`, `4.1.3`, `4.1.4` and `4.2.1`

#### Scenario: A first-year competence

- **WHEN** an owner of the line `Standard` gives `POSE 1` the competence `Einfache Programme entwickeln` for the whole year
- **THEN** it is stored for the whole year and belongs to neither semester alone

#### Scenario: A name that is taken

- **WHEN** an owner of the line `Standard` adds `datenanbindung mit jpa` to `WMC 4`, which holds `Datenanbindung mit JPA`
- **THEN** it is refused and no competence is added

#### Scenario: Two curricula

- **WHEN** `WMC` and `POSE` each hold a competence named `Verteilte Systeme`
- **THEN** both are stored, and a change of one changes nothing in the other

#### Scenario: A student asks

- **WHEN** a student of a course that uses `WMC 4` reads the course's lesson log, their own results and the reader's sidebar
- **THEN** none of them names a competence or a legal competence

#### Scenario: Moved to another legal competence

- **WHEN** `Testen und Analysieren`, labelled `4.1.4` and ticked on six pages and one column, is given the second legal competence
- **THEN** it is labelled `4.2.2`, and it carries the same seven ticks

#### Scenario: A legal competence of another curriculum

- **WHEN** a competence of `WMC` is given a legal competence of `POSE`
- **THEN** it is refused, and the competence stays where it was

#### Scenario: A school-autonomous subject

- **WHEN** `DDP 3`, which holds no legal competence, is given the competences `Daten modellieren` and `Dashboards bauen` for grade 3
- **THEN** both are stored without a legal competence and are labelled `3.–.1` and `3.–.2`

#### Scenario: One without a legal competence beside others

- **WHEN** an owner of the line `Standard` adds `Teamarbeit` to `WMC` for grade 4 without a legal competence
- **THEN** it stands after every competence that has one and is labelled `4.–.1`

#### Scenario: A different semester

- **WHEN** a legal competence belongs to the first semester and an owner of the line `Standard` sets one of its competences to the second
- **THEN** both are stored as set

#### Scenario: Taught a grade earlier

- **WHEN** `Deployment mit Docker und Kubernetes`, labelled `5.1.3`, is assigned to grade 4
- **THEN** it is still labelled `5.1.3`

#### Scenario: Twenty-four in one grade

- **WHEN** `WMC` holds 24 competences of grade 4 and 10 of grade 5, and an owner of the line `Standard` adds one more to each grade
- **THEN** the one of grade 4 is refused and the one of grade 5 is stored

#### Scenario: A teacher changes a school's competence

- **WHEN** a session, also one acting as an admin, writes a competence for the school's standard of `WMC` and names no line
- **THEN** it is refused: the school's standard holds none

#### Scenario: A teacher changes a colleague's line

- **WHEN** a teacher who neither owns the line `Standard` of `WMC` nor is an admin renames or removes one of its competences
- **THEN** it is refused, and the competence and its ticks are as they were

#### Scenario: Two lines name alike

- **WHEN** the lines `Standard` and `Gunter` of `WMC` each add a competence named `Kafka`
- **THEN** both are stored as two competences

#### Scenario: The school's standard

- **WHEN** the competences of `WMC` are read for the school's standard
- **THEN** there are none, and the answer names the default line

### Requirement: Competences are assigned to the pages of a curriculum

In a line (`curriculum-lines`), a competence of that line SHALL be assignable to a page of the curriculum by a tick, when a block that holds the page covers that competence in that line (`curriculum-lines`, "A block covers competences in a line"); a tick for a competence no block of the page covers SHALL be refused, and the refusal SHALL name the page's blocks. A tick SHALL say what a test or a gradebook column made from the page assesses; it SHALL add nothing to what a block carries. Whoever may change the line SHALL set and remove its ticks. A page SHALL be able to carry several ticks, and a competence SHALL be able to be ticked on any number of pages, whatever the page's kind (`material-names`) and whatever the semester of its block. A tick SHALL belong to the line and the page: the same page in several items of the curriculum SHALL show the same ticks, and the same page in another line or in another curriculum SHALL have none of them. For a class, the ticks of the line the class follows, or of its own copy, SHALL hold. A text item and a divider SHALL carry no ticks.

The ticks of a page SHALL stay when its items are moved, removed and added again, and when the curriculum is written anew as a whole (`mcp-planning-tools`). A page whose path no longer names a page of the corpus SHALL keep its ticks. When a moved page's path is corrected in every place at once (`corpus-references`), its ticks SHALL follow it. When a dead item is given another page (`curriculum`), the new page SHALL take over the dead page's ticks if it has none of its own.

#### Scenario: Several competences on one presentation

- **WHEN** an owner of `Standard` ticks the competences 1 and 2 on `(01) ACID, BASE and Event Sourcing (PRES)`, whose block `Message Queues` covers both in `Standard`
- **THEN** the page carries both in `Standard`, and they are still there after a reload

#### Scenario: Not covered by the block

- **WHEN** the owner ticks competence 5 on that page, and `Message Queues` does not cover 5 in `Standard`
- **THEN** it is refused, and the refusal names `Message Queues`

#### Scenario: Another line

- **WHEN** the line `Maier` holds competence 1 and has ticked it on no page
- **THEN** that page carries nothing in `Maier`

#### Scenario: The same page twice

- **WHEN** `(02) CDI (HW)` stands in the blocks `CDI` and `Repetition` of one curriculum and a teacher ticks competence 3 on the first
- **THEN** the second shows the tick as well

#### Scenario: Removed and added again

- **WHEN** a teacher removes the item of `(04) Queries (PRES)`, which carries competence 2, and later adds the page to another block
- **THEN** the item shows competence 2 ticked

#### Scenario: A moved page

- **WHEN** the folder of `(04) Queries (PRES)` is renamed in the corpus and the references page corrects the path
- **THEN** the page carries the same ticks under its new path

#### Scenario: A removed competence

- **WHEN** a teacher removes competence 2, which is ticked on nine pages
- **THEN** none of the nine pages carries it, and the competences after it are numbered one lower

### Requirement: An online test carries the competences of its units' pages

A planned online test (`planned-assessments`) SHALL carry, without being ticked, every competence ticked on a presentation (`PRES`) or a technology sheet (`TECH`) of its curriculum whose category of the question pool, found as `planned-assessments` proposes the units, is one of the test's units or lies below one. These derived competences SHALL follow every change of these pages' ticks and of the test's units, SHALL be shown as derived, and SHALL NOT be removable on the test. Whoever may change the line SHALL be able to tick further competences on the online test itself, of those a block that holds the test covers in that line; the test SHALL carry both. All of this SHALL be read in one line (`curriculum-lines`): for a course, the line its class follows or its class's own copy.

#### Scenario: Derived from one presentation

- **WHEN** the online test `ACID and BASE` names the unit `WMC 5 / Architecture / (01) ACID, BASE and Event Sourcing`, and the presentation of that unit carries the competences 1 and 2
- **THEN** the online test carries 1 and 2 as derived

#### Scenario: A unit that is a topic

- **WHEN** an online test names the unit `WMC 5 / Architecture`, and the three presentations of that topic carry the competences 1, 1 and 3
- **THEN** the online test carries 1 and 3

#### Scenario: A technology sheet of the unit

- **WHEN** a technology sheet with the unit's number lies beside that presentation and carries competence 3
- **THEN** the online test `ACID and BASE` carries 1, 2 and 3 as derived

#### Scenario: One more by hand

- **WHEN** a teacher ticks competence 4 on that online test
- **THEN** it carries 1 and 3 as derived and 4 as its own, and unticking 4 leaves 1 and 3

#### Scenario: The presentation loses a tick

- **WHEN** a teacher unticks competence 2 on the presentation `ACID, BASE and Event Sourcing`
- **THEN** the online test `ACID and BASE` no longer carries 2

#### Scenario: Two lines

- **WHEN** `Standard` ticks the competences 1 and 2 on that presentation and `Maier` ticks 1 alone
- **THEN** the online test carries 1 and 2 for a class that follows `Standard` and 1 for a class that follows `Maier`

### Requirement: A gradebook column assesses competences

A gradebook column of a course that uses a curriculum SHALL assess competences of the line its class follows in that curriculum, or of its class's own copy (`curriculum-lines`): those it takes from the line's ticks and those ticked on the column itself, together. A tick on a column or a result for a competence that line does not hold SHALL stay stored and SHALL NOT count while it does not hold it. A course whose class follows no line SHALL assess nothing.

- a column created from a planned item (`planned-assessments`) SHALL take the competences of that item: of its page, or of its online test;
- a homework, a project, a test or a short test with a handout SHALL take the competences of every handout that is a page of the course's curriculum;
- an online test assembled by hand SHALL take the competences of the curriculum's presentations and technology sheets whose category of the question pool holds one of its questions or lies above one;
- every column SHALL be able to carry ticks of its own, which a teacher who may change the column sets and takes away.

What a column takes from the line SHALL follow every change of the line's ticks and every change of the line the class follows, also for a column that holds results. A project's `+`/`−` column SHALL assess nothing. An exam column SHALL assess only what is ticked on it. A single student's result in an exam column SHALL be able to carry competences of its own, which SHALL apply to that student in place of the column's; a result without its own SHALL follow the column's. A column of a course without a curriculum SHALL assess nothing, and after the course is given another curriculum only competences of that curriculum SHALL count.

#### Scenario: A homework from the plan

- **WHEN** `(02) CDI (HW)` carries the competences 2 and 3 in `WMC 4`, and its lesson is taken over in the lesson log of `4AHIF`
- **THEN** the homework column `CDI` of `4AHIF` assesses 2 and 3

#### Scenario: A homework created by hand

- **WHEN** a teacher adds a homework column in the sheet and chooses the handout `(03) JPA (HW)`, which carries competence 1 in the course's curriculum
- **THEN** the column assesses competence 1

#### Scenario: A participation column

- **WHEN** a teacher ticks competence 4 in the dialog of a participation column
- **THEN** the column assesses competence 4

#### Scenario: A tick added later

- **WHEN** the short test `Quickie CDI` holds results of the whole class, and a teacher then ticks competence 3 on its page in the curriculum
- **THEN** the column assesses competence 3, and every student with a result in it counts as assessed in 3

#### Scenario: An oral exam for two students

- **WHEN** an exam column is ticked for competence 1, student A's result in it has no competences of its own, and student B's result is set to the competences 2 and 3
- **THEN** the exam assesses 1 for A and 2 and 3 for B

#### Scenario: Another curriculum

- **WHEN** a participation column is ticked for competence 4 of `WMC 4`, and the course is then given `WMC 5`
- **THEN** the column assesses nothing until it is ticked for a competence of `WMC 5`

#### Scenario: Another line

- **WHEN** a column of `WMC` of `4AHIF` is ticked for `4.2.5`, and `4AHIF` then follows the line `Gunter`, which does not hold that competence
- **THEN** the column does not assess it, and it does again once `4AHIF` follows a line that holds it

### Requirement: A student's missing assessments are told to teachers

A student SHALL count as assessed in a competence when they have a result in a column that assesses the competence for them: a column of the course, in its school year, or a column of a course of an earlier school year that uses the same curriculum. The second SHALL be told as **assessed earlier**. The student SHALL be the same person by their username, whatever class the earlier course belonged to: a student who repeats a grade SHALL bring their assessments along, and a student who joined the class later SHALL have none from before. What an earlier column assesses SHALL be read by the line that course's class followed then (`line-takeover`, "A course and a column read the line of their time"), and it SHALL count for the competence itself, whatever a later line calls it. Any stored result SHALL count, whatever its value, its column's weight and its release; for an online test, a submitted attempt SHALL count. A field without a result SHALL NOT count.

A competence SHALL count as assessed in the course when a column that is not an exam assesses it and holds a result of at least one student. A student SHALL be missing a competence when it is assessed in the course and the student is not assessed in it. A competence the course owes (`curriculum-grades`, "A course works on the grade of its class") that is not assessed in the course SHALL be told for the course as a whole and SHALL NOT count as missing for any student, but for one the class assessed earlier: a competence that a column, not an exam, of a course of the same class over its years (`study-programmes`) assessed with a result in an earlier school year SHALL be told as assessed earlier instead of not assessed, and a student of the course who is not assessed in it SHALL be missing it. A competence the course does not owe SHALL NOT be told as not assessed; once a column of the course assesses it, the rules above SHALL hold for it as for any other.

Which competences a student is missing SHALL be computed when a page shows it and SHALL be stored nowhere. It SHALL be told to the teachers who may see the course's gradebook, and to nobody else. For a course of a closed school year, for a course without a curriculum and for a curriculum without competences nothing SHALL be told; the results of a closed school year SHALL count as earlier ones all the same.

Where a student is assessed earlier and not in the course, the gradebook SHALL say so with the school year and the name of the class the result was made in, and SHALL tell no value, no points and no note of that result.

#### Scenario: Absent at the test

- **WHEN** the test `1st test` assesses the competences 1 and 2, twenty students have a result in it and student C has none, and no other column of the course assesses 1 or 2
- **THEN** C is missing the competences 1 and 2, and nobody else is missing any

#### Scenario: A negative result

- **WHEN** student D has 3 of 24 points in `1st test`
- **THEN** D is assessed in the competences 1 and 2

#### Scenario: Made up by an oral exam

- **WHEN** a teacher adds an oral exam required by the teacher, ticks the competences 1 and 2 on it and grades C in it
- **THEN** C is missing nothing

#### Scenario: Not held yet

- **WHEN** competence 4 is ticked on a project that no class has started, and on nothing else
- **THEN** competence 4 is told as not assessed in the course yet, and no student is missing it

#### Scenario: An exam opens nothing

- **WHEN** competence 3 is assessed by no column but the exam of student B
- **THEN** B is assessed in 3, competence 3 is told as not assessed in the course yet, and no classmate is missing it

#### Scenario: An unreleased column

- **WHEN** a short test that assesses competence 2 holds results and is not released yet
- **THEN** its results count as assessments of competence 2

#### Scenario: A closed year

- **WHEN** a teacher opens the gradebook of a course of a closed school year
- **THEN** it tells nothing about competences

#### Scenario: A competence of another grade

- **WHEN** `4.1.1` is assigned to grade 4 and no column of `WMC` of `5AHIF` assesses it
- **THEN** the gradebook of `5AHIF` does not tell `4.1.1` as not assessed, and no student is missing it

#### Scenario: Assessed last year

- **WHEN** `4.2.5` was assessed in `WMC` of `4CHIF` in `2026/27` with a result of every student, the line of `5CHIF` teaches it in grade 5, and no column of `WMC` of `5CHIF` assesses it
- **THEN** the gradebook of `5CHIF` tells `4.2.5` as assessed earlier, in `2026/27` by `4CHIF`, and no student is missing it

#### Scenario: Joined later

- **WHEN** student E joined `5CHIF` in `2027/28` and has no result from before
- **THEN** E is missing `4.2.5`, and nobody else is

#### Scenario: A student who repeats

- **WHEN** student F repeats grade 4 in `4BHIF` of `2027/28`, was assessed in `4.1.4` in `4CHIF` of `2026/27`, and is absent at the test of `4BHIF` that assesses `4.1.4`
- **THEN** F is not missing `4.1.4`, and the gradebook says that F was assessed in it in `2026/27` in `4CHIF`

#### Scenario: One student's earlier result opens nothing

- **WHEN** F alone of `4BHIF` has an earlier result in `4.2.1`, and no column of `4BHIF` assesses it
- **THEN** `4.2.1` is told as not assessed in the course yet, and no student is missing it

#### Scenario: No value of the earlier result

- **WHEN** a teacher of `5CHIF` who did not teach `4CHIF` reads that F was assessed earlier in `4.1.4`
- **THEN** the school year and the class are told, and neither the points nor the grade of that result

### Requirement: A curriculum holds legal competences

Each regulation of a curriculum (`regulations`) SHALL hold legal competences in an order, at most 24 in each grade. A legal competence SHALL have a name of 1 to 80 characters, unique among the legal competences of its regulation whatever its capitalization; a description of at most 1000 characters, meant for the regulation's sentence word for word; a subject matter of at most 1000 characters; a source of at most 300 characters; and the grade and the semester the regulation names for it (`curriculum-grades`): a grade, and the first semester, the second, or the whole year. Description, subject matter and source MAY be empty. A name that is empty, only whitespace, too long or taken, a text that is too long, a missing grade and a twenty-fifth legal competence of a grade SHALL be refused. A legal competence SHALL be shown with its number: its grade, a full stop and its place among the legal competences of that grade in its regulation, starting at 1. Adding, removing or moving a legal competence of one grade SHALL change no number of another grade, and nothing in another regulation.

A legal competence SHALL be a reference only: no page, online test, gradebook column or result SHALL be ticked for it. Legal competences SHALL belong to one regulation of their curriculum alone, SHALL go with it when it is deleted, SHALL be readable by every teacher, and SHALL be added, changed, reordered, removed and assigned to a grade by a session acting as an admin alone; any other such write SHALL be refused and SHALL change nothing.

A competence of a line SHALL be put under a legal competence of the regulation the line belongs to (`curriculum-lines`) alone; any other SHALL be refused.

Removing a legal competence SHALL remove no competence and no tick: its competences SHALL stay, without a legal competence. Putting a removed legal competence back SHALL give it its place and SHALL link again each of its former competences that still exists and has no legal competence.

#### Scenario: The regulation's sentence

- **WHEN** an admin gives `WMC` the legal competence `Verteilte Systeme entwickeln und testen` for grade 4 and the first semester, with the regulation's sentence, its Lehrstoff and the source `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester`
- **THEN** it is stored with all of them and numbered `4.1`

#### Scenario: Removing a legal competence

- **WHEN** an admin removes legal competence `4.1` of `WMC`, which has four competences ticked on thirty pages
- **THEN** the four competences and their thirty ticks are still there, the four are without a legal competence, the former `4.2` is numbered `4.1`, and `5.1` is still `5.1`

#### Scenario: Put back

- **WHEN** the admin undoes that removal
- **THEN** the legal competence is numbered `4.1` again and its four competences are labelled `4.1.1` to `4.1.4`

#### Scenario: One was linked elsewhere meanwhile

- **WHEN** one of the four was given another legal competence before the removal is undone
- **THEN** it stays with that one, and the other three are linked again

#### Scenario: Nothing to tick

- **WHEN** a tick is written that names a legal competence instead of a competence
- **THEN** it is refused

#### Scenario: A teacher changes a legal competence

- **WHEN** a teacher who is not an admin changes the description of a legal competence
- **THEN** it is refused

#### Scenario: One name in two regulations

- **WHEN** `WMC` holds `Verteilte Systeme entwickeln und testen` in its first regulation and in the one from 2028 on
- **THEN** both are stored, each numbered within its own regulation

#### Scenario: A legal competence of the other regulation

- **WHEN** a competence of `Default`, a line of the first regulation, is put under a legal competence of the regulation from 2028 on
- **THEN** it is refused

### Requirement: The coverage of a legal competence is derived

For a course whose curriculum holds legal competences, and for each of its students, the coverage of each legal competence SHALL be told as one of four states: **all** of its competences assessed, **some** of them, **none** of them, or **no competence** when it has none. For the course a competence SHALL count when it is assessed in the course or told as assessed earlier for it, for a student when the student is assessed in it, in the course or earlier (see "A student's missing assessments are told to teachers"); the coverage SHALL say which of its competences count by an earlier school year. The coverage SHALL be computed when a page or a tool shows it, SHALL be stored nowhere, and SHALL carry no grade and no percentage. It SHALL be told to the teachers who may see the course's gradebook and to nobody else, and not for a course of a closed school year.

What a student is missing SHALL stay per competence: the coverage SHALL add no warning of its own.

#### Scenario: Some

- **WHEN** legal competence 1 has four competences, and columns with results assess `1.1` and `1.2` alone
- **THEN** the course's coverage of legal competence 1 is some, with `1.3` and `1.4` open

#### Scenario: One student

- **WHEN** all four are assessed in the course and student C has no result in the only column that assesses `1.4`
- **THEN** the course's coverage is all, C's is some, and C is missing `1.4` and nothing else

#### Scenario: A gap

- **WHEN** legal competence 3 has no competence
- **THEN** its coverage is no competence, for the course and for every student

#### Scenario: A closed year

- **WHEN** a teacher reads the gradebook of a course of a closed school year
- **THEN** no coverage is told

#### Scenario: Counted from last year

- **WHEN** legal competence `4.2` has the competences `4.2.4` and `4.2.5`, `5CHIF` assesses `4.2.4` this year, and `4.2.5` was assessed in `4CHIF` last year with a result of every student but E, who joined later
- **THEN** the course's coverage of `4.2` is all and says that `4.2.5` counts by `2026/27`, and E's coverage is some

### Requirement: A competence can be covered earlier in a course

A competence SHALL count as covered earlier in a course when a page or online test that is done earlier in the course (`course-done-earlier`) carries it, and no planned graded work, online test or test slide (`slide-tests`) of the curriculum that is not done earlier carries it. While no column of the course that is not an exam assesses it with a result, it SHALL be told to teachers as covered earlier and SHALL NOT be told as not assessed in the course, and no student SHALL be missing it. In the coverage of its legal competence it SHALL count as assessed, for the course and for each student, and the coverage SHALL say that it is covered earlier. Once such a column assesses it, the rules for missing assessments SHALL hold as for any competence. Nothing SHALL be stored.

#### Scenario: Kubernetes last year

- **WHEN** `1.3` is carried by pages of the block `Kubernetes` alone and `5AHIF` marks the block as done earlier
- **THEN** the gradebook of `5AHIF` tells `1.3` as covered earlier, no student is missing it, and the legal competence `1` counts it as assessed

#### Scenario: Also tested this year

- **WHEN** `1.3` is also carried by `(03) Test 2 (MTST)`, which is not done earlier
- **THEN** `1.3` is told as not assessed in the course until that test holds a result

#### Scenario: Another class

- **WHEN** `5BHIF` uses the same curriculum and marks nothing
- **THEN** its gradebook tells `1.3` as not assessed yet

### Requirement: A competence is assigned to the grade the school teaches it in

A legal competence SHALL be assignable to a grade and a semester the school teaches it in, apart from those the regulation names; unassigned, the regulation's SHALL hold. In a line, a competence SHALL be assignable to a grade of its own, which holds for that line and the classes that follow it; unassigned, it SHALL be taught in the grade its legal competence is taught in. The assignment of a legal competence SHALL be the school's (an admin's), that of a competence the line's (`curriculum-lines`, "Who may change a line"). Its semester SHALL be the one it holds. A competence without a legal competence SHALL always carry a grade, and one without SHALL be refused.

A competence SHALL be told as **brought forward** when it is taught in an earlier grade than the regulation names for its legal competence, and as **moved back** when in a later one. This SHALL be derived when a page or a tool shows it and SHALL be stored nowhere. Assigning a competence or a legal competence to another grade SHALL change no tick, no label and no number.

#### Scenario: A whole legal competence

- **WHEN** legal competence `5.2`, required in grade 5, is assigned to grade 4
- **THEN** each of its competences without a grade of its own is taught in grade 4 and told as brought forward

#### Scenario: One competence alone

- **WHEN** `5.1` stays in grade 5 and its competence `5.1.3` is assigned to grade 4
- **THEN** `5.1.3` is taught in grade 4 and brought forward, and `5.1.1` and `5.1.2` are taught in grade 5

#### Scenario: Back to the regulation

- **WHEN** the assignment of `5.1.3` is removed
- **THEN** it is taught in grade 5, is told as neither, and carries the ticks it had

#### Scenario: Without a legal competence and without a grade

- **WHEN** a competence is written without a legal competence and without a grade
- **THEN** it is refused
