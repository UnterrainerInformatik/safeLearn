# slide-tests Specification

## Purpose

Lets a presentation of a curriculum require a test, so that it counts as graded work for its competences, marks such test slides and their missing question sets wherever the slide is planned, and lets a teacher create the test for the course's next lesson from a held presentation.

## Requirements

### Requirement: A presentation of a curriculum can require a test

A page of a curriculum whose kind (`material-names`) is `PRES` SHALL be able to carry the mark "test required"; it is then a test slide. The mark SHALL belong to the curriculum and the page: the same page in several items SHALL show it, the same page in another curriculum SHALL NOT, and it SHALL stay when items are moved, removed and added again, when the curriculum is written anew as a whole, and when a moved page's path is corrected (`corpus-references`). A page of any other kind SHALL be refused. Every teacher SHALL be able to set and take away the mark; it SHALL be saved as it changes. A student SHALL be told nothing of it.

A slide's question set SHALL be the usable questions (`planned-assessments`) of the category of the question pool that `planned-assessments` proposes for the presentation. It SHALL be computed when shown and stored nowhere.

#### Scenario: Marking a slide

- **WHEN** a teacher marks `(01) ACID, BASE and Event Sourcing (PRES)` in `WMC 5` as test required
- **THEN** the page is a test slide in every block of `WMC 5` that holds it, after a reload too, and in no other curriculum

#### Scenario: A homework

- **WHEN** a teacher asks to mark `(02) CDI (HW)` as test required
- **THEN** it is refused

#### Scenario: Six questions

- **WHEN** the category `WMC 5 / Architecture / (01) ACID, BASE and Event Sourcing` holds 6 questions, one of them retired
- **THEN** the slide's question set holds 5 questions

### Requirement: Test slides and their gaps are marked wherever the slide is planned

On a curriculum's page, on a lesson plan's page and in the teacher's lesson log, a test slide SHALL carry a mark on its brick with the words "test required". A test slide without a question set SHALL carry an error mark in its place, with words that name the category that is missing or empty. The marks SHALL differ by shape and words, not by colour alone, and SHALL follow a change without a reload.

On a curriculum's page a presentation that is no test slide SHALL carry a hint when it carries a competence that no graded work of the curriculum carries: no planned graded work (`planned-assessments`) and no test slide. The hint SHALL name these competences by their labels and SHALL make the page a test slide by one action. The curriculum's page SHALL count its test slides without a question set in the line that counts pages that are gone.

In a lesson log a test slide SHALL also say whether the course has a test of it, and the panel beside the grid SHALL show the same marks. The students' pages SHALL show none of these marks.

#### Scenario: The same mark on three pages

- **WHEN** `(01) Basics (PRES)` is a test slide of `WMC 4`
- **THEN** its brick carries the mark on the page of `WMC 4`, in each lesson plan of `WMC 4` and in the lesson log of every course that uses `WMC 4`

#### Scenario: No question set

- **WHEN** the test slide `(04) Queries (PRES)` has no category in the pool
- **THEN** its brick carries the error mark, the words say that no questions exist for it, and the curriculum's page counts one test slide without questions

#### Scenario: A hint

- **WHEN** `(03) Transactions (PRES)` carries `1.2`, no test slide, homework, test, project or online test of the curriculum carries `1.2`, and the slide is not marked
- **THEN** its brick hints that a test here would assess `1.2`, and choosing the hint makes it a test slide

#### Scenario: Covered elsewhere

- **WHEN** `(02) CDI (HW)` carries `1.3` and the presentation `(02) CDI (PRES)` carries only `1.3`
- **THEN** the presentation carries no hint

#### Scenario: A student

- **WHEN** a student opens the plan of a course whose curriculum holds test slides
- **THEN** no brick carries a mark of them

### Requirement: A held presentation offers a test in the next lesson

In the teacher's lesson log, a presentation entry that is marked as held SHALL offer "Test in the next lesson" while the course weighs online tests above 0 % (`gradebook`), the slide has a question set and the course has no test of that slide. It SHALL be offered for a test slide and for any other presentation of the course's curriculum. Taking over a lesson, dropping an item and marking as held SHALL create no test by themselves.

Choosing it SHALL create an online test named by the slide's title with every question of the slide's question set, with a sitting that opens 5 minutes after the start of the course's next lesson - the first that takes place after the entry's lesson and has not ended - with 10 minutes to write. The test SHALL assess the competences of the slide (`competences`). Its brick SHALL stand in that lesson and SHALL be moved like any test's brick (`lesson-log-tasks`), its date following. The notice SHALL name the test with its date and time and SHALL offer Undo under the rules of planned graded work (`planned-assessments`). Deleting the test SHALL make the slide offer the button again.

Without a next lesson in the school year it SHALL be refused with the reason. In a closed year, and for a reader who may not change the lesson log, nothing SHALL be offered.

#### Scenario: The next lesson

- **WHEN** a teacher marks `(01) ACID, BASE and Event Sourcing (PRES)` as held in the lesson of Monday 2027-01-11 and chooses "Test in the next lesson", the course's next lesson being Thursday 2027-01-14 at 10:00, and the slide's question set holding 6 questions
- **THEN** the online test `ACID, BASE and Event Sourcing` exists with the 6 questions and a sitting that opens on 2027-01-14 at 10:05, and its brick stands in that lesson

#### Scenario: Moved

- **WHEN** the teacher drags that brick onto the lesson of Monday 2027-01-18 that starts at 08:00 and confirms
- **THEN** the sitting opens on 2027-01-18 at 08:05

#### Scenario: Not held yet

- **WHEN** the lesson of a test slide is taken over from the lesson plan and its entry is not held
- **THEN** no test exists and the brick offers none, and it carries the mark "test required"

#### Scenario: An ordinary slide

- **WHEN** a teacher marks a presentation that is no test slide and has a question set as held
- **THEN** its brick offers "Test in the next lesson"

#### Scenario: Once

- **WHEN** the course has a test created from that slide
- **THEN** the brick names the test in place of the button, and the test slide says that it is tested

#### Scenario: Undo

- **WHEN** the teacher presses Undo in the notice
- **THEN** the test and its sitting are gone and the brick offers the button again

#### Scenario: The holiday week

- **WHEN** the course's next lesson by the timetable is cancelled by a holiday
- **THEN** the sitting is placed in the first lesson after it that takes place

### Requirement: A course that does not weigh online tests is offered another test

While a course weighs online tests with 0 %, no presentation SHALL offer an online test. A held test slide SHALL then offer a short test in the next lesson where the course weighs short tests above 0 %, and otherwise a test where it weighs tests above 0 %: an offline test of that kind named by the slide's title, without a handout, a short test with a sitting that starts 10 minutes after the lesson's start and lasts 20 minutes, a test with a sitting from the lesson's start to the end of the course's lessons that follow it directly that day. It SHALL assess the competences of the slide and SHALL NOT be started by this. A test slide without a question set SHALL NOT count as an error in the lesson log of such a course. Where the course weighs none of the three, the test slide SHALL say so and offer nothing.

#### Scenario: Online tests off

- **WHEN** `4BHIF` weighs online tests with 0 % and short tests with 20 %, and a teacher marks the test slide `(01) Basics (PRES)`, which carries `1.1`, as held
- **THEN** the brick offers "Short test in the next lesson", and choosing it creates the short test `Basics`, which assesses `1.1`

#### Scenario: An ordinary slide, online tests off

- **WHEN** a teacher of that course marks a presentation that is no test slide as held
- **THEN** its brick offers no test

#### Scenario: Nothing weighed

- **WHEN** a course weighs online tests, short tests and tests with 0 %
- **THEN** a held test slide says that the course weighs no test, and offers none
