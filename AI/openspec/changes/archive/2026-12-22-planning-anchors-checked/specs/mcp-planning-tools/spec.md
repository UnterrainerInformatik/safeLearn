## MODIFIED Requirements

### Requirement: Moving task bricks over MCP names the changed dates
The tools that write and shift a course's lesson log SHALL change the dates of homework and projects as moving their bricks on the page does (`lesson-log-tasks`). Their answers SHALL name in `moved` each homework and project whose dates changed, with its id, its kind, its name, its hand-out day (a project's planned start, null without one) and its due date. Their descriptions SHALL say that a moved brick sets the date, that the hand-out day is the date of its brick's lesson, that crossing dates move along by about 7 days, the hand-out onto a lesson that takes place, that a move without such a lesson is refused, and that the deadline on the submission platform follows.

#### Scenario: A project's due brick over MCP

- **WHEN** the LLM names the due brick of the project `AlpinNetz`, due on 2027-01-11, in a lesson of 2027-01-25 and in no other
- **THEN** the project is due on 2027-01-25, and `moved` names it with kind `project` and that date

#### Scenario: Refused over MCP

- **WHEN** the LLM names a homework's due brick in a lesson before which no lesson is left to hand it out
- **THEN** the call is refused with that reason and the homework's name, and nothing is stored
