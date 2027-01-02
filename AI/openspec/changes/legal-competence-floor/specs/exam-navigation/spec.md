## MODIFIED Requirements

### Requirement: The bar opens lists of further pages

After its tabs, the bar SHALL carry two entries that open a list, drawn like the tabs and opened, moved through and closed by mouse and keyboard as the bar's positions are:

- **Planning** (German *Planung*) SHALL list **Curriculum**, **Lesson plan**, **Lesson log**, **Curriculum board** and **Coverage**. With a course chosen that uses a curriculum, Curriculum SHALL open that curriculum, and Lesson log SHALL open the course's lesson log. Lesson plan SHALL open the lesson plan the course chose (`lesson-forecast`), and SHALL be left out while the course chose none. The curriculum's page then lists the curriculum's lesson plans. With a course chosen that uses no curriculum, Curriculum SHALL open the list of curricula, Lesson plan SHALL be left out, and Lesson log SHALL open the course's lesson log. Without a course chosen, the list SHALL hold Curriculum, opening the list of curricula, Curriculum board and Coverage alone. Lesson log SHALL be left out without configured periods, as the course's plan is. Curriculum board (German *Lehrplan-Tafel*) SHALL open the board of the chosen class (`class-curriculum`) where that class has a study programme, and otherwise the school's standard of the first programme; it SHALL be left out while the school has no programme (`study-programmes`). Coverage (German *Abdeckung*) SHALL open the page that lists what is below the floor (`legal-competence-floor`) for the programme of the chosen class where that class has a study programme, and otherwise for the first programme; it SHALL be left out while the school has no programme.
- **Misc** (German *Allfälliges*) SHALL list **Seating plan** while a class is chosen, which opens the class's plan as a popup (`seating-plan`); **Calendar**, which opens the calendar of the chosen school year; and **Photos** for a session that may import photos, which opens the photo import. An entry that does not apply SHALL be left out. A list without entries SHALL NOT be shown.

The entry whose page is being shown SHALL be marked, and so SHALL the list entry that holds it. The bar's line on a phone SHALL name that page, such as "Lesson plan". Every entry SHALL keep what is chosen in the bar. The photo import SHALL follow the bar as the question pool does: a choice made in the bar while it is shown SHALL keep that page open, with the bar showing the new choice, until the teacher chooses an overview in the path or another tab. The module's start page SHALL NOT carry a separate line of links to the module's pages.

#### Scenario: Planning with a course

- **WHEN** a teacher with `WMC` of `4BHIF` chosen, which uses the curriculum `WMC 4` and chose its lesson plan `WMC 4 – Maier`, opens Planning and chooses Lesson plan
- **THEN** the lesson plan `WMC 4 – Maier` opens, not another lesson plan of `WMC 4`, the bar still shows `4BHIF` and `WMC`, and Planning is marked

#### Scenario: A course without a lesson plan

- **WHEN** a teacher with `WMC` of `4AHIF` chosen, which uses `WMC 4` but chose no lesson plan, opens Planning
- **THEN** the list holds Curriculum and Lesson log, and Curriculum opens `WMC 4` with its list of lesson plans

#### Scenario: Planning without a course

- **WHEN** a teacher with only `2026/27` chosen opens Planning
- **THEN** the list holds Curriculum, which opens the list of curricula, and neither Curriculum board nor Coverage while the school has no programme

#### Scenario: By keyboard

- **WHEN** a teacher focuses Misc, presses Enter, moves down with the arrow keys and presses Enter on Seating plan
- **THEN** the class's seating plan opens as a popup, and Esc closes the list without choosing

#### Scenario: Choosing a class on the photo import

- **WHEN** an admin on the photo import chooses `4BHIF` in the bar
- **THEN** the photo import stays open, its path shows `4BHIF`, and Misc is marked

#### Scenario: A teacher who may not import photos

- **WHEN** a teacher without the right to import photos and with no class chosen opens Misc
- **THEN** the list holds Calendar alone

#### Scenario: The start page

- **WHEN** a teacher opens `/exam/`
- **THEN** the page has no line of links to the scale or the pool; they are reached through the bar and a course's page

#### Scenario: The board from the bar

- **WHEN** a teacher with `5CHIF` chosen, a class of the programme `Informatik`, opens Planning and chooses Curriculum board
- **THEN** the board of `5CHIF` opens and Planning is marked

#### Scenario: The board without a class

- **WHEN** a teacher with no class chosen opens Planning and chooses Curriculum board
- **THEN** the school's standard of the first programme opens

#### Scenario: Coverage from the bar

- **WHEN** a teacher with `5CHIF` chosen, a class of the programme `Informatik`, opens Planning and chooses Coverage
- **THEN** Coverage of `Informatik` opens, the bar still shows `5CHIF`, and Planning is marked

#### Scenario: Coverage without a class

- **WHEN** a teacher with no class chosen opens Planning and chooses Coverage
- **THEN** Coverage of the first programme opens
