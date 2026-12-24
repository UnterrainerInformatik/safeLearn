# page-navigation Specification

## Purpose

Defines the sidebar of the page view: that its Content list reflects only the page it is drawn on and the reader it is drawn for, that each folder of the navigation tree opens and closes on its own and the folders leading to the open page are shown open, how the tree shows a folder's pages as units with their kinds, that the Content list stands at the right of the text, that the top bar stays on one line, and that the ☰ button shows and hides it at every viewport width.

## Requirements

### Requirement: The Content list shows the headings of the page it is drawn on

The page view's **Content** list SHALL list the headings of the page it is drawn on and of no other page. It SHALL be built from the same rendering of that page the reader receives, so it SHALL NOT list a heading the reader's rendering omitted. Pages rendered for other readers, before or at the same time, SHALL NOT affect it. A page of the page view that carries no rendered corpus content (the administration pages and the exam module's pages) SHALL show no Content section at all. Each entry SHALL lead to its heading by the heading's stable anchor (`note-anchors`), so an entry's address is the same address a wiki link to that heading uses.

#### Scenario: A module page after a corpus page

- **WHEN** a teacher reads a corpus page with headings and then opens the gradebook
- **THEN** the gradebook has no Content list
- **AND** none of the corpus page's headings appear in it

#### Scenario: An administration page after another reader's page

- **WHEN** one reader opens a corpus page and a teacher then opens `/admin/attachments`
- **THEN** the teacher's sidebar shows none of that corpus page's headings

#### Scenario: Two readers render different pages at the same time

- **WHEN** two readers request two different corpus pages concurrently
- **THEN** each reader's Content list holds exactly the headings of the page that reader receives

#### Scenario: A heading the reader may not see

- **WHEN** a corpus page holds a section restricted to teachers and a student opens it
- **THEN** the student's Content list does not list that section's heading

#### Scenario: An entry and a wiki link agree

- **WHEN** a page has a heading `## Branches` and another page links `[[Note#Branches]]` to it
- **THEN** the Content list entry and the link both address the anchor `branches`

### Requirement: The ☰ button shows and hides the sidebar at every width

The ☰ button SHALL toggle the sidebar at every viewport width, and a single click SHALL always change what is visible. Above 1024 px the sidebar SHALL be shown when a page opens, except on a teacher page of the exam module (`exam-navigation`), where it SHALL be folded when the page opens. A click SHALL fold a shown sidebar away and the content SHALL take the freed width, and a further click SHALL bring it back. At 1024 px and below the sidebar SHALL be hidden when a page opens, and the button SHALL open it as a drawer from the left edge over the whole height of the viewport, with the rest of the page dimmed behind it. The drawer SHALL close by the button, by a tap or click on the dimmed page, by the Escape key and by following one of its links; while it is open the page behind it SHALL NOT scroll and SHALL NOT take the focus. The folded or shown state SHALL NOT be carried to the next page load.

#### Scenario: Folding on a wide module page

- **WHEN** a teacher opens the gradebook at 1600 px
- **THEN** the sidebar is not visible and the gradebook's table starts at the page's left margin

#### Scenario: Bringing it back on a module page

- **WHEN** the teacher on the gradebook at 1600 px clicks ☰ once
- **THEN** the sidebar is shown and the content moves beside it

#### Scenario: Folding on a reading page

- **WHEN** a reader on a corpus page at 1600 px clicks ☰ once
- **THEN** the sidebar is no longer visible and the reading column keeps its width, centred on the page

#### Scenario: Bringing it back

- **WHEN** the reader clicks ☰ a second time
- **THEN** the sidebar is shown again and the content returns to its place beside it

#### Scenario: A narrow viewport is unchanged

- **WHEN** a reader opens a page at 390 px and taps ☰
- **THEN** the sidebar lies over the page from the left edge, the page beside it is dimmed, and a second tap on ☰ closes it

#### Scenario: A tap beside the drawer

- **WHEN** a reader with the drawer open at 820 px taps the dimmed page
- **THEN** the drawer is closed, the page is no longer dimmed, and the tap followed no link

#### Scenario: The next page

- **WHEN** a reader who folded the sidebar at 1600 px follows a link to a corpus page
- **THEN** that page opens with the sidebar shown

### Requirement: Each folder of the navigation tree opens on its own

Every folder in the sidebar's navigation tree SHALL be identified by its full path from the corpus root. Clicking a folder's name SHALL open or close that folder and turn that folder's chevron, and SHALL NOT open, close or turn any other folder or chevron — in particular not another folder carrying the same name, at the same depth or any other. When a page is opened, the folders on the path to that page SHALL be shown open, and no folder outside that path SHALL be opened because its name equals one on the path.

#### Scenario: Opening one of two namesake subfolders

- **WHEN** the corpus holds `a/shared/` and `b/shared/`, each with a file, and the reader opens `b` and then clicks `shared` inside it
- **THEN** the file in `b/shared/` becomes visible, and `a/shared/` stays as it was

#### Scenario: Closing it again

- **WHEN** the reader clicks `shared` inside `b` a second time
- **THEN** `b/shared/` closes, and `a/shared/` is still unchanged

#### Scenario: A page inside the second namesake

- **WHEN** the reader opens a page inside `b/shared/`
- **THEN** the tree shows `b` and `b/shared/` open with the page highlighted, and neither `a` nor `a/shared/` is open

#### Scenario: Folders with unique names are unchanged

- **WHEN** the reader clicks a folder whose name occurs nowhere else in the tree
- **THEN** it opens and closes exactly as before

### Requirement: The navigation tree is reachable to its end

An open folder of the navigation tree SHALL show all of its content, whatever its length and however many folders inside it are open; nothing in it SHALL be cut off. The tree SHALL be scrollable to its last entry with one vertical scrollbar of its own, and the handle the sidebar is resized by SHALL stay in place, over the sidebar's full height, while the tree scrolls.

#### Scenario: A tree much longer than the window

- **WHEN** the reader opens folders whose entries together are several times as high as the window and scrolls the tree to its end
- **THEN** the last entry is visible and can be clicked
- **AND** the resize handle still spans the sidebar's full height

### Requirement: The tree shows one row per unit, with its kinds as links

The navigation tree SHALL show the pages of a folder as one row per unit (`material-names`). A row SHALL show the unit's position as written, if it has one, and its name, as a link to the unit's main page. A unit whose pages have kinds SHALL show each kind at the right of the row, in the order of kinds, as a link to that kind's page. A unit of one page without a kind SHALL show no kind. Only pages the reader may see SHALL count for a row. The page that is open SHALL be marked on its kind link, and on the row's name when it is the unit's main page. Pointing at the row's name or at the kind of its main page SHALL mark both, since they are the same link.

#### Scenario: A deck and its exercise

- **WHEN** a folder holds `(04) State Hoisting (PRES).md` and `(04) State Hoisting (EXE).md` and the reader opens the folder
- **THEN** one row shows `04`, `State Hoisting` and the links `PRES` and `EXE`
- **AND** the name and `PRES` open the deck, and `EXE` opens the exercise

#### Scenario: A page without position and kind

- **WHEN** a folder holds `Change Log.md`
- **THEN** its row shows the link `Change Log` and nothing else

#### Scenario: A kind the reader may not see

- **WHEN** a unit has a PRES page and an MTST page, and the MTST page is for teachers only
- **THEN** a student's row shows `PRES` only, and a teacher's row shows `PRES` and `MTST`

#### Scenario: The open page

- **WHEN** the reader opens the exercise of that unit
- **THEN** `EXE` is marked in the row, and the row's name is not

#### Scenario: Pointing at the name

- **WHEN** the reader points at the name of a row with `PRES` and `MTST`, or at its `PRES`
- **THEN** the name and `PRES` are both marked, and `MTST` is not
- **AND** pointing at `MTST` marks `MTST` only

### Requirement: A kind has the colour of what it is for

The navigation tree SHALL show `TECH` in dark green, `PRES` in light green, the kinds a student works through (`EXE`, `ROUT`) in yellow and every other kind in red, the same on a light and on a dark page. The text of a kind SHALL have a contrast of at least 4.5:1 to its colour.

#### Scenario: Four colours

- **WHEN** a unit has the kinds `PRES`, `TECH`, `EXE` and `HW`
- **THEN** they are light green, dark green, yellow and red

### Requirement: The top bar shows the way to the page

The top bar SHALL show the path to the page as a breadcrumb: Home, a link to the start page, then what lies between, then the page's name, marked as the current page. For a page of the corpus the parts between are its folders, each without its position (`material-names`), and the page's name is without its position and with its kind. Choosing a folder SHALL show that folder's row in the navigation tree, bringing the sidebar in where it is folded away. For a page of the exam module the part between SHALL be a link to the page it is reached from: a student's pages lead back to `/exam/my`, a teacher's to the module's start page. At 700 px and below only the last such link, as a way back, or else Home, and the page's name SHALL be shown. Home SHALL stand in this path only, not in the sidebar as well. While a test is written or previewed only the page's name SHALL be shown.

#### Scenario: A page in a folder

- **WHEN** a reader opens `demo/(02) Security/(01) Keycloak (PRES).md`
- **THEN** the top bar shows Home, `demo`, `Security` and `Keycloak (PRES)`, and choosing `Security` shows that folder's row in the navigation tree

#### Scenario: A student's lesson log

- **WHEN** a student opens the lesson log of a course
- **THEN** the top bar shows Home, a link to their overview and the page's name, on a phone the link as a way back beside the name

### Requirement: The top bar stays on one line

The top bar SHALL stay on one line at every width, with every one of its buttons inside it. A name that does not fit SHALL end in an ellipsis, the parts of the path before it giving way first, and the whole path, as written, SHALL be readable as the path's tooltip. At 700 px and below, the student/teacher switch SHALL stand in the settings menu instead of the top bar.

#### Scenario: A long path on a phone

- **WHEN** a teacher opens a page with a long folder path and a long file name at 390 px
- **THEN** every button of the top bar can be clicked, and the name ends in an ellipsis

#### Scenario: The switch on a phone

- **WHEN** that teacher opens the settings menu
- **THEN** it holds the student/teacher switch, and the top bar does not

### Requirement: The tree opens at the page that is open

When a page loads, the navigation tree SHALL be scrolled so that the row of the open page is in view. Where the sidebar is an overlay, this SHALL hold when it is opened. A tree whose open page is in view without scrolling SHALL stay at its top.

#### Scenario: A page far down in a long folder

- **WHEN** a reader opens a page whose row lies below the visible part of the tree
- **THEN** the tree is scrolled to that row

### Requirement: A folder shows its name without its position, and the number of its pages

A folder of the navigation tree SHALL show its name without its position. At the right of its row it SHALL show the number of pages inside it, at any depth, that the reader may see.

#### Scenario: A folder with a position

- **WHEN** the corpus holds the folder `(02) JPA` with 25 pages
- **THEN** the tree shows `JPA` and, at the right, `25`

#### Scenario: Pages in subfolders

- **WHEN** `WMC 4` holds no page of its own and eight subfolders with 99 pages together
- **THEN** its row shows `99`

#### Scenario: A student

- **WHEN** 5 of the 25 pages are for teachers only
- **THEN** a student's tree shows `20` for that folder

### Requirement: A long name wraps below its own text

A name in the navigation tree that does not fit its row SHALL continue on the next line, starting where the name starts. It SHALL NOT be cut off, and the kinds of the row SHALL stay at the right.

#### Scenario: A long name in a narrow sidebar

- **WHEN** a row's name is `Podman - Containers, Compose and Podman Desktop` and the sidebar is 250 px wide
- **THEN** the whole name is readable on several lines that start below the name's first letter
- **AND** no line of it starts further left than the row's position

### Requirement: The tree names the folder being read

While the navigation tree is scrolled so that the head of the folder holding its topmost visible entry is out of view, one line at the top of the tree SHALL name that folder and its parent folder, without positions. A click on the line SHALL bring the folder's head into view. The line SHALL NOT be shown while that head is visible.

#### Scenario: Deep in a long folder

- **WHEN** the reader has opened `TOPICS`, `WMC 4` and `JPA` and scrolled until the row `JPA` is out of view
- **THEN** the line at the top reads `WMC 4 › JPA`

#### Scenario: Back to the head

- **WHEN** the reader clicks that line
- **THEN** the tree scrolls so that the row `JPA` is visible, and the line disappears

### Requirement: Kind links can be hit with a finger

On a device whose pointer is coarse, every kind link of the navigation tree SHALL offer an area of at least 40 px by 32 px.

#### Scenario: A phone

- **WHEN** a reader opens the sidebar on a phone and a row shows `PRES` and `EXE`
- **THEN** each of the two can be tapped on an area of at least 40 px by 32 px, and the areas do not overlap

### Requirement: The Content list stands at the right of the text

The Content list SHALL NOT be part of the sidebar. From 1400 px on it SHALL stand in a column of its own at the right of the text, directly below the top bar, without covering the text or widening the page, and SHALL stay in view while the page scrolls. Below that width, and on a page that uses the whole width, a Content button in the top bar SHALL open and close it as a panel below the bar; choosing an entry, a click elsewhere and Escape SHALL close the panel. A list longer than the window SHALL scroll by itself. The entry of the heading being read SHALL be marked, not by colour alone, and kept in view in the list. A page without a Content list SHALL have neither the column nor the button.

Choosing an entry SHALL scroll the page to its heading, below the top bar, starting and ending slowly, in under a second whatever the way. The address SHALL name the heading, and the keyboard SHALL go on from there. The wheel, a touch, a press or a key SHALL end the scrolling where it is. For a reader whose system asks for reduced motion the page SHALL be at the heading at once.

#### Scenario: A page with headings on a wide screen

- **WHEN** a reader opens a page with headings at 1440 px
- **THEN** the Content list stands at the right of the text, and the top bar has no Content button

#### Scenario: The same page on a phone

- **WHEN** the reader opens it at 390 px and chooses the Content button and then an entry
- **THEN** the page is at that heading and the panel is closed

#### Scenario: An entry far down a long page

- **WHEN** a reader at the top of a long page chooses the last entry
- **THEN** the page scrolls there, slowly at first and at the end, stands at the heading, and the address names it

#### Scenario: The reader takes over

- **WHEN** the reader turns the wheel while the page is on its way
- **THEN** the page stops following the entry and moves as the reader scrolls

#### Scenario: Reduced motion

- **WHEN** a reader whose system asks for reduced motion chooses an entry
- **THEN** the page stands at the heading without scrolling through what lies between

### Requirement: The sidebar shows the numbered folders beside the open one as a thumb index

When the open page lies in a folder that carries a position, the sidebar SHALL show, at its outer edge, one entry for each folder with a position in that folder's parent, in the order of the positions: its position and a short form of its name, on the folder's colour (`reader-themes`). The entry of the open page's folder SHALL be set apart by more than its colour. An entry SHALL open its folder in the tree and bring its head into view. That head SHALL then look like the open page's folder's, with its position on its colour, until another entry is chosen; the open page's folder SHALL keep its own. Only folders that hold a page the reader may see SHALL have an entry, and the full name SHALL be the entry's name for assistive technology. When the open page lies in no folder with a position, the sidebar SHALL show no thumb index.

For a reader whose chosen course has material by blocks, the tabs of that material SHALL stand at the sidebar's edge in place of these entries (`reader-topic-tabs`), on every page; the tree SHALL keep the heads of its numbered folders with their positions and colours.

#### Scenario: A page of a topic

- **WHEN** a reader opens a page in `TOPICS/WMC 4/(04) JPA` and `WMC 4` holds the folders `(01) Web` to `(08) Compose` and `LLMs`
- **THEN** the thumb index shows `01` to `08`, the entry `04` is the larger one, and `LLMs` has no entry

#### Scenario: Going to another topic

- **WHEN** the reader clicks the entry `06`
- **THEN** the tree shows the folder `k8s` opened with its head in view, and the open page has not changed

#### Scenario: A folder the reader may not see into

- **WHEN** every page of `(03) Diagrams` is hidden from the reader
- **THEN** the thumb index has no entry `03`

#### Scenario: A page at the root

- **WHEN** a reader opens `index.md`
- **THEN** the sidebar shows no thumb index

#### Scenario: A chosen folder looks like the open one

- **WHEN** a page in `(01) Web` is open and the reader chooses the entry `02` of `(02) Quarkus`
- **THEN** the tree shows `Quarkus` open, its head a block in its colour with `02`, and `Web` keeps its block

#### Scenario: A student with material

- **WHEN** a student whose course `WMC` has the tabs `1` and `2` opens a page in `TOPICS/WMC 4/(04) JPA`, and then `index.md`
- **THEN** on both pages the edge shows the tabs `1` and `2` and no entry of a folder, and in the tree the head of `JPA` keeps `04` on its colour

### Requirement: A page of a numbered unit carries its number

A page whose unit has a position and whose folder has a position SHALL show the two as one number, the folder's position without leading zeros, a point and the unit's position with two digits, in the top bar and at the head of the page beside the page's kind. A page that lacks either position SHALL show no number.

#### Scenario: Unit 05 of topic 04

- **WHEN** a reader opens `TOPICS/WMC 4/(04) JPA/(05) Panache (PRES).md`
- **THEN** the top bar and the head of the page show `4.05`, and the head names the kind `PRES`

#### Scenario: A page without positions

- **WHEN** a reader opens `contacts/Tools.md`
- **THEN** no number is shown

### Requirement: Every button of the top bar has a name and the look of the others

Every button and link of the top bar SHALL have a name for assistive technology and a tooltip in the reader's language, and all of them SHALL share one look in each colour scheme. The button to the students' tests SHALL keep its own colour while a test is open for the session, and only then.

#### Scenario: The presentation button

- **WHEN** a reader moves to the presentation button with the keyboard
- **THEN** it is announced by a name that says it opens the page as a presentation

#### Scenario: No test open

- **WHEN** a student for whom no test is open opens a corpus page
- **THEN** the tests button looks like the other buttons of the top bar

### Requirement: A page offers the page before and the page after

Every corpus page SHALL offer, at its end, the page before and the page after it, each with its number where it has one, its name and its kind. For a page that the chosen course's plan names, these SHALL follow the plan (`reader-lesson-guide`). For every other page they SHALL be its neighbours among the pages of its folder that the reader may see, in the order the navigation tree shows them, and the offer SHALL name the folder; the first page of a folder SHALL offer no page before and the last no page after. At 640 px and below the two SHALL stand one below the other.

#### Scenario: A page in the middle of a folder

- **WHEN** an anonymous reader opens `(04) Queries (PRES)` in `(04) JPA`, whose tree row before it is `(03) Transactions (PRES)` and after it `(05) Active Record vs Repository Pattern (TECH)`
- **THEN** the end of the page offers these two, and says they follow the folder `JPA`

#### Scenario: A neighbour the reader may not see

- **WHEN** the page after it in the folder is hidden from the reader
- **THEN** the offer names the next page the reader may see

#### Scenario: The last page of a folder

- **WHEN** a reader opens the last page of a folder
- **THEN** the end of the page offers a page before and none after
