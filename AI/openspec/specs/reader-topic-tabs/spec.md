# reader-topic-tabs Specification

## Purpose
Leads a reader through the material of one of their courses by topic: the tabs at the sidebar's edge are the blocks of the course's curriculum, and a tab opens the pages of its block that the course has taught or plans to teach, in the order of teaching.

## Requirements

### Requirement: The tabs are the blocks of the chosen course's curriculum

For a reader whose chosen course (`reader-lesson-guide`) uses a curriculum, the sidebar SHALL show at its outer edge one tab for each block of that curriculum that holds a page of the course's material, in the curriculum's order: first semester before second, then the order of the blocks. The material of a course SHALL be the pages its students' lesson log shows: the pages its entries name and the pages of its lesson plan that show through (`lesson-forecast`). The tabs SHALL be numbered from 1 without gaps, whatever the place of their blocks in the curriculum. A tab SHALL show its number and a short form of its block's title on the tone its number has in the family of the course's subject (`reader-course-colours`), and the full title SHALL be its name for assistive technology and its tooltip. These tabs SHALL stand in place of the numbered folders (`page-navigation`).

A page SHALL belong to the block of the curriculum item its entry was taken from. An entry that was written by hand, or taken from an item that is not of the course's curriculum, SHALL belong to the first block of the course's curriculum that holds its page, and to no block when none does.

#### Scenario: Pages from the first and the third block

- **WHEN** the lesson log of `WMC` of `4AHIF` names pages of the blocks `Web` and `JPA` of `WMC 4`, the first and the third of its first semester, and none of the second
- **THEN** the sidebar shows the tabs `1` for `Web` and `2` for `JPA`, and no tab for the second block

#### Scenario: A block is no folder

- **WHEN** the block `Web` holds pages of `TOPICS/WMC 4/(01) Web` and of `TOPICS/POSE 3/(07) HTTP`, and the lesson log names one of each
- **THEN** both pages stand under the tab of `Web`

#### Scenario: The same page in two blocks

- **WHEN** `(01) Basics (PRES)` is an item of the blocks `Web` and `Repetition`, and the lesson log's entry was taken from the item of `Repetition`
- **THEN** the page stands under the tab of `Repetition`

#### Scenario: A page that only the lesson plan names

- **WHEN** no entry of the lesson log names a page of the block `Kubernetes`, and the lesson plan shows `(01) Kubernetes (PRES)` through in a lesson of January
- **THEN** `Kubernetes` has a tab

#### Scenario: The same tab number in two courses

- **WHEN** a student changes from `WMC` (orange) to `POS` (blue), both with a tab `1`
- **THEN** tab `1` is the first tone of orange under `WMC` and the first tone of blue under `POS`

### Requirement: Material outside every block has a last tab without a number

Pages of the course's material that belong to no block SHALL stand under one further tab after the numbered ones, without a number, with a name that says it holds further material, on the theme's neutral accent. Without such pages there SHALL be no such tab.

#### Scenario: A page entered by hand

- **WHEN** the teacher writes `contacts/Tools.md` into a lesson by hand and no block of `WMC 4` holds it
- **THEN** the last tab has no number and holds `Tools`

#### Scenario: Everything is in a block

- **WHEN** every page of the course's material belongs to a block
- **THEN** every tab has a number

### Requirement: A tab opens the material view over the tree

A click on a tab SHALL open the material view of its block, which lies over the navigation tree in the sidebar and is tinted in the tab's colour, and SHALL set the tab apart by more than its colour and say to assistive technology that it is open. A click on the open tab SHALL close the view and show the tree; a click on another tab SHALL show that tab's block. Escape with the focus in the view SHALL close it and put the focus on its tab. The search field SHALL stand above the view and SHALL search the whole corpus; while results are shown they SHALL take the view's place. Text and the kinds of pages on the tinted ground SHALL have a contrast of at least 4.5:1 in the light and in the dark scheme. At 1024 px and below the tabs and the view SHALL stand in the drawer.

#### Scenario: Opening and closing

- **WHEN** a student clicks the tab `2` and then clicks it again
- **THEN** the first click shows the pages of `JPA` on a ground tinted in the tab's colour with the tree out of sight, and the second shows the tree

#### Scenario: Another tab

- **WHEN** the view of `JPA` is open and the student clicks the tab `1`
- **THEN** the view shows the pages of `Web` in the colour of tab `1`

#### Scenario: Searching with the view open

- **WHEN** the student types `Panache` into the search field while the view is open
- **THEN** the results name pages of the whole corpus, and emptying the field shows the view again

### Requirement: The material view lists a block's pages in the order of teaching

The material view SHALL list each page of the course's material that belongs to its block once, numbered 1, 2, 3 and so on: first the pages that entries of the lesson log name, in the order of their first lesson and of the entries within it, then the pages that only the lesson plan shows through, in the order of the lessons they show through in. A page SHALL show its number in the tab, its name, its kind and the date of its first lesson; a page the reader may read SHALL be a link to it, and a page they may not read SHALL show its name without a link. A page that only the lesson plan names SHALL be marked as planned, in words and not by paleness alone. The open page SHALL be set apart. The view SHALL show nothing but pages and the headings of their weeks: no text entries, no graded work, no days off.

The number of a page in a tab SHALL NOT replace the number from its file name, which the tree, the top bar and the head of the page keep (`page-navigation`).

#### Scenario: Two taught, two planned

- **WHEN** the lesson log names `(01) Basics (PRES)` on 14.12. and `(02) In Depth (PRES)` on 17.12., and the lesson plan shows `(03) Transactions (PRES)` and `(04) Queries (PRES)` through on 11.01.
- **THEN** the view of `JPA` lists them as 1 to 4 with these dates, and the third and the fourth are marked as planned

#### Scenario: A page held in two lessons

- **WHEN** `(05) Panache (PRES)` is an entry on Monday and is continued on Thursday
- **THEN** the view lists it once, with Monday's date

#### Scenario: A page not yet opened to the class

- **WHEN** the fourth page is one the class cannot read
- **THEN** it is listed with its number, name and kind, without a link

#### Scenario: A homework in the block

- **WHEN** a lesson of the block's weeks holds the text `Repetition`, hands out a homework and names `(01) First JPA (EXE)`
- **THEN** the view lists `First JPA` for that lesson and neither the text nor the homework

### Requirement: Weeks are headings in the material view

The pages of the material view SHALL stand under headings that name the week of their first lesson: the week before the current one, the current week and the next week by a word, every other week by its number. A week without a page of the block SHALL have no heading. The view SHALL open scrolled to the open page when it lists it, and otherwise to the current week or, without pages in it, to the first week after it that has pages.

#### Scenario: Three weeks of a block

- **WHEN** the block's pages lie in the week before the current one, in the current week and in calendar week 3
- **THEN** the headings read "Last week", "This week" and "Week 3" in the reader's language

#### Scenario: A long block

- **WHEN** a block lists thirty pages since September and the reader opens its tab in December on a page of none of them
- **THEN** the view is scrolled to the current week's heading

### Requirement: The material view follows the clock and never tells what is held

A page of the material view SHALL be marked for today, with a word as well as a colour, when one of the lessons that name it runs now or is the next lesson of today, and SHALL be shown as over when every lesson that names it is over, by the school's clock, as the students' lesson log does. The view SHALL follow the clock while the page stays open. It SHALL NOT show whether an entry is marked as held, to any reader.

#### Scenario: Continued on Thursday

- **WHEN** `(05) Panache (PRES)` was begun on Monday and is continued on Thursday, and it is Tuesday
- **THEN** the page is not shown as over

#### Scenario: A lesson that ends while the page is open

- **WHEN** today's lesson, the only one that names a page, ends while a student has the reader open
- **THEN** the page is shown as over without a reload and no longer carries the word for today

### Requirement: The tab of the current lesson is marked

The tab that holds a page of the lesson that runs now or, when none runs, of the next lesson that names a page of the material SHALL carry a mark that does not depend on colour alone and SHALL say so in its name for assistive technology. When that lesson names pages of several tabs, the tab of its first page SHALL carry the mark.

#### Scenario: Next week continues with JPA

- **WHEN** the next lesson with a page names `(03) Transactions (PRES)` of the block `JPA`
- **THEN** the tab of `JPA` carries the mark, and the other tabs do not

### Requirement: Whether the view is open is remembered, and it starts open

Whether the material view is open SHALL be remembered with the reader's other preferences; which tab was open SHALL NOT be. A reader who has never closed it SHALL find it open. A reader who had chosen the tree before this view existed SHALL find it closed. When a page is shown with the view open, it SHALL show the tab that lists the open page, and otherwise the tab that carries the mark of the current lesson, and otherwise the first tab. The sidebar SHALL be right when the page is first shown: neither the tree nor the numbered folders SHALL show first where the view and the tabs follow.

#### Scenario: A student's first page

- **WHEN** a student whose course has material opens `index.md` for the first time
- **THEN** the material view is open on the tab that carries the mark of the current lesson

#### Scenario: Closed stays closed

- **WHEN** that student closes the view and opens another page, also after signing in again
- **THEN** the sidebar shows the tree and the tabs, and no tab is open

#### Scenario: A page of another tab

- **WHEN** the view is open and the student opens, from the search, a page that tab `1` lists while tab `2` carries the mark
- **THEN** the view shows tab `1` with that page set apart

### Requirement: A page of the material leads into its tab

While the material view is closed and the open page belongs to the course's material, one line above the tree SHALL name the page's tab by number and title, the page's number in the tab and the date of its first lesson. Choosing the line SHALL open that tab with the page set apart and in view. A page that is not of the material SHALL have no such line.

#### Scenario: From the tree into the material

- **WHEN** a student with the view closed opens `(02) In Depth (PRES)`, the second page of tab `2` `JPA`, first taught on 17.12.
- **THEN** a line above the tree names `2 JPA`, the page's number 2 and 17.12., and choosing it opens the view of `JPA` with that page set apart

#### Scenario: A page outside the material

- **WHEN** the student opens `contacts/Tools.md`, which no lesson names
- **THEN** there is no such line

### Requirement: The tree sets apart the pages of the material

The navigation tree SHALL show every page the reader may see, as it does without a course, and SHALL set apart, by more than colour, each page of the chosen course's material: the pages of the lesson log and those of the lesson plan alike. Changing the course SHALL change what is set apart.

#### Scenario: Taught and planned look alike

- **WHEN** `(02) In Depth (PRES)` was taught last week and `(04) Queries (PRES)` shows through from the lesson plan for January
- **THEN** both rows of the tree are set apart in the same way, and `(09) Caching (TECH)`, which neither names, is not

### Requirement: Without material the sidebar is the tree with its folders

A reader without a course, a reader whose chosen course uses no curriculum, and a reader on an instance without the exam module SHALL see the navigation tree with the numbered folders at its edge (`page-navigation`), no tab of a block, no material view and no line above the tree. A course whose curriculum is chosen and whose material is empty SHALL be shown the same way. A failure of the module while the tabs are filled SHALL leave the reader with the tree and the numbered folders and SHALL NOT keep the page from being shown.

#### Scenario: A course without a curriculum

- **WHEN** a student's only course has a lesson log written by hand and no curriculum
- **THEN** the sidebar shows the tree with the numbered folders, and the page's line below the top bar and its pages before and after still follow the lesson log (`reader-lesson-guide`)

#### Scenario: The module fails

- **WHEN** the request that fills the tabs fails
- **THEN** the sidebar shows the tree with the numbered folders, and the page is readable

#### Scenario: An anonymous reader

- **WHEN** an anonymous reader opens a page in `TOPICS/WMC 4/(04) JPA`
- **THEN** the sidebar shows the tree and the numbered folders `01` to `08`, and no request for a course's material is made
