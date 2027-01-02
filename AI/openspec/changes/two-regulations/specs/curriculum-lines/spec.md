## MODIFIED Requirements

### Requirement: A curriculum holds lines

A curriculum SHALL hold lines. A line SHALL be called "Vorlage" in German on every page and in every tool's description. A line SHALL have a name of 1 to 80 characters, unique among the lines of its curriculum whatever its capitalization, and owners: any number of teachers, named by their usernames. A name that is empty, only whitespace, too long or taken SHALL be refused.

A line SHALL belong to one regulation of its curriculum (`regulations`), named when it is created and never changed. On a page it SHALL be the regulation shown; where none is named it SHALL be the only one, and for a curriculum that holds several the creation SHALL be refused. Its competences SHALL stand under the legal competences of that regulation.

A line SHALL hold, for its curriculum: where it places blocks (see "A line places blocks where the school does not"), its competences (see "A line holds the competences"), which competences each block covers (see "A block covers competences in a line") and the ticks on pages and online tests (`competences`). Lines SHALL belong to their curriculum alone, SHALL belong to no school year, and SHALL go with their curriculum when it is deleted. Every teacher SHALL be able to read every line with everything it holds; a student SHALL be told nothing of lines.

A line SHALL be copyable within its curriculum: the copy SHALL hold the places, the competences, the links and the ticks of the line it is copied from, under a name of its own, SHALL name the line it was copied from, and SHALL from then on change on its own. The competences of a copy SHALL be the same competences as those of the line it is copied from: a tick on a gradebook column or a result (`competences`) that names one SHALL count in both.

A line SHALL be copyable into another regulation of its curriculum. The copy SHALL hold everything a copy holds, and each of its competences SHALL stand under the counterpart of its legal competence in that regulation (`regulations`, "Two regulations meet in the legal competences they share"); a competence whose legal competence has no counterpart there SHALL stand without a legal competence and SHALL keep the grade it was taught in. The answer SHALL name those. Without another regulation named, a copy SHALL belong to the regulation of the line it is copied from. A copy that would hold more than 24 competences in a grade SHALL be refused with that grade.

Each regulation of a curriculum SHALL be able to name one of its lines as its **default line**: the line a class follows that has chosen none and that the regulation holds for. Only a session acting as an admin SHALL set it. A curriculum or a regulation without a line SHALL have no competences, and its classes SHALL be taught where the school places its blocks.

A line SHALL be deletable only while no class follows it and it is no default line; a refused deletion SHALL name the classes that follow it. A class's copy that names a deleted line SHALL stay as it is and SHALL say that the line it was copied from is gone.

#### Scenario: A first line

- **WHEN** `gunter` creates the line `Gunter` in `DBI`, which holds no line
- **THEN** `DBI` holds the line `Gunter` with `gunter` as its owner, without places, competences or links

#### Scenario: A copy for a new colleague

- **WHEN** `gunter` copies the line `Standard` of `WMC`, which holds 27 competences and moves two blocks, as `Maier`
- **THEN** `Maier` holds the same 27 competences, the same two places, every link and every tick, names `Standard` as what it was copied from, and a later change of `Standard` changes nothing in `Maier`

#### Scenario: A name that is taken

- **WHEN** a teacher creates a line named `standard` in `WMC`, which holds `Standard`
- **THEN** it is refused

#### Scenario: Deleting a line a class follows

- **WHEN** an owner deletes `Maier`, which `4AHIF` follows
- **THEN** it is refused, and the answer names `4AHIF`

#### Scenario: The default line

- **WHEN** an admin sets `Standard` as the default line of `WMC`, and `4BHIF` has chosen no line for `WMC`
- **THEN** `4BHIF` follows `Standard`

#### Scenario: A student asks

- **WHEN** a student asks for the lines of a curriculum or for a line
- **THEN** the request is refused

#### Scenario: A copy for the new regulation

- **WHEN** `gunter` copies `Default` of `WMC`, which holds 27 competences, as `Default 2028` into the regulation from 2028 on, in which the counterpart of `4.2` with its three competences was removed
- **THEN** `Default 2028` holds the same 27 competences with every place, link and tick, 24 under the counterparts of their legal competences and three without one, and the answer names the three

#### Scenario: Docker a year earlier

- **WHEN** `gunter` then lets `Default 2028` teach `Docker` in `3 SS`
- **THEN** the classes that follow `Default` are taught `Docker` where they were

#### Scenario: An assessment counts in both

- **WHEN** a gradebook column is ticked for a competence both lines hold
- **THEN** it assesses that competence in the classes of either line

#### Scenario: A default line each

- **WHEN** an admin sets `Default 2028` as the default line of the regulation from 2028 on
- **THEN** classes that started in 2028 or later and chose none follow it, and the others still follow `Default`

### Requirement: A class follows a line

A class over its school years (`study-programmes`) SHALL follow, for each curriculum of its programme, one line: the one chosen for it, else the default line of the regulation that holds for the class (`regulations`, "The year a class started in decides"), else none. Only a line of that regulation SHALL be choosable for a class, and only such lines SHALL be offered and proposed; any other SHALL be refused. A line the class chose before its regulation was started SHALL stay its line until another is chosen. The choice SHALL be explicit and per subject; it SHALL NOT follow from who teaches the class. Where a class has chosen none, the page SHALL propose the lines of its regulation owned by the teachers the timetable (`course-timetable`) names for that subject in the class's current school year, and SHALL choose none by itself.

While a class follows a line, everything the line holds SHALL hold for the class, and every later change of the line SHALL hold for it from then on: the places of the blocks, the competences, the links and the ticks. The choice SHALL hold from a day on (`line-takeover`, "A class's line holds from a day"): the first from the start, and it SHALL hold in each of the class's school years until another line is chosen from a later day on, and SHALL need no step when the next year's class is created. "The line a class follows" SHALL mean the line that holds today, and for a day in the past the line that held then.

Another line SHALL be choosable in two ways: for the whole stretch that holds today, which replaces the line of that stretch and leaves every earlier stretch alone, or from a day on, which keeps the line followed so far for the time before. Neither SHALL remove an entry of a lesson log, a gradebook column or a tick on a column or a result; a tick for a competence the new line does not hold SHALL stay stored and SHALL NOT count while the class follows that line. The page SHALL propose the change from today on once the class has held or assessed anything in the subject during the stretch that holds today, and the change for the whole stretch otherwise.

#### Scenario: Chosen

- **WHEN** the teacher of `WMC` in `4AHIF` chooses the line `Maier` for `WMC`
- **THEN** `4AHIF` is taught where `Maier` places the blocks, owes what `Maier` holds for grade 4, and `4BHIF` is unchanged

#### Scenario: The line changes

- **WHEN** an owner of `Maier` then moves `Docker` to `4 SS`
- **THEN** the board of `4AHIF` shows `Docker` in `4 SS`

#### Scenario: A change of teacher

- **WHEN** `4AHIF`, which chose `Maier`, is `5AHIF` the next year with another teacher of `WMC`
- **THEN** `5AHIF` still follows `Maier`, and the page proposes the new teacher's lines without choosing one

#### Scenario: Nothing chosen and no default

- **WHEN** `DBI` holds no line
- **THEN** every class is taught `DBI` where the school places its blocks and owes no competence of it

#### Scenario: Chosen anew before anything was held

- **WHEN** `1AHIF` follows `Standard` in `WMC`, has held and assessed nothing in it, and its teacher chooses `Maier`
- **THEN** the page proposes the change for the whole stretch, and confirmed so `1AHIF` follows `Maier` from the start, as one stretch

#### Scenario: Chosen anew in grade 5

- **WHEN** `5CHIF` has held lessons of `WMC` under `Standard` and its teacher chooses `Maier`
- **THEN** the page proposes the change from today on, and confirmed so `Standard` stays for the time before

#### Scenario: A line of another regulation

- **WHEN** a teacher chooses `Default`, a line of the first regulation of `WMC`, for a class that started in 2028, for which the regulation from 2028 on holds
- **THEN** it is refused, and the page offers `Default 2028`

#### Scenario: A new regulation without a line

- **WHEN** the regulation of `WMC` from 2028 on has no default line, and `1AHIF` started in 2028 and chose none
- **THEN** `1AHIF` follows no line in `WMC`, owes no competence of it, and the page says that its regulation has no default line yet
