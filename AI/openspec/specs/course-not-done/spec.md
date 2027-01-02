# course-not-done Specification

## Purpose
Lets a course mark pages and online tests of its curriculum as not done, on purpose, for that course alone, so that one class leaves a deepening out while it goes on following its line: the page is not planned, creates no graded work and is not told as open, and nothing says that the class had it.

## Requirements

### Requirement: A course marks a page as not done, on purpose

A page and an online test of a course's curriculum SHALL be able to be marked as **not done, on purpose** for that course. The mark SHALL belong to the course and the page or online test: the same page in several items SHALL share it. It SHALL be no change of the class's own: a class that follows a line SHALL go on following it (`curriculum-lines`), and the line, the curriculum, its lesson plans and every other course, also another course of the same class, SHALL stay as they are.

A teacher who may change the course's lesson log SHALL set and take away the mark, each with Undo. The panel beside the lesson log SHALL offer it on each page and online test where it offers "Done earlier" (`course-done-earlier`), and on no block, no text and no divider. It SHALL show a marked item in its block, at its place, set apart from the items that count, and SHALL say in words that it is not done on purpose, not by colour alone and in other words than a page done earlier and than a page the line leaves out (`block-page-offers`). The control SHALL be reachable by keyboard, SHALL have a name for assistive technology that names the page, and a change SHALL be announced without taking the focus.

A page or online test SHALL carry at most one of the two marks: marking it as not done SHALL take "Done earlier" away from it and the other way round, in one step that one Undo takes back.

Marking SHALL be refused, with the reason:

- for graded work the course has created already from that page or online test;
- for a page or online test the course's line does not use (`block-page-offers`), which counts for the course in no way already;
- for what is no page or online test of the blocks the course is shown (`curriculum-grades`).

The marks SHALL be fixed in a closed school year, SHALL go with the course, SHALL NOT be copied to another course, and SHALL be cleared when the course is given another curriculum. A mark whose page left the curriculum SHALL say nothing until the page is back, and SHALL follow a page whose path is corrected (`corpus-references`).

#### Scenario: The slower class leaves a deepening out

- **WHEN** `4AHIF` and `4BHIF` follow `Maier`, and the teacher of `WMC` in `4BHIF` marks `(06) Complex Deployment (PRES)` of `Kubernetes` as not done
- **THEN** the panel of `4BHIF` says so on that page, `4BHIF` still follows `Maier`, and the panel of `4AHIF` is unchanged

#### Scenario: The line changes afterwards

- **WHEN** an owner of `Maier` then takes an offer of `Docker` for `Maier`
- **THEN** `4BHIF` counts that offer as `4AHIF` does

#### Scenario: Undo

- **WHEN** the teacher presses Undo after marking the page
- **THEN** the page counts as it did before

#### Scenario: One mark at a time

- **WHEN** `(04) Helm (PRES)` is done earlier in the course and the teacher marks it as not done
- **THEN** it is not done and no longer done earlier, and Undo makes it done earlier again

#### Scenario: Created already

- **WHEN** the homework of `(02) Deployments (HW)` exists in the course and the teacher marks that page as not done
- **THEN** it is refused and says that the homework exists

#### Scenario: A page the line leaves out

- **WHEN** `Maier` leaves `(03) Images (PRES)` out and the teacher of `4BHIF` sends the mark for it
- **THEN** it is refused and says that the line does not use the page

#### Scenario: A closed year

- **WHEN** the course's school year is closed
- **THEN** the mark is neither set nor taken away

#### Scenario: Next year

- **WHEN** the course of `5BHIF` for the next school year is created from this one
- **THEN** nothing is marked as not done in it

#### Scenario: A student

- **WHEN** a student sends the mark
- **THEN** it is refused

### Requirement: What is not done on purpose is not planned

For a course, a page or online test that is not done on purpose SHALL be treated in planning as one that is done earlier (`course-done-earlier`, "What is done earlier is not planned again"):

- the panel SHALL NOT count it as not planned yet, neither in the block's number nor in the sum, and the view narrowed to what is not planned yet SHALL leave it out;
- the lesson plan that shows through in the course's lesson log (`lesson-forecast`) SHALL leave out every entry of it; a lesson of the lesson plan that then holds nothing else but texts SHALL take no open lesson, SHALL NOT count as reached and SHALL NOT count as a lesson that does not fit the year;
- taking over SHALL create no graded work from such an entry, creating graded work from the page SHALL be refused with the reason, and a test slide among them (`slide-tests`) SHALL ask for no test in the course;
- students SHALL see the lesson plan without these entries and SHALL be told nothing of the mark.

A block SHALL count as done earlier as a whole (`course-done-earlier`) when every page and online test of it that the line uses and that is not marked as not done is done earlier, and at least one is.

A page not done on purpose SHALL still be placeable into a lesson by the teacher. It SHALL then be an entry like any other that can be marked as held, and the panel SHALL tick it as it ticks any item a lesson holds. An entry the lesson log held before the mark SHALL stay.

#### Scenario: The panel's numbers

- **WHEN** `Kubernetes` holds six pages the line uses, the lesson log of `4BHIF` holds four of them, and `Complex Deployment` is marked as not done
- **THEN** the panel says that one of `Kubernetes` is open, and `Complex Deployment` is not that one

#### Scenario: The lesson plan moves up

- **WHEN** the lesson plan both classes chose holds two lessons of `Complex Deployment` between `Deployments` and `Security`, and `4BHIF` marks the page as not done
- **THEN** in `4BHIF` the open lesson after the last of `Deployments` shows the first lesson of `Security`, and in `4AHIF` it shows `Complex Deployment`

#### Scenario: A planned homework

- **WHEN** `(07) Helm Übung (HW)` is not done in the course and the lessons around its entry are taken over
- **THEN** no homework is created

#### Scenario: A test slide

- **WHEN** `Complex Deployment` is a test slide and is not done in `4BHIF`
- **THEN** it asks for no test in `4BHIF` and asks for one in `4AHIF`

#### Scenario: Taught all the same

- **WHEN** the teacher of `4BHIF` drags `Complex Deployment` into a lesson after all
- **THEN** the lesson holds it as an entry, and the panel ticks it

#### Scenario: A student

- **WHEN** a student of `4BHIF` opens the course's plan
- **THEN** the lessons of `Complex Deployment` are not in it, and nothing says why

### Requirement: Not done on purpose does not say that the class had it

The mark SHALL NOT count as held and SHALL NOT count as covered:

- On the board of a class and in the comparison of a takeover the page SHALL count on neither side of what a block is held by (`class-curriculum`, "A key date tells what a class has held and assessed"; `line-takeover`, "What a class had is compared with what a line expects"), and both SHALL name it as not done. A lesson that holds the page as held SHALL count as for any page, whatever the mark says.
- No competence SHALL count as covered earlier through it (`competences`, "A competence can be covered earlier in a course"). What the course owes SHALL stay what the blocks of its line cover (`curriculum-lines`): a competence SHALL be told as not assessed in the course until a column assesses it, whether or not the page that would have assessed it is not done.
- Graded work and a test slide on a page not done SHALL NOT stand in the way of a competence counting as covered earlier through another page, as for a page the line does not use (`block-page-offers`).

The mark SHALL change nothing of what a block covers, of what is missing (`subject-blocks`), of an entry of a lesson log, of a gradebook column and of a result.

#### Scenario: Not covered

- **WHEN** `4.2.5` is ticked on `Complex Deployment` and on `(05) Deployments (PRES)`, `Kubernetes` covers it in `Maier`, and `4BHIF` marks `Complex Deployment` as not done
- **THEN** the gradebook of `4BHIF` tells `4.2.5` as it did before, and never as covered earlier because of the mark

#### Scenario: Against done earlier

- **WHEN** `5AHIF` marks `(01) Pods (PRES)` as done earlier and `5BHIF` marks it as not done, and neither holds it in a lesson
- **THEN** the board of `5AHIF` counts it as held, and the board of `5BHIF` counts it on neither side and names it as not done
