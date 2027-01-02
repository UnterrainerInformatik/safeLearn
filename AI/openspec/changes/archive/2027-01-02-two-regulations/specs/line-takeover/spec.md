## MODIFIED Requirements

### Requirement: What a class had is compared with what a line expects

For a class, a curriculum of its programme, a line of that curriculum and a day, a comparison SHALL be told: for the last change of the class's line with its line and day, and for any teachers' line and any day a change would accept, before the change is made. It SHALL be computed when it is shown, SHALL be stored nowhere, and SHALL change nothing.

Per legal competence of the regulation the compared line belongs to (`regulations`) it SHALL tell, a legal competence of an earlier line's regulation counting for its counterpart there ("Two regulations meet in the legal competences they share"):

- what the class **had**: the competences the class's lines before the day held under that legal competence, each with whether it was assessed for the class by a gradebook column dated before the day, read by the line of the stretch the column's day lies in;
- what the line **expects**: the line's competences under that legal competence, each as **assessed** when the class was assessed in that same competence before the day, as **ahead** when the line teaches it in a semester that is not over for the class on the day, and as **open** otherwise;
- whether the legal competence is **covered** so far: whether any competence under it was assessed for the class before the day.

Competences without a legal competence, and those whose legal competence has no counterpart, SHALL be told in a group of their own. Per block it SHALL tell, counting the pages and online tests the compared line uses (`block-page-offers`, "A line takes an offer and leaves a page out") without those the class did not do on purpose (`course-not-done`):

- **open**: the blocks the line teaches in a semester that is over for the class on the day, of which the class has not held every page and online test the line uses, with the numbers;
- **held already**: the blocks the line teaches in a semester that is not over on the day, of which the class has held every page and online test the line uses;
- **not taught by the line**: the blocks of which the class has held something and which the line does not use (`subject-blocks`).
- **not done on purpose**: per block the line uses, the pages and online tests the line uses that a course of the class marked as not done, on purpose (`course-not-done`), and that the class has not held, with the school year of that course. They SHALL make no block open and SHALL NOT be told as held.

Held and assessed SHALL be read as the board of a class reads them (`class-curriculum`, "A key date tells what a class has held and assessed"), over all the class's school years. The comparison SHALL be told to the teachers who see the class, and to no student.

#### Scenario: Podman instead of Docker

- **WHEN** `4CHIF` held all of `Docker` under `Standard`, and `Maier` leaves `Docker` out and teaches `Podman` in `4 WS`, and `Maier` is compared for `5CHIF` with 13.09.2027
- **THEN** `Podman` is told as open with `0/6`, and `Docker` as not taught by the line

#### Scenario: Held already

- **WHEN** `4CHIF` held all of `Kubernetes` in `4 SS`, and `Maier` teaches `Kubernetes` in `5 WS`
- **THEN** `Kubernetes` is told as held already

#### Scenario: A page the line takes

- **WHEN** `4CHIF` held the seven pages of the standard of `Quarkus` under `Standard`, and `Maier`, which teaches `Quarkus` in `4 WS`, takes an eighth page that is an offer there
- **THEN** `Quarkus` is told as open with `7/8`

#### Scenario: A deepening the class did not do

- **WHEN** `4BHIF` held five of the six pages of `Kubernetes` in 2026/27 and marked `(06) Complex Deployment (PRES)` as not done, and `Gunter`, which teaches `Kubernetes` in `4 SS` and uses all six, is compared for `5BHIF` with 13.09.2027
- **THEN** `Kubernetes` is not among the open blocks, and `Complex Deployment` of `Kubernetes` is told as not done on purpose in 2026/27

#### Scenario: Other competences under one legal competence

- **WHEN** `Standard` holds `4.1.4` under `4.1`, assessed by a column of May 2027, and `Gunter`, no copy of `Standard`, holds two competences of its own under `4.1` that it teaches in grade 4
- **THEN** `4.1` tells `4.1.4` as had and assessed, the two as open, and the legal competence as covered

#### Scenario: The same competence

- **WHEN** `Maier`, copied from `Standard`, holds `4.1.4` too
- **THEN** `4.1.4` is told as assessed under what `Maier` expects

#### Scenario: Before the change

- **WHEN** a teacher compares `Maier` for `5CHIF` with today as the day, without choosing it
- **THEN** the comparison is told, and `5CHIF` follows what it followed

#### Scenario: A student asks

- **WHEN** a student asks for the comparison of their class
- **THEN** the request is refused

#### Scenario: From one regulation to the other

- **WHEN** `1BHIF` was assessed in `2.1.1` under a line of the first regulation, and a line from 2028 on is compared for it, where the copy of `2.1` is `2.3`
- **THEN** `2.3` tells `2.1.1` as had and assessed, and the legal competence as covered
