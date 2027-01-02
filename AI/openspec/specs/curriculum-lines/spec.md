# curriculum-lines Specification

## Purpose
Holds, per curriculum, the lines teachers plan a subject along: where a line places the blocks, the competences it covers the regulation with and which block covers which; lets a class follow a line, plan for itself on a copy of it, and go back.

## Requirements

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

### Requirement: A line places blocks where the school does not

A line SHALL be able to hold, for a block of its curriculum, a grade and semester of its own; held, the block SHALL be taught there for the line and for every class that follows it, and for the school and every other line it SHALL stay where it is. A line SHALL follow the school in every block it holds no place for: a change of the school's standard SHALL show in every line that has not departed in that block. A place that equals the school's SHALL NOT be stored: placing a block where the school has it SHALL take the departure back, and when the school moves a block to where a line has it, the line SHALL hold no departure for it any more.

A departure SHALL change nothing in the block: not its items, its lesson plans or its prerequisites. Removing a block SHALL remove the departures that name it.

#### Scenario: Kubernetes in grade 5

- **WHEN** the school has `Kubernetes` of `WMC` in `4 SS` and the line `Mit k8s in der 5.` places it in `5 WS`
- **THEN** every class that follows that line is taught `Kubernetes` in `5 WS`, and the school and the line `Standard` have it in `4 SS`

#### Scenario: The school moves a block the line left alone

- **WHEN** an admin moves `Docker` of the school from `4 WS` to `4 SS`
- **THEN** every line that holds no place of its own for `Docker` has it in `4 SS`

#### Scenario: The school moves onto the line's place

- **WHEN** an admin moves `Kubernetes` of the school to `5 WS`, where the line `Mit k8s in der 5.` has it
- **THEN** that line holds no departure for `Kubernetes` any more

### Requirement: A line holds the competences

The competences of a curriculum (`competences`) SHALL belong to its lines: a line SHALL hold its competences in an order, each with the name, description, semester, grade and legal competence that line gives it. The school's standard SHALL hold no competences. Within one line a name SHALL be unique whatever its capitalization, and a line SHALL hold at most 24 competences in a grade; two lines of one curriculum SHALL be able to name competences alike.

Changing a competence in one line SHALL change nothing in another line, also when the other is its copy or the line it was copied from. Removing a competence from a line SHALL remove its links and its ticks on pages and online tests in that line. The ticks on gradebook columns and results that name it SHALL go only when no line of the curriculum holds that competence any more; the answer SHALL say how many went, and the removal SHALL offer Undo where the page offers it.

A competence SHALL be shown with its label (`competences`), counted among the competences of the line shown: two lines SHALL be able to label the same competence differently.

#### Scenario: Another wording in a copy

- **WHEN** `Maier`, copied from `Standard`, renames `5.2.3 Message Queues und MQTT` to `Message Queues, MQTT und Kafka`
- **THEN** `Standard` keeps its wording, and a gradebook column ticked for that competence assesses it in the classes of both lines

#### Scenario: Removed in one of two lines

- **WHEN** `Maier` removes `5.2.4`, which `Standard` holds and which two gradebook columns are ticked for
- **THEN** `Maier` holds it no more, `5.2.5` is labelled `5.2.4` in `Maier`, and the two ticks are still stored

#### Scenario: Removed in the last line

- **WHEN** a competence that `Standard` alone holds, ticked on three columns, is removed from `Standard`
- **THEN** the three ticks go with it, and the answer says so

#### Scenario: Twenty-four in one grade

- **WHEN** a line holds 24 competences of grade 4 and a twenty-fifth is added to grade 4
- **THEN** it is refused

### Requirement: A block covers competences in a line

In a line, a block of the line's curriculum SHALL be able to cover any number of that line's competences, and a competence SHALL be able to be covered by any number of blocks. The link SHALL belong to the line: the same block SHALL be able to cover other competences in another line. A link that names a block of another curriculum or a competence the line does not hold SHALL be refused.

What a block **carries** in a line (`class-curriculum`, `curriculum-grades`) SHALL be the competences it covers there, and nothing else: a tick on a page SHALL add nothing to it. Removing a link SHALL remove, in that line, the ticks of that competence on the block's pages and online tests, but for a page or online test that another block holds which still covers the competence; the answer SHALL say how many ticks went.

#### Scenario: Docker covers two

- **WHEN** an owner of `Standard` lets `Docker` cover `4.1.4` and `4.2.5`
- **THEN** the board shows `Docker` carrying the two for `Standard` and for every class that follows it, whatever is ticked on its pages

#### Scenario: Another line, other links

- **WHEN** `Maier` lets `Docker` cover `4.2.5` alone
- **THEN** `Docker` carries one competence in `Maier` and two in `Standard`

#### Scenario: A link goes

- **WHEN** `Docker` no longer covers `4.1.4` in `Standard`, which is ticked on two of its pages, one of which `Kubernetes` holds too and `Kubernetes` covers `4.1.4`
- **THEN** the tick on the page that `Docker` alone holds goes, and the other stays

#### Scenario: A competence of another line

- **WHEN** a block is to cover, in `Maier`, a competence that only `Gunter` holds
- **THEN** it is refused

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

### Requirement: A class that is planned for itself holds a copy

The first change made for one class alone in a subject - a block placed, a competence added, changed or removed, a link or a tick set - SHALL cut the class loose from its line in that subject: the class SHALL then hold a copy of that line as it stood, the change SHALL be made in the copy, and later changes of the line SHALL NOT reach the class. A class that follows no line SHALL get an empty copy. The copy SHALL belong to the class over its school years, SHALL have no name and no owners, SHALL NOT be offered to other classes to follow, and SHALL name the line it was copied from and the day it was cut loose.

The change that cuts loose SHALL be announced with the name of the line, and its Undo SHALL put the class back to following that line. The pages that show the class's subject SHALL say that the class is planned for itself, since when and copied from which line ("eigene Planung seit 12.01.2027, kopiert von Standard").

A class planned for itself SHALL be able to go **back to a line**: the line it was copied from, or any other line of the curriculum. Going back SHALL ask for confirmation, naming what the class loses: the competences only the class holds, with the number of ticks on gradebook columns and results that go with them, and the places in which it differs from the line. Confirmed, the class SHALL follow that line and SHALL hold no copy.

#### Scenario: The first move

- **WHEN** `5CHIF` follows `Standard` and its teacher of `WMC` moves `Kubernetes` to `5 WS` on the board of `5CHIF`
- **THEN** `5CHIF` holds a copy of `Standard` in which `Kubernetes` stands in `5 WS`, the page announces that `5CHIF` is now planned for itself, copied from `Standard`, and `Standard` is unchanged

#### Scenario: The line changes afterwards

- **WHEN** an owner of `Standard` then renames a competence
- **THEN** `5CHIF` keeps the old wording

#### Scenario: Undo

- **WHEN** the teacher chooses Undo right after the first move
- **THEN** `5CHIF` follows `Standard` again and holds no copy

#### Scenario: Back to the line

- **WHEN** `5CHIF`, planned for itself, holds the competence `Kafka Streams einsetzen` that no line holds, ticked on one column, and its teacher chooses "zurück zur Vorlage" with `Standard`
- **THEN** the page names that competence and its one tick, and after the confirmation `5CHIF` follows `Standard`, the competence and the tick are gone, and `Kubernetes` stands where `Standard` has it

#### Scenario: The line is gone

- **WHEN** the line `5CHIF` was copied from has been deleted
- **THEN** the page says that the line is gone, and going back offers the other lines of `WMC`

### Requirement: Who may change a line

A session acting as an admin SHALL be able to change every line, every class's copy, and which line is a curriculum's default.

A session that acts as a teacher and not as an admin SHALL be able to: create a line in any curriculum, of which it SHALL become the owner; copy any line, of which copy it SHALL become the owner; change, rename and delete a line it owns, and add and remove owners of it, but not remove the last owner. A line without an owner SHALL be changeable by an admin alone. It SHALL be able to choose the line of a class in a subject, to change that class's planning in the subject (which cuts the class loose) and to take the class back to a line when it may change that subject in that class (`class-curriculum`, "Who may change what"). Every other write SHALL be refused and SHALL change nothing, and the page SHALL say who can: the owners of the line, by name.

#### Scenario: An owner

- **WHEN** `gunter` and `franz` own `Standard`, and `franz` adds a competence to it
- **THEN** it is stored

#### Scenario: Not an owner

- **WHEN** `amaier`, who owns no line of `WMC`, renames a competence of `Standard`
- **THEN** it is refused, and the page names `gunter` and `franz`

#### Scenario: The last owner

- **WHEN** `gunter`, the only owner of `Gunter`, removes himself
- **THEN** it is refused

#### Scenario: Choosing for a class

- **WHEN** `amaier` has lessons in `AM` alone in `5CHIF` and chooses a line of `WMC` for `5CHIF`
- **THEN** it is refused

### Requirement: What was stored before lines is carried over

When an instance takes this change in, each curriculum that holds competences SHALL get one line named `Standard`, without owners, as its default line, holding every competence of the curriculum with its name, description, semester, grade, legal competence and order, so that every label is what it was. In that line each block SHALL cover the competences that were ticked on one of its pages or on one of its online tests, and every tick on a page and an online test SHALL be kept. No tick on a gradebook column, a test or a result SHALL change.

Each class that held something of its own for a curriculum - a place of a block, a competence worded differently, struck, or its own - SHALL be planned for itself in that subject: its copy SHALL be the line `Standard` with the class's places, the class's wordings, without the competences the class struck, and with the class's own competences, cut loose on the day the instance takes the change in. A curriculum without competences SHALL get no line, and a class's places in it SHALL be carried into a copy all the same. What every course owes and what every block carries SHALL be the same after as before.

The step SHALL report how many lines it created, how many links it derived, how many classes it cut loose, and each online test that stands in a curriculum with competences.

#### Scenario: WMC

- **WHEN** an instance holds `WMC` with 27 competences, 19 blocks and ticks on 80 pages
- **THEN** afterwards `WMC` holds the line `Standard` as its default with the 27 competences under their labels, each block covers what was ticked on its pages, and every class that held nothing of its own follows `Standard`

#### Scenario: A class that had departed

- **WHEN** `5CHIF` had placed `Kubernetes` in `5 WS` and `OAuth2 & OIDC` in `4 SS`
- **THEN** `5CHIF` is planned for itself in `WMC`, copied from `Standard`, with the two places, and its board shows what it showed before

#### Scenario: Struck and own

- **WHEN** a class had struck `5.2.4` and held the own competence `Kafka Streams einsetzen`, ticked on one column
- **THEN** its copy holds no `5.2.4`, holds `Kafka Streams einsetzen` with its tick, and the course owes what it owed before
