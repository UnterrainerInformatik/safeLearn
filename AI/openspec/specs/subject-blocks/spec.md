# subject-blocks Specification

## Purpose

Lets a subject hold blocks that the school's standard does not teach, and lets a line or a class choose its blocks: take an offered block, leave a block of the school out, and be told which competences no block it uses covers.

## Requirements

### Requirement: A curriculum holds offered blocks

A block of a curriculum SHALL either stand in the school's standard or be **offered**. An offered block SHALL be a block like any other (`curriculum`): it SHALL have a title, SHALL name the grade and semester it is meant for, SHALL hold items, SHALL be able to need blocks and to be needed (`class-curriculum`), and its pages and online tests SHALL be ticked and set up as those of any block.

The school's standard SHALL NOT teach an offered block: it SHALL stand in no semester of the school's board, and a line SHALL NOT teach it until it takes it (see "A line takes an offered block"). A line or a class SHALL **use** a block when the block stands in the school's standard and the line or class does not leave it out, or when the block is offered and the line or class takes it.

Every block of a curriculum that exists when this capability arrives SHALL stand in the school's standard.

#### Scenario: Podman beside Docker

- **WHEN** `WMC` holds `Docker` in the school's standard in `4 WS` and the offered block `Podman`, meant for `4 WS`
- **THEN** the school's standard and every line that has not taken `Podman` teach `Docker` and not `Podman`

#### Scenario: Filled like any block

- **WHEN** a teacher adds three pages and an online test to `Podman` on the page of grade 4
- **THEN** `Podman` holds them, and no course is told that they are not planned yet

#### Scenario: What was there before

- **WHEN** an instance with the curriculum `WMC` of ten blocks is updated
- **THEN** all ten stand in the school's standard, and every line and class teaches what it taught before

### Requirement: Every teacher changes offered blocks and the admin the standard

Every teacher SHALL be able to add an offered block to a curriculum, with a title and the grade and semester it is meant for, to rename it, to change the grade and semester it is meant for, to reorder it among the offered blocks of its semester, and to remove it. A change SHALL hold for everybody. Removing an offered block SHALL be refused while a line or a class's copy takes it, and the refusal SHALL name those lines and classes; a removal SHALL offer Undo. A student SHALL be refused.

A session acting as an admin alone SHALL be able to make an offered block a block of the school's standard, and a block of the school's standard an offered block:

- Into the standard: the block SHALL stand in the grade and semester it was meant for. A line that took it SHALL go on teaching it where it placed it; where that is the school's place, the line SHALL hold no place of its own for it any more. Every other line SHALL teach it from then on, as it follows the school (`curriculum-lines`).
- Out of the standard: a line and a class's copy that hold a place of their own for the block SHALL go on teaching it there, as a block they take. Every other line and class SHALL stop teaching it, and what was stored as left out for it SHALL be dropped. Without a confirmation the request SHALL change nothing and SHALL answer the lines and the classes that would stop teaching the block; with it the change SHALL be made.

Neither SHALL change the block's items, what it covers in a line, its ticks or its needs.

#### Scenario: A teacher adds and fills

- **WHEN** a teacher who is not an admin adds `Podman` to `WMC`, meant for `4 WS`
- **THEN** `Podman` is an offered block of `WMC`, and every teacher sees it

#### Scenario: Removing a block that is taken

- **WHEN** a teacher removes `Podman`, which the line `Maier` and the class `4AHIF`, planned for itself, take
- **THEN** it is refused and names `Maier` and `4AHIF`

#### Scenario: Removing a block nobody takes

- **WHEN** a teacher removes `Podman`, which nobody takes, and chooses Undo
- **THEN** `Podman` is back with its items

#### Scenario: A teacher and the standard

- **WHEN** a teacher who is not an admin makes `Podman` a block of the school's standard, or `Docker` an offered block
- **THEN** each is refused, and nothing changes

#### Scenario: Into the standard

- **WHEN** an admin makes `Podman`, meant for `4 WS`, a block of the school's standard, and `Maier` took it in `4 SS`
- **THEN** the school and every line but `Maier` teach `Podman` in `4 WS`, and `Maier` teaches it in `4 SS`

#### Scenario: Out of the standard

- **WHEN** an admin makes `Kubernetes` an offered block, which `Mit k8s in der 5.` places in `5 WS` and three other lines teach where the school has it
- **THEN** without a confirmation the answer names the three lines and the classes that follow them and nothing changes; with it `Mit k8s in der 5.` teaches `Kubernetes` in `5 WS` and the three do not teach it

### Requirement: A line takes an offered block

A session that may change a line (`curriculum-lines`, "Who may change a line") SHALL be able to let the line take an offered block of its curriculum in a grade and semester: the grade and semester the block is meant for, or another. The block SHALL then be taught there for the line and for every class that follows it, and for the school and every other line it SHALL stay offered. The place SHALL be changed as any place of a line is, and a grade the programme names no lessons of the subject for SHALL be refused as it is for any block.

The line SHALL be able to give the block back: it SHALL then not be taught for the line and its classes. What the block covers in the line and the ticks on its pages SHALL stay stored, SHALL count for nothing while the block is not used, and SHALL hold again when the line takes the block once more. A block of another curriculum SHALL be refused.

#### Scenario: Maier takes Podman

- **WHEN** an owner of `Maier` takes `Podman` in `4 WS`
- **THEN** every class that follows `Maier` is taught `Podman` in `4 WS`, and `Standard` and the school do not teach it

#### Scenario: In another semester

- **WHEN** the owner takes `Podman`, meant for `4 WS`, in `4 SS`
- **THEN** `Maier` teaches it in `4 SS`

#### Scenario: Given back

- **WHEN** `Podman` covers `4.1.4` in `Maier`, and the owner gives `Podman` back and later takes it again
- **THEN** `Podman` covers `4.1.4` in `Maier` as before

#### Scenario: Not the owner

- **WHEN** a teacher who neither owns `Maier` nor is an admin takes `Podman` for `Maier`
- **THEN** it is refused and names the owners

### Requirement: A line leaves a block out

A session that may change a line SHALL be able to let the line leave a block of the school's standard out: the block SHALL then not be taught for the line and for every class that follows it, and the school and every other line SHALL teach it as before. The line SHALL be able to teach the block again; it SHALL then stand where the line had it: in the place of its own, when the line holds one, else where the school has it.

Leaving a block out SHALL remove nothing: not the block's items, not what it covers in the line, not the ticks on its pages and online tests, not an entry of a lesson log, not a gradebook column or a tick on one, and not a result. What the block covers in the line and its ticks SHALL count for nothing while the block is left out.

The answer to leaving a block out SHALL name the competences that are missing by it (see "A competence that no used block covers is told as missing"). Leaving out SHALL NOT be refused for them.

#### Scenario: Maier leaves Docker out

- **WHEN** an owner of `Maier` leaves `Docker` out, which covers `4.1.4`, `4.2.2`, `4.2.3` and `4.2.5` there, and `JPA` covers `4.2.2` and `4.2.3` too
- **THEN** no class that follows `Maier` is taught `Docker`, `Standard` teaches it as before, and the answer names `4.1.4` and `4.2.5` as missing

#### Scenario: Taught again

- **WHEN** the owner lets `Maier` teach `Docker` again
- **THEN** `Docker` stands in `4 WS` for `Maier` and covers the four competences as before

#### Scenario: Left out after it was held

- **WHEN** `4AHIF` held three lessons of `Docker` and was assessed on `4.1.4` in a column, and its line then leaves `Docker` out
- **THEN** the three lessons and the column with its ticks are as they were

### Requirement: A class takes and leaves blocks for itself

A session that may change a class's planning of a subject (`curriculum-lines`) SHALL be able to take an offered block and to leave a block out for that class alone, with everything the two requirements above say of a line. For a class that still follows a line this SHALL cut the class loose (`curriculum-lines`, "A class that is planned for itself holds a copy"): the class SHALL hold a copy of its line, in which the block is taken or left out, and the line SHALL be unchanged.

A copy of a line, made for a teacher or for a class, SHALL take the offered blocks the line takes, in their places, and SHALL leave out what the line leaves out. The way back to a line SHALL name, among what the class loses, the blocks the class takes and leaves out otherwise than that line.

#### Scenario: One class without Kubernetes

- **WHEN** the teacher of `WMC` in `4BHIF`, which follows `Standard`, leaves `Kubernetes` out for `4BHIF`
- **THEN** `4BHIF` is planned for itself from then on and is not taught `Kubernetes`, and `Standard` and `4AHIF` are unchanged

#### Scenario: A copy of Maier

- **WHEN** a teacher copies `Maier`, which takes `Podman` in `4 WS` and leaves `Docker` out
- **THEN** the copy takes `Podman` in `4 WS` and leaves `Docker` out

#### Scenario: Back to Standard

- **WHEN** `4BHIF`, planned for itself without `Kubernetes`, is to follow `Standard` again
- **THEN** what it loses names `Kubernetes` as left out by the class alone

### Requirement: A class is taught only the blocks it uses

The blocks of a course's grade (`curriculum-grades`, "A course works on the grade of its class") SHALL be those its class uses and is taught in that grade. For a block the class does not use:

- the lesson log's panel SHALL NOT list it among the blocks of the course, and its items SHALL NOT count as not planned yet;
- no graded work SHALL be created for the course from its items, and its test slides SHALL ask for no test in the course;
- the course SHALL owe no competence for it: a competence that only blocks cover that the class does not use SHALL NOT be owed, SHALL NOT be told as not assessed, and SHALL be told as missing instead (see below);
- a student of the class SHALL NOT be told the block (`curriculum`).

An entry of a lesson plan that shows through in the course (`lesson-forecast`) SHALL show whatever block its item belongs to, as it does for a block of another grade. A page of a block the class does not use SHALL still be placeable into a lesson by the teacher, and a lesson that holds one SHALL say in words which block the page belongs to and that the class does not use it.

A block that a class takes SHALL be treated as any block of its grade.

#### Scenario: The panel of 4AHIF

- **WHEN** `4AHIF` follows `Maier`, which leaves `Docker` out and takes `Podman` in `4 WS`
- **THEN** the panel of its course `WMC` lists `Podman` and not `Docker`, counts the pages of `Podman` that are not planned yet and none of `Docker`

#### Scenario: The panel of 4BHIF

- **WHEN** `4BHIF` follows `Standard`
- **THEN** the panel of its course lists `Docker` and not `Podman`

#### Scenario: What the course owes

- **WHEN** `4.1.4` is covered by `Docker` alone in `Maier`, which leaves `Docker` out
- **THEN** the gradebook of `WMC` of `4AHIF` does not tell `4.1.4` as not assessed

#### Scenario: A lesson plan that names Docker

- **WHEN** the course of `4AHIF` chose a lesson plan that holds two lessons of pages of `Docker`
- **THEN** the two lessons show through, and taking them over creates no graded work from a page of `Docker`

#### Scenario: A student

- **WHEN** a student of `4AHIF` opens the blocks of `WMC`
- **THEN** `Podman` is among them and `Docker` is not

### Requirement: A competence that no used block covers is told as missing

In a line, and in a class's copy, a competence SHALL be **missing** when the line holds it and no block the line uses covers it. Whether a competence is missing SHALL be derived when it is shown and SHALL be stored nowhere. It SHALL be told:

- on the curriculum's first page, with the line chosen (`curriculum-grades`, "The first page tells where the school departs from the regulation");
- on the board of a line and of a class (`class-curriculum`): the row of competences SHALL show a missing competence under the semester it is taught in, marked as missing in words, and the subject's sheet SHALL list the missing competences;
- in the answer to leaving a block out and to giving one back.

Each statement SHALL name the competence by its label and name, and the blocks that cover it in that line and are not used, each with the word for why: left out, or offered and not taken. A competence that no block covers at all SHALL be told as it is today, as covered by no block yet. Being missing SHALL refuse nothing.

#### Scenario: Docker left out, Podman not yet linked

- **WHEN** `Maier` leaves `Docker` out and takes `Podman`, which covers nothing yet
- **THEN** the board of `Maier` tells `4.1.4` and `4.2.5` as missing and names `Docker` as left out

#### Scenario: Podman covers them

- **WHEN** an owner of `Maier` lets `Podman` cover `4.1.4` and `4.2.5`
- **THEN** nothing is missing in `Maier`

#### Scenario: Another line

- **WHEN** `Standard` uses `Docker`
- **THEN** `4.1.4` is not missing in `Standard`, whatever `Maier` does

#### Scenario: A link to a block not taken

- **WHEN** `4.3.5` is covered in `Standard` by the offered block `Flutter` alone, which `Standard` does not take
- **THEN** `4.3.5` is missing in `Standard`, and `Flutter` is named as offered and not taken

### Requirement: A need for a block that is not used is told

Where the board tells the blocks that stand before what they need (`class-curriculum`, "A block names the blocks it needs"), it SHALL also tell, for a line and for a class, each block the layer uses that needs a block the layer does not use, with that block and the word for why. Needs SHALL stay the school's: taking and leaving SHALL change none. A need between two blocks that are both not used SHALL NOT be told.

#### Scenario: Kubernetes needs Docker

- **WHEN** `Kubernetes` needs `Docker`, and `Maier` leaves `Docker` out and teaches `Kubernetes`
- **THEN** the board of `Maier` tells that `Kubernetes` needs `Docker`, which `Maier` leaves out

#### Scenario: Both left out

- **WHEN** `Maier` leaves out `Docker` and `Kubernetes`
- **THEN** nothing is told for that need
