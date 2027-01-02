## MODIFIED Requirements

### Requirement: A key date tells what a class has held and assessed

On the board of a class each column SHALL name the school year the class is or was in that grade in (`25/26`), also for a school year the instance does not hold yet, and the semester that runs today SHALL be marked in words. The page SHALL have a key date: today when the page opens, set by a date field, by a slider over the class's school years the instance holds, and by a control that returns to today. A line through the board SHALL mark the key date at its share of its semester (`school-calendar`), with the date written on it.

The filling of a brick SHALL tell one of two things, chosen on the page: **held** or **assessed**, each by the key date and for that class.

- Held: the share of the block's page items and online tests that the class's line uses (`block-page-offers`, "A line takes an offer and leaves a page out") - in a semester shown by an earlier line, that line - that the lesson logs (`lesson-plan`) of the class's courses that use the curriculum hold as held in a lesson on or before the key date, in any of the class's school years. A page or an online test the line does not use SHALL count on neither side, also when a lesson holds it as held. The brick SHALL say "gehalten" when all are held, the numbers (`3/7`) when some are, and "offen" with the numbers when the key date lies after the end of the block's semester for that class and not all are held. An item done earlier in a course (`course-done-earlier`) SHALL count as held. A page or an online test that one of those courses marks as not done, on purpose (`course-not-done`), and that none of them holds as held in a lesson on or before the key date or marks as done earlier, SHALL count on neither side; the sheet of the block SHALL say how many there are and name them. A block of which the line uses no page and no online test, or none but such, SHALL have no filling and no word in this view.
- Assessed: the share of the competences the block covers for that class (`curriculum-lines`, "A block covers competences in a line") that are assessed in one of those courses (`competences`, "A student's missing assessments are told to teachers") by a gradebook column dated on or before the key date. The brick SHALL say "beurteilt" when all are, and "nicht beurteilt" when the key date lies after the end of the block's semester for that class and not all are. A block that carries no competence SHALL have no filling and no word in this view.

Both SHALL be computed when the page shows them, SHALL be stored nowhere, and SHALL read closed school years as well as the open one. The school's standard and a line SHALL have no key date, no date line and no filling, and the page SHALL say why.

#### Scenario: Half way through a block

- **WHEN** the block `Quarkus` of `4 WS` holds seven pages, and the lesson log of `WMC` of `4CHIF` holds three of them as held by the key date
- **THEN** the brick is filled to three sevenths and says `3/7`

#### Scenario: Left open

- **WHEN** the key date lies in `4 SS` and five of the seven are held
- **THEN** the brick says "offen 5/7"

#### Scenario: An offer nobody took

- **WHEN** `4CHIF` held all seven pages of `Quarkus`, and a teacher then adds an eighth page to `Quarkus` as an offer, which the line of `4CHIF` does not take
- **THEN** the brick says "gehalten", as before

#### Scenario: A page left out

- **WHEN** the line of `4CHIF` leaves one of the seven pages out, and the class held the other six
- **THEN** the brick says "gehalten"

#### Scenario: A deepening not done on purpose

- **WHEN** `Kubernetes` holds six pages the line of `4BHIF` uses, the course of `WMC` of `4BHIF` marks `(06) Complex Deployment (PRES)` as not done, and the class held the other five
- **THEN** the brick says "gehalten", and the sheet of `Kubernetes` says that one page was not done on purpose and names it

#### Scenario: Held all the same

- **WHEN** a lesson of `4BHIF` before the key date holds `Complex Deployment` as held although it is marked as not done
- **THEN** it counts as held, and the brick counts six pages

#### Scenario: Last year

- **WHEN** a teacher sets the key date of `5CHIF` to a day in `2025/26`, a closed school year in which the class was `4CHIF`
- **THEN** the line stands in the column of grade 4, and the fillings tell what the lesson logs and gradebooks of `4CHIF` held by that day

#### Scenario: Assessed

- **WHEN** the filling is set to assessed, and `Kubernetes` carries `4.1.4`, `4.2.5` and `5.3.4`, of which columns with results dated before the key date assess two
- **THEN** the brick is filled to two thirds

#### Scenario: The school's standard

- **WHEN** the school's standard or a line is shown
- **THEN** the key date and the choice of the filling are disabled, and the page says that only a class has a calendar
