## MODIFIED Requirements

### Requirement: A test is assembled by hand and snapshots its questions

A teacher SHALL create a test for a course by choosing questions from the pool, in the question browser, with that course chosen in the module bar, and giving the test a name. A retired question SHALL NOT be offered. Creating the test SHALL record the question's usage for that course. A test without a question SHALL be refused at creation.

A test begins when its first sitting opens, or when its first attempt starts if that is earlier. Until it begins, the test SHALL show, preview and hand out its questions exactly as the pool currently holds them: texts, answers, correct flags and images in both languages. When it begins, the test SHALL fix a snapshot of its questions as they are at that moment. From then on, editing, retiring or deleting a pool question SHALL NOT change the test, its attempts or any grade derived from it, unless a teacher explicitly takes over a correction of the question (`written-test-correction`). Such a correction SHALL reach only the attempts that start afterwards. Make-up sittings SHALL use the same snapshot, with every correction taken over until they start. Every student SHALL get all of the test's questions, each in the version current when their attempt starts.

#### Scenario: A question is edited after the test

- **WHEN** a pool question is edited after a test containing it was written
- **THEN** the test, its attempts and their grades are unchanged

#### Scenario: A question is edited before the sitting

- **WHEN** a teacher corrects a question in the pool that is part of a test whose first sitting opens next week
- **THEN** the test's page and its preview show the corrected question at once, and the students write the corrected version

#### Scenario: An edit while the sitting is open

- **WHEN** a pool question is edited while the first sitting of a test containing it is open, before any student has started
- **THEN** the test keeps the version it had when the sitting opened, and every student, including those in a later make-up, writes that version

#### Scenario: A correction taken over for the make-up

- **WHEN** a pool question of a written test is corrected after the first sitting, and a teacher takes over the correction before the make-up
- **THEN** the make-up's students write the corrected version, and the first sitting's attempts keep theirs

#### Scenario: Assembling for a course

- **WHEN** a teacher with `WMC 4BHIF 2026/27` chosen in the bar ticks four questions in the browser and creates the test `HTTP caching`
- **THEN** the course has the test `HTTP caching` with those four questions, and each of them shows the usage `WMC 4BHIF` in the browser

#### Scenario: No course chosen

- **WHEN** a teacher browses the pool with no course chosen in the bar
- **THEN** the browser offers no way to create a test

### Requirement: A test can be changed only until it is first written

Until the first attempt of a test has started, a teacher SHALL be able to rename it, change its questions and delete it. Changing the questions SHALL take the pool's current version of the chosen ones, and SHALL accept a retired question the test already holds. Deleting SHALL remove its usage records and its sittings. Once an attempt has started, the test's choice of questions SHALL NOT change and the test SHALL NOT be deleted; renaming SHALL remain possible, and so SHALL taking over a correction of one of its questions as a new version (`written-test-correction`).

If rescheduling or deleting sittings leaves a test with no attempt and no sitting that has opened, the test SHALL drop its snapshot, take the pool's current version of its questions and follow the pool again. A question deleted from the pool in the meantime SHALL no longer be part of the test.

Discarding the test while its first sitting is open (`exam-record-maintenance`) SHALL leave it with no attempt and no sitting. It SHALL then follow the pool again in the same way, and the teacher SHALL again be able to rename it, change its questions, delete it and schedule a new sitting for it, as for a test that was never started.

#### Scenario: Deleting a written test

- **WHEN** a teacher deletes a test of which one student has started an attempt
- **THEN** it is refused, and the test, the attempt and the gradebook are unchanged

#### Scenario: Swapping a question of a written test

- **WHEN** a teacher tries to swap a question of a test of which one student has started an attempt
- **THEN** it is refused, and the test holds the questions it held

#### Scenario: Correcting a test before the sitting

- **WHEN** a teacher swaps one question of a test whose sitting has not yet opened
- **THEN** the test holds the new question as the pool has it, and the swapped-out question no longer shows that usage

#### Scenario: A sitting set again with all its attempts

- **WHEN** an admin reschedules the only sitting of a test to next week, deleting its attempts, and a question of the test was edited in the pool after the sitting had opened
- **THEN** the test shows the edited question and follows the pool again until the new sitting opens

#### Scenario: A make-up rescheduled while the first sitting has attempts

- **WHEN** a teacher reschedules a make-up sitting of a test whose first sitting has submitted attempts
- **THEN** the test keeps its snapshot

#### Scenario: A discarded test is editable again

- **WHEN** a teacher discards a test whose open sitting has two attempts, and then swaps one of its questions and renames it
- **THEN** both changes are saved, the test holds the new question as the pool has it, and the test has no sitting

#### Scenario: A discarded test follows the pool

- **WHEN** a question of a test was edited in the pool after the test's sitting had opened, and the teacher then discards the test
- **THEN** the test shows the edited question

#### Scenario: A discarded test can be deleted

- **WHEN** a teacher deletes a test they have just discarded
- **THEN** the test is gone, together with its usage records

### Requirement: Grading is server-side and all-or-nothing

At submission the server SHALL grade each question as 1 if the set of chosen answers equals the set of correct answers and 0 otherwise, for the version of the question the attempt holds and by that version's treatment (`written-test-correction`): an earlier version that counts as correct scores 1, and one that counts by the corrected solution is graded by the current version's correct answers. The attempt's points SHALL be the sum of the weights of the questions that scored, out of the total weight of the versions the attempt holds, and the server SHALL store the attempt's fraction (points over total weight). When a correction, a treatment or an earlier version's weight changes, every submitted attempt holding that version SHALL be graded again. That fraction SHALL be the student's result in the test's column of the online-test category of the course's gradebook (`gradebook-sheet`). The column SHALL be dated by the start of the test's first sitting, which decides its semester, including for results from a later make-up. A participant who never started an attempt SHALL have no result in the column, not a zero. After submission the student SHALL see their points out of the total weight and their grade. They SHALL NOT see which answers were correct until the sitting of their attempt is over, and then only in their review (`exam-attempt-review`).

#### Scenario: One correct answer missed

- **WHEN** a `multichoiceset` question has correct answers A and C and the student chose only A
- **THEN** the question scores 0

#### Scenario: After submission

- **WHEN** a student has submitted 3 of 4 correct in a test whose questions all weigh 1
- **THEN** they see 3/4 and the grade for 0.75, and no answer is marked correct or wrong

#### Scenario: A weighted question

- **WHEN** a test has four questions weighing 1, 1, 1 and 3, and a student answered only the three questions of weight 1 correctly
- **THEN** they have 3/6, and their result is 0.5

#### Scenario: Into the sheet

- **WHEN** a student's attempt at `HTTP caching`, whose first sitting started on 2026-12-01, is submitted with 3 of 4
- **THEN** the course's sheet shows 0.75 for that student in the online-test column `HTTP caching` dated 2026-12-01, and the winter-semester proposal includes it

#### Scenario: Absent and no make-up

- **WHEN** a participant never opened the test and the sitting is over
- **THEN** their field in the test's column is empty, and their online-test category is computed without it

### Requirement: Each question of an online test carries a weight

Each question of an online test SHALL carry a weight, a whole number from 1 to 10, 1 when chosen. A teacher SHALL set it on the test's page, saved as it changes, and the page SHALL show the test's total weight. A weight SHALL be changeable as long as the test's questions are (`A test can be changed only until it is first written`), and SHALL be part of the snapshot from then on. A version added by a correction SHALL be weighted like that, while no attempt holds it. An earlier version of a corrected question SHALL keep a changeable weight from 0 to 10 (`written-test-correction`). A value out of range SHALL be refused and the stored value kept. Every test created before weights existed SHALL hold the weight 1 for every question, and its results SHALL stay as they are.

#### Scenario: Weighting before the sitting

- **WHEN** a teacher sets the weight of one of four questions of `HTTP caching` to 3 before its sitting opens
- **THEN** the test's page shows a total weight of 6

#### Scenario: After the first attempt

- **WHEN** a student has started an attempt at `HTTP caching` and a teacher tries to change a weight
- **THEN** it is refused, and the weight stays as it was

#### Scenario: The weight of an earlier version

- **WHEN** a teacher sets the weight of the earlier version of a corrected question of a written test from 3 to 2
- **THEN** it is saved, and every submitted attempt holding that version is graded again out of its new total

#### Scenario: An old test

- **WHEN** a test was written before weights existed, with a student's 3 of 4
- **THEN** each of its questions has the weight 1, and the student still has 3/4

