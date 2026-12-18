## MODIFIED Requirements

### Requirement: Time off is marked with single clicks

The calendar page SHALL have a switch for marking, off when a user first opens the calendar and remembered per user afterwards. A user who may not change the page's level, and every user in a closed school year, SHALL not be offered it.

While the switch is on, the page SHALL offer beside it the choice of what to mark, set to free whenever the page is opened. On the school's calendar, the choice SHALL be one of the three kinds of time off or one of the four kinds of event (`calendar-events`). On a class's or a course's calendar, it SHALL be free or one of the four kinds of event. With a kind of time off chosen, every mark made SHALL be time off of that kind. With a kind of event chosen, every mark made SHALL be an event of that kind, and time off SHALL stay unchanged.

While the switch is on, in the year view:

- a click on a day SHALL mark it on the page's level when it is not marked with the choice there, and SHALL clear it when it is. For time off, "marked" means off on that level. For an event, it means holding an event of the chosen kind on that level. On a day that is marked so only by a level above, a click SHALL change nothing, and the page SHALL say which level the day is marked for;
- pressing on one day and releasing on another SHALL do to the whole range what a click would do to the day it began on;
- a click on a week's number SHALL act on that week's Monday to Friday, and a click on a month's name on that month. It SHALL mark the range, unless every Monday to Friday in it is already marked with the choice on the page's level or above; in that case it SHALL clear the page's level in it;
- with the grade deadline chosen, a range of more than one day SHALL change nothing, and the page SHALL say that a grade deadline is a single day.

Each of these SHALL be saved as it is made, without a separate save button, and SHALL offer Undo (`exam-ui-conventions`). Undo SHALL restore the level's time off or events as they were before, names and kinds included. After marking, the page SHALL offer a field for the name at the marked range. The field SHALL be saved as it changes and SHALL NOT have to be filled in.

While the switch is off, a click on a day or on a week's number SHALL change nothing and SHALL open that week in the week view, where there is one.

Everything SHALL be reachable by keyboard: the arrow keys SHALL move between days, Space and Enter SHALL act as a click, and Shift with an arrow key SHALL extend a range that Space or Enter then acts on. The switch and the choice SHALL tell assistive technology their state.

#### Scenario: One day

- **WHEN** an admin switches marking on in the school's calendar and clicks Monday 2026-12-07
- **THEN** that day is off for the school, the notice offers Undo, and the day is still off after a reload

#### Scenario: Marking with a kind

- **WHEN** an admin switches marking on in the school's calendar, chooses school holidays as what to mark, clicks Friday 2027-05-07 and types `Schulautonomer Tag` into the field that appears
- **THEN** the school holds that day as school holidays named `Schulautonomer Tag`, the day is drawn as school holidays, and Undo in the notice clears it again

#### Scenario: The kind starts as free

- **WHEN** the admin reloads the school's calendar and clicks Monday 2027-05-10
- **THEN** that day is off for the school with the kind free

#### Scenario: No kind below the school

- **WHEN** a teacher of `4BHIF` switches marking on in the class's calendar
- **THEN** the choice offers free and the four kinds of event and no other kind of time off, and a click with free makes the day off for the class with the kind free

#### Scenario: Marking an event

- **WHEN** a teacher of `5AHIF` chooses Matura written in the class's calendar and clicks the number of the week of 2027-05-03
- **THEN** the class holds Matura written from 2027-05-03 to 2027-05-07, the days are not off, and Undo in the notice removes the event

#### Scenario: A grade deadline by dragging

- **WHEN** an admin chooses grade deadline and presses on 2027-06-24 and releases on 2027-06-25
- **THEN** nothing is marked, and the page says that a grade deadline is a single day

#### Scenario: A week in one click

- **WHEN** a teacher of `4BHIF` switches marking on in the class's calendar, clicks the number of the week of 2027-03-01 and types `Ski course` into the field that appears
- **THEN** the class is off from 2027-03-01 to 2027-03-05 with the name `Ski course`

#### Scenario: The same week again

- **WHEN** the teacher clicks that week's number once more
- **THEN** the class's time off in that week is cleared

#### Scenario: A week that is partly a holiday

- **WHEN** an admin clicks the number of the week of 2026-10-26, in which Monday to Friday are already off for the school as a public holiday and the autumn break
- **THEN** the school's time off in that week is cleared, and Undo brings the public holiday and the autumn break back with their kinds

#### Scenario: Dragging

- **WHEN** a teacher presses on Wednesday 2027-04-14 and releases on Friday 2027-04-16, none of which is off
- **THEN** the three days are off for the page's level as one entry

#### Scenario: An inherited day

- **WHEN** a teacher clicks 2026-12-28 in the calendar of `4BHIF`, a day of the school's Christmas break
- **THEN** nothing changes, and the page says the day is off for the school

#### Scenario: The switch is off

- **WHEN** a teacher opens the class's calendar for the first time and clicks Monday 2027-03-01
- **THEN** nothing is marked, and the page shows the week of 2027-03-01

#### Scenario: A teacher on the school's calendar

- **WHEN** a teacher who is not an admin opens the school's calendar
- **THEN** the page shows the time off and the events and offers no switch

#### Scenario: By keyboard

- **WHEN** a teacher with marking switched on focuses Monday 2027-03-01, presses Shift with the right arrow four times and then Space
- **THEN** 2027-03-01 to 2027-03-05 are off for the page's level
