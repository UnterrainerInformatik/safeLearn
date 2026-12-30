## ADDED Requirements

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
