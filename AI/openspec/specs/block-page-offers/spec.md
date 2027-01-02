# block-page-offers Specification

## Purpose
Tells the pages and online tests of a block that belong to the standard from those that are offers, lets a line and a class take offers and leave pages of the standard out, and makes only what a line uses count for a course, while the rest stays in sight and can still be placed into a lesson.

## Requirements

### Requirement: A block holds pages of the standard and offers

A page item and an online test of a block (`curriculum`) SHALL either be **part of the standard** or an **offer**. An offer SHALL be an item like any other: it SHALL stand in the block's order, SHALL carry a note, SHALL be ticked and set up as any page or online test, and SHALL be moved and removed as any item. A text item and a divider SHALL be neither: they SHALL belong to the block as they do today.

What an item is SHALL hold for the page in that block: the same page in another block SHALL be able to be the other, and the same page twice in one block SHALL be one of the two, an offer only when each of its items there is one. A block of the school's standard and an offered block (`subject-blocks`) SHALL both be able to hold offers.

Every page item and online test that exists when this capability arrives SHALL be part of the standard.

#### Scenario: A Lernstrecke beside the slides

- **WHEN** `Docker` holds seven pages, and a teacher adds `(08) Docker Lernstrecke (TECH)` to it as an offer
- **THEN** `Docker` holds eight pages in its order, seven of the standard and one offer

#### Scenario: The same page in two blocks

- **WHEN** `(02) CDI (HW)` is part of the standard in `CDI` and is added to `Repetition` as an offer
- **THEN** it is part of the standard in `CDI` and an offer in `Repetition`

#### Scenario: What was there before

- **WHEN** an instance with the curriculum `WMC` is updated
- **THEN** every page and online test of it is part of the standard, and every course is told what it was told before

### Requirement: Every teacher adds an offer and changes what an item is

Every teacher SHALL be able to add a page or an online test to a block as an offer, wherever a page or an online test is added to a block, and SHALL be able to add it as part of the standard as before. Added without a word on it, an item SHALL be part of the standard. A student SHALL be refused.

Every teacher SHALL be able to make an offer part of the standard and a page of the standard an offer, each with Undo:

- Into the standard: a line that took the offer SHALL go on using it, and every other line SHALL use it from then on.
- Out of the standard: a line that left the page out SHALL go on not using it, and every other line SHALL stop using it. The answer SHALL name the lines and the classes planned for themselves that used it until then.

Neither SHALL change the item's place, its note, its ticks or its setup, an entry of a lesson log, a gradebook column or a result. A line's stretch that has ended (`line-takeover`) SHALL go on using what it used.

An offer added on the page of a grade while that page shows a line the session may change (`curriculum-lines`, "Who may change a line") SHALL be taken by that line at once, and the page SHALL say so; shown with a class that still follows its line, or with a line the session may not change, the offer SHALL be taken by nobody.

#### Scenario: A colleague's offer

- **WHEN** a teacher who owns no line adds `(08) Docker Lernstrecke (TECH)` to `Docker` as an offer
- **THEN** no line uses it, and no course is told that it is not planned yet

#### Scenario: Added for one's own line

- **WHEN** an owner of `Maier` adds that page as an offer while the page of grade 4 shows `Maier`
- **THEN** `Maier` takes it, and `Standard` does not use it

#### Scenario: Into the standard

- **WHEN** a teacher makes the offer part of the standard, and `Maier` took it
- **THEN** `Maier` and every other line use it

#### Scenario: Out of the standard

- **WHEN** a teacher makes `(07) Compose in Depth (PRES)` of `Docker` an offer, which `Standard` and `Maier` use and `Gunter` left out
- **THEN** no line uses it, the answer names `Standard` and `Maier`, and Undo makes it part of the standard again with `Gunter` leaving it out

#### Scenario: A student

- **WHEN** a student sends any of these changes
- **THEN** it is refused

### Requirement: A line takes an offer and leaves a page out

A line SHALL **use** a page or an online test of a block when it is part of the standard there and the line does not leave it out, or when it is an offer there and the line takes it. The school's standard, and a course whose class follows no line, SHALL use what is part of the standard and nothing else.

A session that may change a line SHALL be able to let the line take an offer, give it back, leave a page or an online test of the standard out, and use it again, each with Undo. The choice SHALL belong to the line, the block and the page or online test: it SHALL hold for every class that follows the line, SHALL leave every other line as it is, SHALL stay when the item is moved within its block, removed and added to it again, and when the curriculum is written anew as a whole (`mcp-planning-tools`), and SHALL follow the item when it is moved into another block and when a moved page's path is corrected (`corpus-references`). A page the block does not hold SHALL be refused.

Taking and leaving SHALL remove nothing: not the item, not its note, not its ticks in the line, not its setup, not an entry of a lesson log, not a gradebook column and not a result. They SHALL change nothing of what a block covers in the line (`curriculum-lines`) and of what is missing (`subject-blocks`): a block SHALL cover its competences however many of its pages the line uses.

#### Scenario: Maier takes the Lernstrecke

- **WHEN** an owner of `Maier` takes the offer `(08) Docker Lernstrecke (TECH)` of `Docker`
- **THEN** every class that follows `Maier` counts it among the pages of `Docker`, and `Standard` does not

#### Scenario: Maier leaves the slides out

- **WHEN** the owner leaves `(03) Images (PRES)` of `Docker` out for `Maier`, which is ticked for `4.1.4` there
- **THEN** no class that follows `Maier` is told `Images` as not planned yet, `Standard` counts it as before, and `Docker` covers `4.1.4` in `Maier` as before

#### Scenario: Used again

- **WHEN** the owner lets `Maier` use `Images` again
- **THEN** `Images` counts for `Maier` with the ticks it had

#### Scenario: Removed and added again

- **WHEN** a teacher removes the item of `Images` from `Docker` and later adds the page to `Docker` again
- **THEN** `Maier` leaves it out as before

#### Scenario: Not the owner

- **WHEN** a teacher who neither owns `Maier` nor is an admin takes the offer for `Maier`
- **THEN** it is refused and names the owners

### Requirement: A class takes and leaves pages for itself

A session that may change a class's planning of a subject (`curriculum-lines`) SHALL be able to take an offer and to leave a page or an online test out for that class alone, with everything the requirement above says of a line. For a class that still follows a line this SHALL cut the class loose (`curriculum-lines`, "A class that is planned for itself holds a copy"), and the page SHALL say so before and after, as for every change of its own.

A copy of a line, made for a teacher or for a class, SHALL take the offers the line takes and SHALL leave out what the line leaves out. The way back to a line SHALL name, among what the class loses, the pages and online tests the class takes and leaves out otherwise than that line. In a stretch that has ended (`line-takeover`) taking and leaving SHALL be refused.

#### Scenario: One class without the deepening

- **WHEN** the teacher of `WMC` in `4BHIF`, which follows `Standard`, leaves `(06) Complex Deployment (PRES)` of `Kubernetes` out for `4BHIF`
- **THEN** `4BHIF` is planned for itself from then on and does not count that page, and `Standard` and `4AHIF` are unchanged

#### Scenario: A copy of Maier

- **WHEN** a teacher copies `Maier`, which takes the Lernstrecke and leaves `Images` out
- **THEN** the copy takes the Lernstrecke and leaves `Images` out

#### Scenario: Back to Standard

- **WHEN** `4BHIF`, planned for itself without `Complex Deployment`, is to follow `Standard` again
- **THEN** what it loses names `Complex Deployment` as left out by the class alone

### Requirement: Only what the line uses counts for a course

For a course, the pages and online tests of a block that count SHALL be those the line its class follows (`line-takeover`, "A course and a column read the line of their time"), or its class's own copy, uses. For a page or an online test of a block of the course that this line does not use:

- the lesson log's panel SHALL NOT count it as not planned yet, neither in the block's number nor in the sum, and the view narrowed to what is not planned yet SHALL leave it out;
- a block SHALL count as done earlier as a whole (`course-done-earlier`) when every page and online test of it that the line uses is done earlier;
- no graded work SHALL be created for the course from it, and a test slide among them (`slide-tests`) SHALL ask for no test in the course; creating graded work from it SHALL be refused as it is for a block the class does not use (`subject-blocks`), and the refusal SHALL say that the line or the class takes the page first;
- graded work and a test slide that exist only on such pages SHALL NOT stand in the way of a competence counting as covered earlier in the course (`competences`, "A competence can be covered earlier in a course").

An entry of a lesson plan that shows through in the course (`lesson-forecast`) SHALL show whatever its item is. A page the line does not use SHALL still be placeable into a lesson by the teacher, SHALL then be an entry like any other that can be marked as held, and the panel SHALL tick it as it ticks any item a lesson holds. A lesson plan's own page, which belongs to no line, SHALL count the pages and online tests that are part of the standard.

A page or an online test the line uses SHALL be treated as it is today, whether it is part of the standard or an offer taken.

#### Scenario: The panel of a class on Standard

- **WHEN** `Docker` holds seven pages of the standard, of which the lesson log of `WMC` of `4BHIF` holds five, and the offer `Docker Lernstrecke`, and `4BHIF` follows `Standard`, which does not take it
- **THEN** the panel says that two of `Docker` are open, and the Lernstrecke is not among them

#### Scenario: The panel of a class on Maier

- **WHEN** `4AHIF` follows `Maier`, which takes the Lernstrecke and leaves `Images` out, and its lesson log holds none of `Docker`
- **THEN** the panel says that seven of `Docker` are open: six pages of the standard and the Lernstrecke

#### Scenario: Placed all the same

- **WHEN** the teacher of `4BHIF` drags the Lernstrecke into a lesson and marks it as held
- **THEN** the lesson holds it as an entry, the panel ticks it, and the number of open pages of `Docker` is what it was

#### Scenario: A homework that is an offer

- **WHEN** `(09) Compose Übung (HW)` is an offer in `Docker` that `Standard` does not take, and the lesson plan `4BHIF` chose holds it in a lesson that is taken over
- **THEN** no homework is created for `4BHIF`

#### Scenario: A test slide left out

- **WHEN** `Images` is a test slide and `Maier` leaves it out
- **THEN** it asks for no test in the courses of the classes that follow `Maier`, and asks for one in those that follow `Standard`

### Requirement: The panel and the page of a grade name what a line does not use

The lesson log's panel SHALL show a page or an online test its course's line does not use in its block, at its place, set apart from the items that count, and SHALL say in words which it is: an offer not taken, or left out. It SHALL NOT tell the two by colour alone. The panel SHALL lead to the place where the choice is made and SHALL offer no control of its own for it.

With a line chosen (`curriculum-lines`), the page of a grade SHALL show on each page and online test whether it is an offer, and whether the line shown uses it, in words. For a session that may change the line shown it SHALL offer on an offer to take it and to give it back, and on a page of the standard to leave it out and to use it again; for a class that still follows a line it SHALL say first that the change plans the class for itself. For every teacher it SHALL offer to make an item an offer or part of the standard, and to add a page as an offer. The number a block's head tells of its pages (`curriculum`, "A block tells what it holds and adds in one line") SHALL count what the line shown uses and SHALL say how many offers it does not take.

The section of the presentations still to assess (`curriculum`) SHALL list, for the line shown, the presentations that line uses, and graded work or a test slide on a page the line does not use SHALL NOT count as carrying a competence there.

Every control SHALL be reachable by keyboard, SHALL have a name for assistive technology that names the page, and a change SHALL be announced without taking the focus. Without a line - the school's standard - the page SHALL show what is part of the standard and what is an offer, and SHALL offer no taking or leaving.

#### Scenario: The panel names an offer

- **WHEN** a teacher opens the lesson log of `WMC` of `4BHIF`, which follows `Standard`
- **THEN** the Lernstrecke stands in `Docker` after the seven pages, says "Angebot, nicht genommen", and can be dragged into a lesson

#### Scenario: The panel names what is left out

- **WHEN** a teacher opens the lesson log of `WMC` of `4AHIF`, which follows `Maier`
- **THEN** `Images` stands in `Docker` and says "weggelassen"

#### Scenario: Taking on the page of a grade

- **WHEN** an owner of `Maier` opens the page of grade 4 with `Maier` chosen and chooses "Nehmen" on the Lernstrecke
- **THEN** the page says that `Maier` takes it, offers Undo, and the head of `Docker` counts one page more

#### Scenario: Not the owner

- **WHEN** a teacher who does not own `Maier` opens that page with `Maier` chosen
- **THEN** each page says whether `Maier` uses it, and no control takes or leaves

#### Scenario: A class that follows its line

- **WHEN** the teacher of `4BHIF` chooses "Weglassen" on a page with `4BHIF` shown, which follows `Standard`
- **THEN** the page says first that `4BHIF` is planned for itself from then on, and changes nothing until the teacher agrees

### Requirement: An offer the line takes is named where it is planned

The lesson log's panel SHALL say in words, on each page and online test that is an offer in its block and that the course's line takes, that it is an offer. Such an item SHALL count as it does without the word: as not planned yet, in what its block is held by, for graded work and for test slides. The word SHALL be the one the panel beside a lesson plan and the page of a grade use for an offer, SHALL NOT be told by colour alone, and SHALL be part of the item's name for assistive technology. An item that is part of the standard SHALL carry no word for it.

#### Scenario: The Lernstrecke in a class on Maier

- **WHEN** `4AHIF` follows `Maier`, which takes the offer `(08) Docker Lernstrecke (TECH)` of `Docker`, and a teacher opens the lesson log of `WMC` of `4AHIF`
- **THEN** the Lernstrecke stands in `Docker`, says "Angebot", and counts among the pages of `Docker` that are not planned yet

#### Scenario: A page of the standard

- **WHEN** the same panel shows `(03) Images (PRES)`, part of the standard
- **THEN** it says nothing of an offer
