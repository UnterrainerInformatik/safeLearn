## ADDED Requirements

### Requirement: The board of a class shows each semester by the line that held in it

On the board of a class, each subject's row SHALL show each semester by the line that held for the class in that subject on the last day of that semester, and the semester that runs today and every later one by the line that holds today (`line-takeover`, "A class's line holds from a day"). A class with one stretch SHALL be shown as before this requirement.

In a semester shown by an earlier line, the blocks SHALL stand where that line had them, the marks of blocks left out and the competences under the semester SHALL be that line's, and the filling by the key date SHALL count, for assessed, the competences the block covered in that line. Such a semester SHALL say which line it shows. Nothing SHALL be changeable there: moving a block within, into or out of such a semester, taking or leaving a block there and changing what a block covers there SHALL be refused, and the page SHALL say that the class followed another line until the day the stretch ended.

In the semester a change of line falls in, the blocks the earlier line had there and of which a page or an online test was held before the day of the change SHALL be shown too, marked as of the earlier line, unless the line that holds today has them there itself.

A block the line that holds today teaches in a semester shown by an earlier line SHALL NOT be drawn there. When the class has not held every page and online test of it, it SHALL be told as **open from the takeover** (`line-takeover`, "What a class had is compared with what a line expects"): the subject's row head SHALL carry the number of such blocks, and the sheet of the subject SHALL list them with what is held of each. Placing such a block in a semester from the change on SHALL be a change of the class's own (`curriculum-lines`, "A class that is planned for itself holds a copy").

A block MAY so stand twice in a row: in an earlier semester where the class was taught it, and later where the line that holds today has it. The later brick SHALL be filled by what is held as any brick is.

Each change of line SHALL be marked in its subject's row at its day, at the day's share of its semester, with the day and the names of the two lines.

#### Scenario: Grade 4 stays

- **WHEN** `5CHIF` followed `Standard` until 12.09.2027 and follows `Maier` since, and `Maier` has `Docker` in `4 SS` where `Standard` had it in `4 WS`
- **THEN** the board of `5CHIF` shows `Docker` in `4 WS` with what was held of it, the semesters of grades 1 to 4 say `Standard`, and the row of `WMC` carries a mark at 13.09.2027 that names `Standard` and `Maier`

#### Scenario: Open from the takeover

- **WHEN** `Maier` teaches `Podman` in `4 WS`, and `5CHIF` has held nothing of it
- **THEN** `Podman` stands in no semester, the row head of `WMC` says that one block is open from the takeover, and the sheet of `WMC` lists `Podman` with `0/6`

#### Scenario: Placing what is open

- **WHEN** the teacher of `WMC` places `Podman` in `5 WS` for `5CHIF`
- **THEN** `5CHIF` is planned for itself from then on, copied from `Maier`, `Podman` stands in `5 WS`, and nothing is open from the takeover any more

#### Scenario: Twice

- **WHEN** `4CHIF` held all of `Kubernetes` in `4 SS` under `Standard`, and `Maier` teaches it in `5 WS`
- **THEN** `Kubernetes` stands in `4 SS` and in `5 WS`, and both bricks say "gehalten"

#### Scenario: A change in March

- **WHEN** `4AHIF` changes from `Standard` to `Maier` on 15.03.2027, three pages of `JPA` were held in February in `4 SS`, and `Maier` teaches `JPA` in `5 WS`
- **THEN** `4 SS` shows the blocks `Maier` has there and `JPA` as of `Standard`, and the mark stands in `4 SS` at 15.03.2027

#### Scenario: Moving into the past

- **WHEN** the teacher drags a block of `5 WS` into `4 SS` on the board of `5CHIF`
- **THEN** it is refused, and the page says that `5CHIF` followed `Standard` until 12.09.2027

#### Scenario: One stretch

- **WHEN** `4BHIF` has followed `Standard` from the start
- **THEN** its board shows no mark, names no line at a semester, and every block can be moved as before

### Requirement: The sheet of a subject holds the history of a class's lines and the change with its day

With a subject chosen on the board of a class, the sheet SHALL list the class's stretches in that subject (`line-takeover`): each with its days, the line's name or that the class was planned for itself, the line a copy was made from, and for an ended stretch the day its copy was made. A class with one stretch SHALL be told as before this requirement.

The choice of a line SHALL ask from when it holds: for the whole stretch that holds today, or from a day on, with a field for the day that starts at today and accepts only the days a change accepts. Before the choice is confirmed the sheet SHALL show the comparison for that line and day (`line-takeover`, "What a class had is compared with what a line expects"): the blocks that are open, held already and not taught by the line, each with its numbers, and the legal competences with what the class had and what the line expects, those with something open first. A choice for the whole stretch of a class planned for itself SHALL still name what goes (`curriculum-lines`); a choice from a day on SHALL say that nothing is lost.

After a change the sheet SHALL keep showing the comparison of the last change, and SHALL offer, to a session that may change the subject in the class, to move its day and to take it back (`line-takeover`, "The last change of line can be corrected"). A block told as held already SHALL carry a link to the course of the current school year, where it can be marked as done earlier (`course-done-earlier`).

A session that may not change the subject in the class SHALL read all of this and SHALL be offered none of the controls, and the sheet SHALL say who can.

#### Scenario: The history

- **WHEN** a teacher chooses `WMC` on the board of `5CHIF`, which followed `Standard` until 12.09.2027 and follows `Maier` since
- **THEN** the sheet says "seit 13.09.2027: Maier" and "bis 12.09.2027: Standard, Stand vom 13.09.2027"

#### Scenario: Compared before it is chosen

- **WHEN** the teacher of `WMC` in `5CHIF` picks `Maier` in the choice of a line and leaves the day at today
- **THEN** the sheet shows `Podman` as open, `Kubernetes` as held already and `Docker` as not taught by the line, says that nothing is lost, and nothing has changed yet

#### Scenario: Confirmed

- **WHEN** the teacher confirms
- **THEN** `5CHIF` follows `Maier` from today, the page announces it with Undo, and the board shows the mark

#### Scenario: A day that is refused

- **WHEN** the teacher sets the day to one in the closed year `2025/26`
- **THEN** the field says that the day must lie in an open school year, and the choice cannot be confirmed

#### Scenario: Not this teacher's subject

- **WHEN** a teacher who has lessons in `AM` alone in `5CHIF` chooses `WMC`
- **THEN** the sheet shows the history and the comparison of the last change, offers no control, and names who can change it
