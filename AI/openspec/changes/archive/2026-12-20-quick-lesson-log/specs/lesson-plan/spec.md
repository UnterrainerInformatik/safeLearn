## MODIFIED Requirements

### Requirement: The lesson log marks what is over and what runs now

The lesson log's grid SHALL show each dated lesson by the clock in one of three looks, without anybody marking it:

- a lesson whose end has passed SHALL be past: its tray green, whether its entries were marked as held or not, its bricks as they are, without a wash over them; the cell's name for assistive technology SHALL say that it is past, and no word "past" SHALL be shown on the page;
- the lesson that has started and not ended and takes place SHALL be the running one; while none runs, the next lesson that takes place SHALL be the next one. That lesson alone SHALL keep the plain tray with an orange outline, and SHALL say "Now" or "Next lesson" in words beside it; while a lesson runs, no lesson SHALL be marked as the next;
- every lesson after it that takes place SHALL be future: its tray light grey.

A held entry SHALL be told only by the ✓ on its brick, not by a colour of its own; a lesson SHALL carry no held mark. A cancelled lesson (a holiday, a day off) SHALL keep its hatching and its name, SHALL be green under it once its end has passed and grey before, and SHALL never be the running or the next lesson. The date column SHALL follow the weeks: a week's head green once the week is over, in an orange tint for the current week, grey for the weeks to come; a week that is all holidays SHALL be green across once over and grey before. No week SHALL carry the words "This week", and the page SHALL open at the current week, unless it opens at a lesson still to check off ("The lesson log opens at the lesson still to check off"). The orange outline and the chosen lesson SHALL be told apart from each other, from the green and the grey, and from the bricks' colours.

Being past SHALL NOT change what a lesson or an entry is for moving, shifting and the lesson plan's coverage: only an entry's mark as held does, for that entry (`lesson-plan`, `lesson-forecast`).

The looks SHALL follow the clock while the page stays open: when a lesson starts or ends, they SHALL change without a reload, without moving the focus and without discarding what is being typed. The students' page SHALL show the same looks, read-only and compact: no room SHALL be kept for grips, menus or note fields, and a lesson's head SHALL take room only when it says something.

Times SHALL be read in the school's time zone, as the next lesson is.

#### Scenario: Saturday

- **WHEN** a teacher opens the lesson log on Saturday 2026-12-19, and the course has lessons on Monday, periods 1, 4 and 5, none of their entries marked as held
- **THEN** the three lessons of Monday 2026-12-14 and those before them are green, the first lesson of Monday 2026-12-21 that takes place is outlined in orange and says "Next lesson", the later ones are grey, the date of 2026-12-14 is tinted orange, those before it green and those after it grey, the page opens at the row of 2026-12-14, and no row says "This week"

#### Scenario: During a lesson

- **WHEN** a teacher opens the lesson log on Monday 2026-12-14 while period 4 runs
- **THEN** the lesson of period 1 is green, that of period 4 is outlined in orange and says "Now", that of period 5 is grey, and no lesson says "Next lesson"

#### Scenario: A lesson ends while the page is open

- **WHEN** the page is open with the focus in a note's field of period 5 and period 4 ends
- **THEN** the lesson of period 4 turns green, that of period 5 is outlined in orange and says "Next lesson", and the field keeps the focus and what was typed

#### Scenario: Held and past

- **WHEN** the entry `(02) In Depth (PRES)` of Monday 2026-12-07, period 1 was marked as held
- **THEN** its cell is green like every past lesson, the brick of `In Depth` shows a ✓, and the cell has no held mark of its own

#### Scenario: Past, not held, still moves

- **WHEN** a teacher drags the lesson of Monday 2026-12-07, period 5, which is past and holds no held entry, onto that of Monday 2026-12-21, period 5
- **THEN** the move happens as for any lesson that takes place

#### Scenario: A cancelled lesson last week

- **WHEN** the lesson of Monday 2026-12-07, period 4 was cancelled by `Conference`
- **THEN** its cell names `Conference`, keeps its hatching and is green under it, and is never marked as the next lesson

#### Scenario: A student on Saturday

- **WHEN** a student opens the lesson log of their course on Saturday 2026-12-19
- **THEN** the lessons of Monday 2026-12-14 are green, the next lesson is outlined in orange, the later ones are grey, and no lesson keeps empty room for controls

## ADDED Requirements

### Requirement: The lesson log opens at the lesson still to check off

When the signed-in user teaches lessons of the course in the last 14 days, today included, that have started, take place and hold a page or text entry not marked as held, the teacher's lesson log SHALL open at the oldest of these lessons instead of the current week: its week in view and that lesson's cell chosen. Otherwise it SHALL open at the current week. A link to a given week (from "Your next lessons" or a course's next lesson) SHALL still open at that week. The students' page and the page of a closed school year SHALL open at the current week. Opening SHALL NOT mark or change anything.

#### Scenario: Last Monday not checked off

- **WHEN** `amaier` teaches `WMC` of `4BHIF` on Mondays, periods 1 and 5, marked every entry of 2026-12-07 as held, but none of Monday 2026-12-14, period 5, and opens the lesson log on Saturday 2026-12-19
- **THEN** the page opens at the week of 2026-12-14 with the lesson of period 5 chosen

#### Scenario: Everything checked off

- **WHEN** every page and text entry of `amaier`'s lessons of the last 14 days is marked as held
- **THEN** the page opens at the current week, as before

#### Scenario: Only older lessons left

- **WHEN** the only entries not held are in a lesson of 2026-11-23, more than 14 days ago
- **THEN** the page opens at the current week

#### Scenario: A colleague's lesson

- **WHEN** the lesson of Monday 2026-12-14, period 5 is taught by `bhuber` alone and holds an entry not held, and `amaier` opens the lesson log
- **THEN** that lesson does not decide where the page opens

#### Scenario: A link to a week

- **WHEN** a teacher follows the link of a tile of "Your next lessons" to the week of 2026-12-21
- **THEN** the page opens at the week of 2026-12-21
