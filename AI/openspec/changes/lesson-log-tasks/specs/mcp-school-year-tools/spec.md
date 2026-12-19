## MODIFIED Requirements

### Requirement: School years can be created and changed by a teacher

Tools SHALL create a school year with its name and dates, change its name and its dates (`exam-record-maintenance`), make it the current one and delete it, with the browser's rules and rights. A change of dates that moves gradebook columns, sittings or projects into the other semester SHALL NOT be saved unless the call confirms it: without the confirmation the answer SHALL name how many of each would move and change nothing. A refused change of the first or last day SHALL name what would fall outside the year, as in the browser. Deleting SHALL be marked destructive.

#### Scenario: A new year

- **WHEN** the LLM creates the year 2027/28 with its dates
- **THEN** the year appears on the school years page

#### Scenario: Correcting the semester boundary

- **WHEN** the LLM changes the summer semester's first day of 2026/27 from 2027-02-06 to 2027-02-22 without confirming, and one homework column lies between the two
- **THEN** nothing is saved and the answer names one gradebook column that would change its semester; the same call with the confirmation saves the new date

#### Scenario: Nothing moves

- **WHEN** the LLM changes the summer semester's first day and nothing lies between the old and the new date
- **THEN** the date is saved without a confirmation
