## ADDED Requirements

### Requirement: A test slide counts as graded work in the head of the competence columns

For the marks in the head of the competence columns, a test slide (`slide-tests`) SHALL count as learning content and as graded work: a competence carried by a test slide SHALL carry neither the red nor the yellow mark. The marks SHALL follow the mark "test required" as it is set and taken away, without a reload.

#### Scenario: The yellow mark goes

- **WHEN** `1.2` is carried by the presentation `(03) Transactions (PRES)` alone and a teacher marks it as test required
- **THEN** the yellow mark is gone from the head of column `1.2`

#### Scenario: Taken away again

- **WHEN** the teacher takes the mark away from that presentation
- **THEN** the head of column `1.2` carries the yellow mark again

### Requirement: The curriculum's page lists the presentations still to assess

While a curriculum holds competences, its page SHALL show, below the semesters, a section that lists the presentations that carry an open competence: one that no planned graded work (`planned-assessments`) and no test slide (`slide-tests`) of the curriculum carries. Presentations that share an open competence SHALL stand in one group, and so SHALL those joined through a third; a presentation that shares none SHALL be a group of its own. Each group SHALL name its open competences by label and name, and each presentation SHALL show its block, its open competences, the number of questions of its question set, and a box "test required" that makes it a test slide. A page SHALL be listed once, however many items hold it. The groups and the presentations in them SHALL stand in the curriculum's order.

The section SHALL follow every tick and every mark without a reload: a presentation none of whose competences is open any more SHALL leave the list, and a group SHALL be drawn anew from what is left. Below the groups the section SHALL list the test slides without a question set. Its heading SHALL count the open competences, also when the section is folded; with none and no test slide without questions it SHALL say that every competence is assessed. Each presentation's name SHALL lead to its brick on the page.

#### Scenario: Two slides overlap

- **WHEN** `(03) Transactions (PRES)` carries `1.2` and `1.3`, `(04) Queries (PRES)` carries `1.3`, `(01) Pods (PRES)` carries `2.1`, and nothing assesses `1.2`, `1.3` or `2.1`
- **THEN** the section shows one group of `Transactions` and `Queries` under `1.2` and `1.3`, a second group of `Pods` under `2.1`, and its heading counts three open competences

#### Scenario: Marking one of two

- **WHEN** a teacher ticks "test required" for `Queries` in that group
- **THEN** `Queries` leaves the list, `Transactions` stays in a group under `1.2` alone, and the heading counts two

#### Scenario: Marking the wider one

- **WHEN** the teacher instead ticks "test required" for `Transactions`
- **THEN** both leave the list, since `1.3` is assessed by `Transactions`

#### Scenario: A test planned instead

- **WHEN** a teacher ticks `2.1` beside `(03) Test 1 (MTST)`
- **THEN** `Pods` leaves the list without being a test slide

#### Scenario: No questions

- **WHEN** the test slide `(02) Services (PRES)` has no question set
- **THEN** it stands in the list of test slides without questions

#### Scenario: Everything assessed

- **WHEN** no competence of the curriculum is open and every test slide has questions
- **THEN** the section says that every competence is assessed
