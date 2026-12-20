## MODIFIED Requirements

### Requirement: The start page lists the teacher's own courses as cards

Below "Now and this week", the start page SHALL list, as one card each, the courses of the school year shown in the classes the session is entered in, ordered by class and subject. A card SHALL name class and subject, how many students attend, and how many tests and projects the course holds, or that it holds no test yet. It SHALL carry the links **Gradebook** and **Tests**, and with periods configured also **Lesson log**, which opens the course's lesson log (`lesson-plan`). A session acting as an admin SHALL see the cards of the classes it is entered in. When there is none, the start page SHALL say so and point to the classes of the year below.

#### Scenario: Into the gradebook in one click

- **WHEN** a teacher entered in `4AHIF`, which has `WMC` and `POS`, opens `/exam/`
- **THEN** it shows the cards `4AHIF · WMC` and `4AHIF · POS`, and Gradebook on the first opens the gradebook of `WMC 4AHIF`

#### Scenario: A course without tests

- **WHEN** `POS 4AHIF` holds no test
- **THEN** its card says that it holds no test yet and still offers Gradebook and Tests

#### Scenario: An admin entered in no class

- **WHEN** an admin entered in no class opens `/exam/`
- **THEN** the page shows no course card, says so, and the classes of the year are listed below

#### Scenario: Into the lesson log in one click

- **WHEN** periods are configured and the teacher chooses Lesson log on the card `4AHIF · WMC`
- **THEN** the lesson log of `WMC 4AHIF` opens, where "The lesson log opens at the lesson still to check off" says

#### Scenario: No lesson log without periods

- **WHEN** an instance without `SCHOOL_PERIODS` shows the cards
- **THEN** a card carries Gradebook and Tests only

## ADDED Requirements

### Requirement: The start page lets the teacher check off their past lessons

With periods configured, the module's start page SHALL show, for the current school year, a section "To check off" before "Your next lessons": the dated lessons the signed-in teacher teaches (`course-timetable`) of the last 14 days, today included, that have started, take place and hold at least one page or text entry not marked as held (`lesson-plan`), latest first. Each lesson SHALL be a tile as in "Your next lessons", with its date, period and clock times, its class and course, and its entries as the lesson log shows them — kind, link to the page, note, ✓ of a held entry, "up to" and "from" — and a link to its week in the course's lesson log.

On a tile the teacher SHALL be able to do what the lesson log offers for held entries, with the same rules and saved as it is made: mark a page or text entry as held and take the mark back, mark all the lesson's page and text entries as held at once, and "Reached up to …" on an entry, with its Undo. A task brick SHALL be shown but not offered as held. A tile whose entries became all held SHALL stay where it is, say that the lesson is checked off and keep the controls to take a mark back, until the page is loaded anew; the section SHALL then no longer list it.

The section's heading SHALL tell how many lessons are listed. When lessons older than 14 days that the teacher teaches still hold entries not held, the section SHALL say how many in one line, without listing them. When no lesson is to be checked off, the section SHALL say so in one line. The tiles SHALL flow as those of "Your next lessons" and fit a phone's width without scrolling sideways. Without periods configured, or for a teacher who has entered no lesson, the section SHALL NOT be shown.

#### Scenario: Right after the lesson

- **WHEN** `amaier` teaches `WMC` of `4BHIF` on Monday 2026-12-14, periods 1 and 5, period 1 holds `(02) In Depth (PRES)` and the text `Exercise`, none held, and opens the start page at 09:00 that day
- **THEN** "To check off" lists the lesson of period 1 with both entries, and not the lesson of period 5, which has not started

#### Scenario: Checking off an entry on the tile

- **WHEN** the teacher marks `(02) In Depth (PRES)` as held on that tile
- **THEN** its brick shows a ✓, the lesson log of `WMC 4BHIF` shows it as held, and the tile still lists the lesson because `Exercise` is not held

#### Scenario: Checking off the whole lesson

- **WHEN** the teacher chooses to mark all entries of that tile as held
- **THEN** both entries show a ✓, the tile says the lesson is checked off and stays in place, and after a reload the section no longer lists it

#### Scenario: Reached part-way from the start page

- **WHEN** the teacher chooses "Reached up to …" on `(02) In Depth (PRES)` and confirms `Chapter 4`
- **THEN** the entry is held and reads `up to: Chapter 4`, the next lesson of the course taught by the teacher holds its continuation reading `from: Chapter 4`, and the notice offers Undo

#### Scenario: Taking a mark back

- **WHEN** the teacher takes back the mark of an entry on a tile that says the lesson is checked off
- **THEN** the entry is no longer held and the tile no longer says the lesson is checked off

#### Scenario: A lesson the teacher does not teach

- **WHEN** the lesson of Monday 2026-12-14, period 5 is taught by `bhuber` alone and holds entries not held
- **THEN** `amaier`'s section does not list it

#### Scenario: Older lessons not checked off

- **WHEN** besides two lessons of the last 14 days, three lessons of November that `amaier` teaches hold entries not held
- **THEN** the section lists the two lessons, its heading tells 2, and one line says that 3 older lessons are not checked off

#### Scenario: Nothing to check off

- **WHEN** every page and text entry of the teacher's lessons of the last 14 days is held
- **THEN** the section says in one line that nothing is left to check off

#### Scenario: A cancelled lesson

- **WHEN** the lesson of Monday 2026-12-07, period 1 was cancelled and holds entries
- **THEN** the section does not list it

#### Scenario: Without periods

- **WHEN** a teacher opens the start page on an instance without `SCHOOL_PERIODS`
- **THEN** the page shows no section "To check off"
