## ADDED Requirements

### Requirement: An offer the line takes is named where it is planned

The lesson log's panel SHALL say in words, on each page and online test that is an offer in its block and that the course's line takes, that it is an offer. Such an item SHALL count as it does without the word: as not planned yet, in what its block is held by, for graded work and for test slides. The word SHALL be the one the panel beside a lesson plan and the page of a grade use for an offer, SHALL NOT be told by colour alone, and SHALL be part of the item's name for assistive technology. An item that is part of the standard SHALL carry no word for it.

#### Scenario: The Lernstrecke in a class on Maier

- **WHEN** `4AHIF` follows `Maier`, which takes the offer `(08) Docker Lernstrecke (TECH)` of `Docker`, and a teacher opens the lesson log of `WMC` of `4AHIF`
- **THEN** the Lernstrecke stands in `Docker`, says "Angebot", and counts among the pages of `Docker` that are not planned yet

#### Scenario: A page of the standard

- **WHEN** the same panel shows `(03) Images (PRES)`, part of the standard
- **THEN** it says nothing of an offer
