# course-done-earlier Specification

## Purpose

Lets a course mark pages, online tests and whole blocks of its curriculum as done earlier, for that course alone, so that what a class already did in an earlier year is not planned again, creates no graded work and is not told as missing, while the curriculum and every other course stay as they are.

## Requirements

### Requirement: A course marks parts of its curriculum as done earlier

A page and an online test of a course's curriculum SHALL be able to be marked as done earlier for that course. The mark SHALL belong to the course and the page or online test: the same page in several items SHALL share it, and the curriculum, its lesson plans and every other course SHALL stay as they are. A teacher who may change the course's lesson log SHALL set and take away the mark, each with Undo. Graded work the course has created already SHALL be refused, with the reason.

The panel beside the lesson log SHALL offer "Done earlier" on each of these items and on each block. On a block it SHALL mark every page and online test the block holds; a block all of whose pages and online tests are marked SHALL show as done earlier with its texts, and a block with some SHALL say how many. The panel SHALL show marked items as done earlier, apart from those the lesson log holds and from those not planned yet, by words and not by colour alone, and SHALL NOT count them as not planned.

The marks SHALL be fixed in a closed school year, SHALL go with the course, SHALL NOT be copied to another course, and SHALL be cleared when the course is given another curriculum.

#### Scenario: A block

- **WHEN** a teacher of `5AHIF` chooses "Done earlier" on the block `Kubernetes` of `WMC 5`, which holds four pages, a text and an online test
- **THEN** the panel shows the block as done earlier, none of its items counts as not planned, and the panel of `5BHIF` is unchanged

#### Scenario: One page

- **WHEN** the teacher marks only `(01) Pods (PRES)` of that block
- **THEN** the page shows as done earlier and the block says that 1 of 5 is done earlier

#### Scenario: Undo

- **WHEN** the teacher presses Undo after marking the block
- **THEN** every item of it is as it was before

#### Scenario: Created already

- **WHEN** the homework of `(02) Deployments (HW)` exists in the course and the teacher marks that page as done earlier
- **THEN** it is refused and says that the homework exists

#### Scenario: Next year

- **WHEN** the course of `5AHIF` for the next school year is created from this one
- **THEN** nothing is marked as done earlier in it

### Requirement: What is done earlier is not planned again

The lesson plan that shows through in a course's lesson log (`lesson-forecast`) SHALL leave out every entry whose page or online test is done earlier in the course. A lesson of the lesson plan that holds nothing else but texts SHALL take no open lesson, SHALL NOT count as reached and SHALL NOT count as a lesson that does not fit the year. Taking over SHALL create no graded work from such an entry, and a test slide done earlier (`slide-tests`) SHALL carry no mark that asks for a test.

A page done earlier SHALL still be placeable into a lesson by the teacher; it SHALL then be an entry like any other. Students SHALL see the lesson plan without the entries done earlier and SHALL be told nothing of the mark, and the blocks told to a student (`curriculum`) SHALL leave out a block done earlier as a whole.

#### Scenario: Six lessons of Kubernetes

- **WHEN** the lesson plan of `WMC 5` holds six lessons of pages of the block `Kubernetes` between `Architecture` and `Security`, and `5AHIF` marks the block as done earlier
- **THEN** the open lesson after the last of `Architecture` shows the first lesson of `Security`

#### Scenario: A mixed lesson

- **WHEN** a lesson of the lesson plan holds `(04) Helm (PRES)`, done earlier, and `(01) OIDC (PRES)`, which is not
- **THEN** it takes its open lesson and shows `OIDC` alone

#### Scenario: A planned homework

- **WHEN** `(02) Deployments (HW)` is done earlier and the lessons around its entry are taken over
- **THEN** no homework is created

#### Scenario: Taught again

- **WHEN** the teacher drags `(01) Pods (PRES)`, done earlier, into a lesson
- **THEN** the lesson holds it as an entry, and it can be marked as held
