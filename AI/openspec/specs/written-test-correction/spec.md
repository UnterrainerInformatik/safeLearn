# written-test-correction Specification

## Purpose

Lets a teacher correct a question of an online test that has already been written: the correction made in the pool becomes a new version for the attempts still to come, while the teacher decides how the earlier version counts for the attempts that had it.

## Requirements

### Requirement: A written test shows that a question was corrected in the pool

On the page of an online test of which an attempt has started, a question SHALL be marked as changed in the pool when its pool question differs from the test's current version of it in type, name, text, answers or correct flags, in either language. The mark SHALL offer to take over the correction. A question whose pool question was deleted, or whose pool question is now a free-text question, SHALL NOT be marked. A test not yet begun SHALL show no mark, since it follows the pool (`online-test`).

#### Scenario: A question corrected after the first sitting

- **WHEN** the first sitting of `HTTP caching` is over with 20 submitted attempts, and a teacher marks a further answer of its question `Cache-Control` as correct in the pool
- **THEN** the test's page marks `Cache-Control` as changed in the pool and offers to take over the correction

#### Scenario: An edit that changes nothing a student sees

- **WHEN** a teacher saves the pool question `Cache-Control` without changing its type, names, texts, answers or correct flags
- **THEN** the test's page shows no mark

#### Scenario: A deleted pool question

- **WHEN** the pool question of a question of a written test has been deleted
- **THEN** the test's page shows no mark for that question

### Requirement: Taking over a correction adds a version for the attempts still to come

A teacher of the test's course SHALL be able to take over a marked correction. The test SHALL then hold, as the current version of that question, a copy of the pool question as it is at that moment, in the same place among the test's questions. Every attempt that starts afterwards, in any sitting, SHALL get the current version. Every attempt already started, submitted or still being written, SHALL keep the version it got. The earlier version SHALL stay part of the test for the attempts that hold it. When no attempt holds the earlier version, taking over SHALL replace it, and the test SHALL keep no earlier version. A question MAY be corrected again; each correction adds one version. The current version SHALL be the one the test's page, its preview and its handout show.

#### Scenario: The make-up gets the corrected question

- **WHEN** a teacher takes over the correction of `Cache-Control` after the first sitting of `HTTP caching`, and three students then write the make-up
- **THEN** the three students' attempts hold the corrected version, and the 20 attempts of the first sitting still hold the version their students saw

#### Scenario: An attempt still being written

- **WHEN** a teacher takes over a correction while a student is writing an attempt that holds the earlier version
- **THEN** the student keeps writing the earlier version, and their attempt is scored by the earlier version's treatment

#### Scenario: Nobody has had the question yet

- **WHEN** a teacher takes over a correction of a test whose sitting is open and no student has started
- **THEN** the test holds only the corrected version, and the students write that one

#### Scenario: A teacher of another course

- **WHEN** a teacher who does not teach the test's course tries to take over a correction
- **THEN** it is refused, and the test is unchanged

### Requirement: The teacher chooses how the earlier version counts

Taking over a correction SHALL ask how the earlier version counts for the attempts that hold it:
- **as graded**: by its own correct answers;
- **by the corrected solution**: an answer counts as correct when the answer in the same position of the current version is correct. This SHALL be offered only when both versions have the same type and the same number of answers;
- **as correct**: the version scores for every attempt that holds it, whatever was chosen.

The default SHALL be as graded. A teacher SHALL be able to change an earlier version's treatment later. On taking over, and on every change of treatment, every submitted attempt that holds that version SHALL be scored again, and its result in the gradebook SHALL follow. An attempt still being written SHALL be scored by the treatment in force when it is submitted.

#### Scenario: Graded again by the corrected solution

- **WHEN** a teacher takes over a correction that adds answer C to the correct answers of `Cache-Control`, choosing "by the corrected solution", and a student of the first sitting had chosen A and C
- **THEN** that student's attempt now scores `Cache-Control`, and their result in the course's sheet rises accordingly

#### Scenario: Counted as correct

- **WHEN** a teacher chooses "as correct" for the earlier version of `Cache-Control`
- **THEN** every attempt holding that version scores it, including those that left it blank

#### Scenario: The answers no longer match

- **WHEN** the correction removed one of the four answers of `Cache-Control`
- **THEN** "by the corrected solution" is not offered, and the other two treatments are

#### Scenario: Changing the treatment back

- **WHEN** a teacher changes the earlier version's treatment from "as correct" back to "as graded"
- **THEN** every submitted attempt holding it is scored by its own correct answers again, as before the correction

### Requirement: Each version of a question carries its own weight

When a correction is taken over, the new version SHALL take the weight of the version it replaces. A teacher SHALL be able to set the new version's weight on taking over, and afterwards while no attempt holds it, as for any question. An earlier version's weight SHALL stay changeable for good, as a whole number from 0 to 10. A weight of 0 means the version no longer counts for the attempts that hold it, neither in their points nor in their total. Changing an earlier version's weight SHALL score every submitted attempt holding it again. An attempt's points SHALL be measured against the total weight of the versions it holds.

#### Scenario: 7 to 10

- **WHEN** a test has four questions weighing 1, 1, 1 and 10, and a teacher takes over a correction of the question weighing 10 and sets the earlier version's weight to 7
- **THEN** an attempt of the first sitting is out of 10, and an attempt of the make-up is out of 13

#### Scenario: The earlier version no longer counts

- **WHEN** a teacher sets an earlier version's weight to 0, and a student of the first sitting answered the other three questions of weight 1 correctly
- **THEN** that student has 3/3

#### Scenario: Out of range

- **WHEN** a teacher sets an earlier version's weight to 11
- **THEN** it is refused, and the stored weight is kept

### Requirement: The test page lists a question's versions

The page of a test with an earlier version of a question SHALL show the question once, at its place, with its current version, and beneath it each earlier version with its text, its answers and correct flags, its treatment, its weight and the number of attempts that hold it. The current version SHALL show its number of attempts too. The test's total weight SHALL be the total of its current versions; the page SHALL say that attempts with an earlier version are measured against their own total.

#### Scenario: Two versions on the page

- **WHEN** a teacher opens `HTTP caching` after taking over the correction of `Cache-Control`, with 20 attempts of the first sitting and 3 of the make-up
- **THEN** the page shows `Cache-Control` corrected, held by 3 attempts, and beneath it the earlier version, held by 20, with its treatment and weight

### Requirement: Every view of an attempt reads the version it holds

The review of an attempt (`exam-attempt-review`), the teacher's view of a student's attempt, the live view's grade, the results per participant and per question, and the board solution's shares (`board-solution`) SHALL show and count, for each attempt, the version it holds. The review of an attempt holding an earlier version SHALL show the correct flags by which that version counts, and SHALL say when the version counts as correct for everybody or no longer counts. The board solution SHALL present the current version and SHALL count its shares over the attempts that hold it.

#### Scenario: The review of a first-sitting attempt

- **WHEN** a student of the first sitting opens their review after the make-up is over, and the earlier version of `Cache-Control` counts by the corrected solution
- **THEN** the review shows the question as they wrote it, with A and C marked correct

#### Scenario: Shares over the make-up

- **WHEN** a teacher presents the solution of `HTTP caching` after the make-up
- **THEN** the slide of `Cache-Control` shows the corrected version, with its shares over the 3 attempts that hold it

### Requirement: Taking a question out of a written test takes out all its versions

When an admin takes a question out of a written test, every version of it SHALL go, out of the test and out of every attempt, with their answers, and every submitted attempt SHALL be scored again over the questions it has left.

#### Scenario: Taking out a corrected question

- **WHEN** an admin takes `Cache-Control` out of `HTTP caching`, which holds two versions of it
- **THEN** neither version is part of the test or of any attempt, and every submitted attempt is scored over the other questions
