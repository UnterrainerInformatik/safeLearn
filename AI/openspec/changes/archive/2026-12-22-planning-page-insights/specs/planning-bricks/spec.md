## ADDED Requirements

### Requirement: The panel beside a grid says what is not planned yet

The curriculum's panel beside a lesson log and beside a lesson plan SHALL say how many of its items are not planned yet in that lesson log or lesson plan, in all and for each block that has some, and SHALL offer to show only these. An item is planned when the panel ticks it (`lesson-plan`, `lesson-forecast`); a divider SHALL count nowhere, and what only shows through from the lesson plan SHALL NOT count as planned. When every item is planned the panel SHALL say so and SHALL offer no narrowing.

Narrowed, the panel SHALL hide planned items, dividers and the blocks and semesters left without an item, and SHALL say that it is narrowed. An item that becomes planned SHALL leave the narrowed panel, the focus going to the item after it, or before it, and Undo SHALL bring it back. The counts SHALL follow every change without a reload. Each opening of the page SHALL start with every item shown.

A planned item SHALL keep the ink of an unplanned one and SHALL be told by its tick and its number of lessons, not by being paler.

#### Scenario: What an assistant left out

- **WHEN** a curriculum holds 40 pages and texts and a lesson plan written over MCP holds 34 of them
- **THEN** the panel beside that lesson plan says that 6 are not planned yet, and "show only these" leaves the six under their blocks

#### Scenario: Planned while narrowed

- **WHEN** the panel is narrowed to six items and the teacher drags one into a lesson
- **THEN** the panel shows five and says 5

#### Scenario: All planned

- **WHEN** the lesson log holds every item of the curriculum
- **THEN** the panel says that everything is planned

### Requirement: A kind's tag names its kind in full

Wherever the module shows a kind's tag (`corpus-picker`), the tag SHALL keep its letters for the eye and SHALL give its kind in full words in the page's language, on pointing at it and to assistive technology. This SHALL hold for every kind the module gives a colour or a meaning of its own; any other kind SHALL be named by its letters.

#### Scenario: PRES

- **WHEN** the pointer rests on the tag `PRES` of a brick on an English page
- **THEN** it reads that the page is a presentation, and a screen reader reads the same

#### Scenario: A kind of the school's own

- **WHEN** a page is called `(03) Glossary (GLOS).md`
- **THEN** its tag shows `GLOS` and is named as the kind `GLOS`
