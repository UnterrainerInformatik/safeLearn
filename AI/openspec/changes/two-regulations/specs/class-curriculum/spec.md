## MODIFIED Requirements

### Requirement: One board shows all subjects of a programme over ten semesters

The exam module SHALL have a page that shows one study programme (`study-programmes`) as a board: one row for each subject of the table of lessons shown, in its order, and one column for each of the ten semesters of the grades 1 to 5. A subject's row SHALL start with a tile in the colour of the subject (`reader-course-colours`) that carries the curriculum's name, and the curriculum's full name beside it. A column SHALL be headed by its grade and `WS` or `SS` (`4 WS`, `4 SS`); a semester SHALL never be written as a grade, a full stop and a number, because that is how legal competences are numbered. The first column of each grade SHALL be set apart from the grade before it.

Each block of a subject's curriculum SHALL stand as a brick with its title in the cell of its subject and of the grade and semester it is taught in, in the order of the blocks of that cell. A cell of a grade the table shown names no lessons for SHALL be shown as not taught and SHALL take no brick. A block that stands in such a grade SHALL still be shown there, and SHALL be told as standing outside the table of lessons.

The page SHALL show one of three things: the school's standard of a programme, one line (`curriculum-lines`) of a subject of that programme, or one class of that programme. It SHALL offer the change between the school's standard, the lines of the programme's subjects, each named with its subject, and the classes the session sees, and between the programmes. Shown a line, the board SHALL show the line's subject as the line has it and every other subject as the school has it. Its heading SHALL name what is shown, a line with its subject and its owners. The board of a class SHALL show the table of lessons and the legal competences that hold for the class (`regulations`). The board of the school's standard and of a line SHALL show those of one starting year: where the programme or one of its subjects holds more than one table or regulation, the page SHALL offer the ranges of starting years between which something changes, SHALL open on the range of the classes that start in the current school year, for a line on that range or the one nearest to it in which the line's regulation holds, and its address SHALL carry the choice. Ranges in which the line shown does not hold SHALL NOT be offered on its board. With one table and one regulation each, nothing of this SHALL be shown.

The subject column and the head of the columns SHALL stay in place while the board is scrolled. On a narrow screen the board SHALL scroll sideways and the sheet at the side (see "Choosing a subject or a block opens it in a sheet at the side") SHALL stand below it. The page SHALL read in the light and in the dark scheme, and nothing on it SHALL be told by colour alone.

The page SHALL be reachable from a class's page for that class, and from the list of curricula for the school's standard, and from the bar's Planning list on every teacher page (`exam-navigation`).

#### Scenario: The school's standard of Informatik

- **WHEN** a teacher opens the school's standard of `Informatik`, in which `WMC` is taught in the grades 4 and 5
- **THEN** the board has a row for each subject of `Informatik` and ten columns from `1 WS` to `5 SS`, the row of `WMC` shows its six cells of the grades 1 to 3 as not taught, and the block `Kubernetes` stands in `4 SS`

#### Scenario: A line

- **WHEN** a teacher chooses the line `Standard` of `WMC` on the board of `Informatik`
- **THEN** the heading names `WMC`, `Standard` and its owners, the row of `WMC` shows the blocks where `Standard` places them, and every other row shows the school's standard

#### Scenario: Another programme

- **WHEN** the teacher changes to `Elektronik`
- **THEN** the board shows the subjects of `Elektronik` and none of `Informatik` that `Elektronik` does not hold

#### Scenario: A subject without blocks

- **WHEN** `GGP` holds legal competences and no block
- **THEN** its row is shown with empty cells

#### Scenario: A block outside the table of lessons

- **WHEN** the block `Git` of `SYP` stands in grade 1 and the programme names no lessons of `SYP` in grade 1
- **THEN** the brick stands in `1 WS` of `SYP` and says that the grade is outside the table of lessons

#### Scenario: A phone

- **WHEN** the page is opened on a screen 390 pixels wide
- **THEN** the board scrolls sideways with the subject column in place, and the sheet stands below the board

#### Scenario: The standard for the new classes

- **WHEN** `Informatik` holds a table from 2028 on, `WMC` a regulation from 2029 on, and a teacher opens the school's standard
- **THEN** the page offers the starting years up to 2027, 2028, and from 2029 on, and each shows its table and its legal competences over the same blocks

#### Scenario: Two classes, two tables

- **WHEN** in 2031/32 a teacher opens the boards of `4AHIF`, started in 2028, and of `5AHIF`, started in 2027
- **THEN** `4AHIF` shows the subjects and lessons of the table from 2028 on and `5AHIF` those of the first
