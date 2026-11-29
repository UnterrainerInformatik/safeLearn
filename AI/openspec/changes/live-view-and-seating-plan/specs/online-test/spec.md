## ADDED Requirements

### Requirement: The live view shows the clean share of each attempt

For every participant who has started, the live view SHALL show the **clean share** of their attempt as a bar and a percentage with one decimal. The clean share is the part of the attempt from its start to its submission, or to now while it is open, that is counted neither as away by the focus log, nor as hidden by timing, nor as out of full screen, nor as tick rate down. Because no stretch is counted in more than one of these, the clean share SHALL be one minus the sum of the four times divided by the time since the start, and never below 0 % or above 100 %. While the student is away by the focus log, the clean share SHALL fall as the absence goes on, without waiting for the next figures. The column SHALL be labelled "Clean". The bar SHALL be green above 98 %, yellow from 70 % and red below. Beside the bar the focus log's own figure SHALL stay ("left 3×, 47 s", "never left"). An attempt whose browser refused full screen SHALL NOT lose clean share for that: it carries the full screen not available finding instead. Like the other figures, the clean share SHALL NOT change the grade, SHALL NOT be shown to the student, and SHALL NOT appear on the view for the class.

#### Scenario: Out of full screen lowers the bar

- **WHEN** a student has written for 10 minutes and spent 2 minutes of them out of full screen, never leaving the page
- **THEN** the bar shows 80.0 % and the focus log still shows "never left"

#### Scenario: All four count, none twice

- **WHEN** a student submitted after 10 minutes, having been away by the focus log for 1 minute, hidden by timing for 30 seconds, out of full screen for 1 minute and with tick rate down for 30 seconds
- **THEN** the bar shows 70.0 % in yellow

#### Scenario: A clean attempt

- **WHEN** a student writes the whole attempt in full screen without any signal
- **THEN** the bar shows 100.0 % in green

### Requirement: The live view explains its columns and figures on mouse-over

Every column header of the live view's participant table, every entry of its legend, and every figure in its cells SHALL carry an explanation shown on mouse-over. The figures are the status, the time left, the clean share, the focus log, each suspicious sign, the tick rate and "Tickrate Down!", and the grade, and the bound and refused browsers. The explanation SHALL say in the reader's language what is measured and how it is counted. For a time it SHALL say whether it is a sum of stretches, and for a count that it counts stretches. Where a stretch can belong to several signs, it SHALL say that each stretch counts in one of them only. For the figures that are only signals it SHALL say that they never change the grade. An element with an explanation SHALL be recognisable as such. The explanations SHALL NOT appear on the view for the class.

#### Scenario: The teacher hovers a suspicious sign

- **WHEN** a teacher moves the mouse over "out of full screen 11×, 4 min 55 s"
- **THEN** a tooltip explains that this counts the stretches in which the page had focus but was not in full screen, that the time is their sum, that a stretch already counted as away or hidden by timing is not counted here, and that it does not change the grade

#### Scenario: The teacher hovers the clean column

- **WHEN** a teacher moves the mouse over the header "Clean"
- **THEN** a tooltip explains that the bar shows the share of the attempt so far without any of the four signs, and what its colours mean

#### Scenario: Explanations in German

- **WHEN** a teacher whose language is German moves the mouse over a figure
- **THEN** the explanation is in German
### Requirement: The live view shows a submitted participant's grade

Once a participant of an online sitting has submitted, by their own choice, at their deadline or by "End now", the live view SHALL show their grade in a column "Grade". It is the grade the attempt's points out of its total give on the grading scale, the same the student is shown on submitting. Its tooltip SHALL give the points out of the total. While a participant has not started or is writing, the cell SHALL show "–". The grade SHALL appear without reloading the page, as the view updates. It SHALL be shown to teachers only. Neither the grade nor the points SHALL be sent to the view for the class. The grade SHALL NOT change the order of the rows or the row's colour or stripe.

#### Scenario: A student submits

- **WHEN** a student submits an attempt worth 14.5 of 18 points, and the grading scale gives that a 2
- **THEN** their row in the live view shows the grade 2 within a few seconds, with "14.5 / 18" in its tooltip

#### Scenario: Submitted at the deadline

- **WHEN** a writing student's time runs out and the attempt is submitted with its saved answers
- **THEN** their row shows the grade of that attempt

#### Scenario: Still writing

- **WHEN** a student is writing
- **THEN** the grade cell of their row shows "–"

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown while students have submitted
- **THEN** neither the page nor the data it loads contains any grade or points

## MODIFIED Requirements

### Requirement: Leaving the page is recorded and shown, never penalized automatically

While an attempt is open, the page SHALL report to the server each time it loses visibility or focus and when it regains it. The server SHALL keep, per attempt, the number of times and the total time away. These SHALL be shown to teachers, during the sitting and after it is over, and SHALL NOT change the grade. A total time away below one minute SHALL be shown in seconds; from one minute on it SHALL be shown in minutes and seconds.

#### Scenario: Switching to another tab

- **WHEN** a student switches to another tab three times for 47 seconds in total
- **THEN** the live view shows "left 3×, 47 s" for that student and their grade is unaffected

#### Scenario: Away for minutes

- **WHEN** a student left the page twice for 252 seconds in total
- **THEN** the live view shows "left 2×, 4 min 12 s" for that student

#### Scenario: After the sitting

- **WHEN** a sitting is over and a teacher opens its live view from the test's page
- **THEN** every participant is shown with their final status, the clean share of their attempt, and how often and how long they left the page

### Requirement: Teachers follow a sitting live

A teacher SHALL be able to open a sitting's live view before it opens. During the sitting the teacher SHALL see, per participant: not started, writing (with remaining time), or submitted; focus losses; the suspicious signal (manipulated browser, hidden by timing, out of full screen, full screen not available, without heartbeat); the tick rate; and refused devices. The view SHALL be pushed to the teacher's browser as changes happen, over a stream that requires the teacher's authenticated session and is separate from the unauthenticated hot-reload channel. Exam data SHALL NOT be sent over the hot-reload channel. The stream SHALL be re-checked against the session while it is open and SHALL end when the session no longer acts as a teacher. When the stream cannot be kept open, the view SHALL keep updating by fetching snapshots, without reloading the page.

The participants SHALL always be ordered by status (not started first, then writing, submitted last). Within a status they SHALL be ordered by their clean share (lowest first), and then by name. Participants who have not started have no clean share and SHALL be ordered by name. There SHALL be no choice of order. The order SHALL follow the figures as they change, but SHALL NOT move the rows while the mouse is on a button in the table.

#### Scenario: Ordered by focus

- **WHEN** two students write, one of them with a lower clean share, and the others have not started
- **THEN** those not started are listed first by name, then the student with the lower clean share, then the other

#### Scenario: Hidden by timing counts for the order

- **WHEN** two students have written for 10 minutes, one of them away for 20 seconds by the focus log, the other never away by the focus log but hidden by timing for 3 minutes
- **THEN** the student hidden by timing is listed above the other

#### Scenario: Full screen and tick rate count for the order

- **WHEN** three students have written for 10 minutes, one away for 20 seconds by the focus log, one out of full screen for 40 seconds, and one with tick rate down for 60 seconds
- **THEN** they are listed in the order: tick rate down, out of full screen, away by the focus log

#### Scenario: A short attempt that was mostly suspicious comes first

- **WHEN** two students have submitted, one after 9 minutes of which 7 min 30 s were out of focus or out of full screen, the other after 50 minutes of which 10 minutes were
- **THEN** the student with the 9-minute attempt is listed above the other, although their suspicious time is shorter

#### Scenario: Opened before the sitting

- **WHEN** a teacher opens the live view of a sitting that opens in ten minutes
- **THEN** every participant is shown as not started, and the first student who starts appears as writing without the page being reloaded

#### Scenario: A student submits

- **WHEN** a student submits during the sitting
- **THEN** the live view shows them as submitted within a few seconds, without the teacher's page asking for it

#### Scenario: The stream without a teacher session

- **WHEN** a request without a session, or from a student's session, opens a sitting's event stream
- **THEN** it is refused and no event is sent

#### Scenario: The hot-reload channel carries no exam data

- **WHEN** a sitting is running and a client is connected to the hot-reload channel
- **THEN** no message on that channel contains any data about the sitting or its attempts

#### Scenario: The teacher switches to student view during a sitting

- **WHEN** a teacher with an open live view switches to student view
- **THEN** the stream ends and the live view says that the student view is active

#### Scenario: The stream drops

- **WHEN** the stream cannot be re-established
- **THEN** the live view continues to update from snapshots and resumes the stream once it is available again

### Requirement: The live view colours a participant's row by status

In the live view of an online sitting, the row of a participant who has submitted SHALL be coloured green (good), following the module's row colours (`exam-ui-conventions`). It SHALL no longer be shown faded. The rows of participants who have not started SHALL stay neutral, and so SHALL those of participants who are writing, except while a sign is current. While a writing participant is **right now** away by the focus log, hidden by timing, out of full screen or with tick rate down, their row SHALL be tinted red (bad), without pulsing or any other animation. The tint SHALL end as soon as none of these is current any more. Away by the focus log is current from the moment it is reported until the student is back. The other three are current while the latest heartbeat counted its span in them. The view learns of them at the latest with its next regular update, every 5 seconds or so. The red tint SHALL NOT change the order, the status or the grade, and SHALL NOT appear on the view for the class. A participant's row that carries the suspicious signal (manipulated browser, hidden by timing, out of full screen, full screen not available, or without heartbeat) or a tick rate down SHALL show an amber stripe at its left edge, without a tint, on top of the colour of its status. The stripe SHALL only flag the row. It SHALL NOT change the order, the status or the grade, and SHALL NOT appear on the view for the class. A legend above the table SHALL name the green row, the red row and the amber stripe.

The colours of the list of tests (open right now red, within the next 6 days amber, later slate, done green) SHALL be the module's shared row colours.

#### Scenario: A submitted participant

- **WHEN** a participant submits during the sitting
- **THEN** their row turns green as the live view updates, and is not faded

#### Scenario: A suspicious participant

- **WHEN** a writing participant's page is hidden by timing
- **THEN** their row shows an amber stripe at its left edge and stays otherwise neutral
- **AND** once they submit, the row is green and keeps the amber stripe

#### Scenario: Tick rate down flags the row

- **WHEN** a writing participant's tick rate is down
- **THEN** their row shows the amber stripe

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown on the projector
- **THEN** it shows no row colours of participants

#### Scenario: A student is away right now

- **WHEN** a writing student switches to another tab
- **THEN** their row turns red at once, with no pulsing
- **AND** as soon as they are back, the row is neutral again and keeps the amber stripe

#### Scenario: Out of full screen right now

- **WHEN** a writing student leaves full screen with Esc and keeps writing on the page
- **THEN** their row turns red at the latest a few seconds after the next heartbeat, and turns neutral again once a heartbeat finds them back in full screen

#### Scenario: Tick rate down right now

- **WHEN** a writing student's latest heartbeat counted its span as tick rate down
- **THEN** their row is red until a heartbeat counts a normal span
