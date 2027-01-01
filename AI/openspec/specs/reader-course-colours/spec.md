# reader-course-colours Specification

## Purpose
Lets a reader see at a glance which course leads them: every subject has one colour family, and the course's row, the tabs of its material and the pages read under it carry that family.

## Requirements

### Requirement: A subject has one colour family, given automatically

Every subject of a course SHALL have one of the theme's six colour families: orange, blue, green, violet, pink and teal. The family SHALL belong to the subject's name, compared without regard to case and to spaces around it, and SHALL be the same in every class, in every school year and for every reader. A subject SHALL keep its family once it has one, also after its last course is deleted. A subject the instance names with a family of preference SHALL get that family: `WMC` orange, `POS` and `POSE` blue. Every other subject SHALL get the family that the fewest subjects have, and among several such the first in the order above. There SHALL be no setting, page or tool that changes a subject's family.

#### Scenario: The same subject in two classes and two years

- **WHEN** `WMC` is taught in `3AHIF` and `4AHIF` this year and in `4AHIF` of the next school year
- **THEN** all three courses are orange

#### Scenario: A seventh subject

- **WHEN** six subjects have the six families and a course of the subject `NVS` is created
- **THEN** `NVS` gets orange, the first family in the order, and every other subject keeps its family

#### Scenario: Written differently

- **WHEN** one class has a course `wmc ` and another a course `WMC`
- **THEN** both are orange

#### Scenario: No way to change it

- **WHEN** a teacher or an admin looks for a way to give a subject another colour
- **THEN** no page, setting or tool offers one

### Requirement: The course's row and sign carry the colour of the course

The row of the course in the sidebar (`reader-lesson-guide`) and the course's sign in the line below the top bar SHALL stand on the strong colour of the chosen course's family, with text of a contrast of at least 4.5:1, in the light and in the dark scheme. They SHALL always show the course's subject and class with the colour. Choosing another course SHALL change both without a reload.

#### Scenario: Two courses

- **WHEN** a student with `WMC` (orange) and `POS` (blue) of `4AHIF` chooses `POS`
- **THEN** the row of the course and the sign in the line below the top bar turn blue and read `POS` and `4AHIF`

### Requirement: The tabs and the material view carry tones of the family

A family SHALL have eight tones, in turn a dark tone with white text and a light tone with dark text. The tab with the number n SHALL stand on the n-th tone of the chosen course's family, the ninth tab on the first again, and the material view of a tab SHALL be tinted in its tab's tone (`reader-topic-tabs`). The tab without a number SHALL keep the theme's neutral accent. Text on a tone, and text and the kinds of pages on a tinted ground, SHALL have a contrast of at least 4.5:1 in the light and in the dark scheme. Two tones of one family SHALL be told apart side by side, and no tone SHALL be mistaken for the colour of a kind (`page-navigation`).

#### Scenario: The first three tabs of WMC

- **WHEN** the material of `WMC` has three tabs
- **THEN** tab `1` is a dark orange with white text, tab `2` a light one with dark text and tab `3` a dark one with white text, and no two look alike

#### Scenario: A light tone in the dark scheme

- **WHEN** a reader in the dark scheme opens tab `2`, a light tone
- **THEN** the names, the dates and the kinds in the view have a contrast of at least 4.5:1 to its ground

#### Scenario: Ten tabs

- **WHEN** a course's material has ten tabs
- **THEN** tab `9` has the tone of tab `1` and tab `10` that of tab `2`, each with its own number

### Requirement: A page takes its colour from the chosen course

While a course with material (`reader-topic-tabs`) is chosen, a corpus page SHALL use for its accents the tone of the tab that lists it, and the strong colour of the course's family when no tab lists it, instead of the colour of its folder. Where an accent is text on the page's ground or on the top bar (the page's number, the name of the open page), it SHALL have a contrast of at least 4.5:1 to that ground in both schemes, by a darker or lighter tone of the same family where the tone itself does not reach it. The number from the page's file name SHALL stay as it is (`page-navigation`).

#### Scenario: A page of tab 2 in folder 04

- **WHEN** a student led by `WMC` opens `(02) In Depth (PRES)` of the folder `(04) JPA`, which tab `2` lists
- **THEN** the page's accents have the second tone of orange, and its number still reads `4.02`

#### Scenario: A page no tab lists

- **WHEN** that student opens `contacts/Tools.md`, which no lesson names
- **THEN** the page's accents have the strong orange of `WMC`

#### Scenario: The page's number on a light tone

- **WHEN** a page of a light tone is open in the light scheme
- **THEN** its number and its name in the top bar are written in a darker orange with a contrast of at least 4.5:1 to their ground

### Requirement: The tree's folders are neutral while a course with material is chosen

While a course with material is chosen, the heads of the numbered folders in the navigation tree SHALL show their position on the theme's neutral accent and no colour of their own. Changing to a course without material SHALL give them their colours back without a reload.

#### Scenario: No violet beside orange

- **WHEN** a student led by `WMC` looks at the tree with the folders `(01)` to `(08)` of `TOPICS/WMC 4`
- **THEN** every folder head shows its position on the neutral accent

### Requirement: Without material only the course's row is coloured

For a reader whose chosen course has no material (no curriculum, or none of its pages taught or planned), the row of the course and the course's sign SHALL carry the course's colour, and the folders, the thumb index and the pages SHALL keep the colours of the folders (`reader-themes`). A reader without a course, an anonymous reader and a reader on an instance without the exam module SHALL see no colour of a course.

#### Scenario: A course without a curriculum

- **WHEN** a student's only course `POS` has a lesson log written by hand and no curriculum
- **THEN** the row of the course is blue, and the thumb index and the open page have the colours of their folders

#### Scenario: An anonymous reader

- **WHEN** an anonymous reader opens a page in `TOPICS/WMC 4/(04) JPA`
- **THEN** the page and the folders have the folders' colours, and nothing on the page is asked about a course

### Requirement: The colours are right when the page is first shown

A page SHALL be shown in the family of the chosen course from the first paint: the row of the course on its colour, and the page's accents in a colour of that family. Neither the colour of the page's folder nor that of another course SHALL show first. A failure of the module SHALL leave the reader with the folders' colours and a readable page.

#### Scenario: Loading a page of the material

- **WHEN** a student led by `WMC` loads a page of the violet folder `(03)` that tab `2` lists
- **THEN** the page is never shown with a violet accent

#### Scenario: The module fails

- **WHEN** the reader's courses cannot be read while a page is rendered
- **THEN** the page is shown with the colour of its folder and without a row of a course

### Requirement: A curriculum has the colour family of the subject of its name

A curriculum (`curriculum`) SHALL have the colour family that a subject of its name has or would get, by the rule of "A subject has one colour family, given automatically": a course's subject and a curriculum of the same name SHALL share one family, and a curriculum whose name no course carries SHALL get and keep a family as a new subject does. The tile of a subject on the board (`class-curriculum`) and its bricks SHALL carry that family: the tile on the family's strong colour with text of a contrast of at least 4.5:1, the bricks on a tint of it with text of a contrast of at least 4.5:1, in the light and in the dark scheme. Because a programme holds more subjects than there are families, two rows of one family SHALL be told apart by the name on the tile, and nothing on the board SHALL be told by the family alone.

#### Scenario: WMC

- **WHEN** the courses of the subject `WMC` are orange
- **THEN** the tile and the bricks of the curriculum `WMC` are orange on the board

#### Scenario: A curriculum no course uses

- **WHEN** the curriculum `GGP` is created and no course of a subject `GGP` exists
- **THEN** `GGP` gets the family the fewest subjects have, and a course of the subject `GGP` created later has the same

#### Scenario: Thirteen subjects

- **WHEN** a programme holds thirteen subjects
- **THEN** some rows share a family, and each row's tile carries its curriculum's name
