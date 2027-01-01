## MODIFIED Requirements

### Requirement: A class follows a line

A class over its school years (`study-programmes`) SHALL follow, for each curriculum of its programme, one line: the one chosen for it, else the curriculum's default line, else none. The choice SHALL be explicit and per subject; it SHALL NOT follow from who teaches the class. Where a class has chosen none, the page SHALL propose the lines owned by the teachers the timetable (`course-timetable`) names for that subject in the class's current school year, and SHALL choose none by itself.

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
