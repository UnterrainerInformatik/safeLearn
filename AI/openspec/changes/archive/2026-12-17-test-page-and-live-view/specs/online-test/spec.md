## ADDED Requirements

### Requirement: A test's page opens with its state and its actions

A test's page SHALL open with one head:
- The title carries the test's name and a **state mark**:
  - **draft** while the test has no sitting;
  - **planned** while it has sittings and none of them has opened or been started;
  - **running** while one of its sittings is open, an offline sitting once started;
  - **written** once its first sitting is over and none is open.
- The mark SHALL use the row colours of the list of tests: running as open right now, written as done, planned as within the next 6 days or later as the list counts it, and draft as later. Its word SHALL carry the state without colour.
- Below the title, one line SHALL name the course with its year, the language, the number of questions, the total weight and how many have started and submitted.
- Below that, one line of actions:
  - Preview;
  - Solution on the board;
  - Add from pool, while the test's questions can be changed;
  - Evaluation, as the primary action, while the test has a column in the sheet.
- A menu at the end of that line SHALL hold the rarer and the dangerous actions:
  - Rename;
  - Copy to a course;
  - Discard test…, while the test can be discarded (`exam-record-maintenance`);
  - Delete test…, while the teacher may delete it.
- An explanation of an action SHALL be its tooltip, not a text below the actions.
- Renaming SHALL open a form with the name from the menu. The page SHALL show no name field until then.
- A closed year SHALL offer only Preview, Solution on the board, Evaluation and Copy to a course.

#### Scenario: A written online test

- **WHEN** a teacher opens an online test whose only sitting ended yesterday with 20 of 22 submitted
- **THEN** the title shows the mark "written" in the colour of a done test, one line names the course, the language, nine questions, the total weight and 20 submitted, and the actions read Preview, Solution on the board, Evaluation and a menu
- **AND** the menu holds Rename, Copy to a course and Discard test…

#### Scenario: A new test

- **WHEN** a teacher opens a test without a sitting
- **THEN** the title shows the mark "draft", Add from pool is among the actions, and the menu holds Rename, Copy to a course and Delete test…

#### Scenario: Renaming

- **WHEN** a teacher chooses Rename in the menu, enters `HTTP Basics` and saves
- **THEN** the title reads `HTTP Basics` without a reload, and no name field stays on the page

#### Scenario: The explanation of Preview

- **WHEN** a teacher moves the mouse over Preview
- **THEN** a tooltip says that it opens in a new window and nothing is saved or submitted, and no such sentence stands on the page

### Requirement: A test's sittings are listed as a table

A test's page SHALL list its sittings as a table with one row per sitting. The columns SHALL be:
- the date and time;
- the duration;
- who: the whole class, or the names, with the retakes marked;
- the state;
- the sitting's actions: Live view, Class screen while the sitting is not over, Change and Delete while it is scheduled, and Reschedule once it is over, as the server allows.

A make-up SHALL be named as such in its first column. What is done to a sitting SHALL be answered in or directly below its row.

While the test has a sitting that is over, at least one participant of the course has not written it, and no make-up is planned that is not over, the table SHALL end with a row "Make-up for n students". That row SHALL name those students and offer "Plan make-up", which opens the form for a make-up. Without such a row, the page SHALL offer planning a make-up below the table as before, for retakes.

#### Scenario: Two students missed the test

- **WHEN** a teacher opens a test whose sitting for the whole class of 22 is over, with 20 submitted, and Kainz and Haas have not started
- **THEN** the table shows the sitting with its date, 25 min, whole class and "over · 20 submitted", and a second row "Make-up for 2 students" naming Kainz and Haas with "Plan make-up"

#### Scenario: A refused change of a sitting

- **WHEN** the server refuses a change of a scheduled sitting
- **THEN** the reason is shown at that sitting's row

### Requirement: The live view shows one line per participant and filters by its counts

In the live view of an online sitting, every participant SHALL take one line of the table. The columns SHALL be:
- student;
- status;
- time left;
- clean share;
- sign;
- grade;
- browser;
- note;
- a menu.

The **sign** column SHALL show one short mark for the participant's suspicious signs, tick rate down and refused browsers, in this order:
1. a sign that is current;
2. otherwise the sign with the most time;
3. otherwise full screen not available or a refused browser.

When there are more signs, a count such as "+2" SHALL be added. The mark's tooltip SHALL list every sign with its figures. The **browser** column SHALL show the bound browser shortened, as before. The row's **menu** SHALL hold:
- Details, which shows in place every figure of the participant: the focus log, each suspicious sign, the tick rate, and the bound and refused browsers with their full strings;
- Unbind browser, while the attempt is open;
- Note;
- for an admin, Delete attempt.

Above the table, the counts SHALL be filter chips: All, Flagged, Writing, Not started and Submitted, each with its number. Choosing one SHALL show only those participants, and the table SHALL say how many of how many it shows. The choice SHALL NOT be stored. A participant is **flagged** while they write and one of these holds: a sign is current; their row carries the amber stripe; their clean share's bar is not green. A flagged participant SHALL be counted under Flagged and under Writing.

The table's header SHALL stay in view below the module bar while the page scrolls. Up to 700 px the view SHALL show one card per participant instead of the table, in the same order. Each card SHALL show the name, the time left, the sign mark and the clean share, and its menu.

#### Scenario: Fifteen at a glance

- **WHEN** a teacher opens the live view of an open sitting of 22 students at 1440×900, with the corpus sidebar folded
- **THEN** at least fifteen participants are visible without scrolling, and the flagged ones stand on top

#### Scenario: Only the flagged

- **WHEN** three of ten writing students are flagged and the teacher chooses the chip "Flagged 3"
- **THEN** only those three are shown, and the table says "3 of 22 shown"

#### Scenario: The details of a row

- **WHEN** a teacher chooses Details in the menu of a student who was out of full screen 11 times for 4 min 55 s and whose tick rate was down once
- **THEN** the row shows both figures with their explanations and the full browser string, and the sign column itself still holds one line

#### Scenario: On a phone

- **WHEN** a teacher opens the live view at 390 px
- **THEN** the first screen shows cards, the flagged ones first

## MODIFIED Requirements

### Requirement: A course lists its tests

Each course SHALL have a list of its tests, reachable from the module bar, showing per test its name, number of questions, its sittings with their windows and their state (scheduled, open, over), and how many participants have submitted. From the list a teacher SHALL open a test's sittings, the live view of any sitting in every state (scheduled, open and over), and the questions of its snapshot. The view for the class SHALL be linked only for a sitting that is not over. A student SHALL NOT reach the list.

The list SHALL be called "Tests and projects", as SHALL the tab of the module bar that leads to it, since it also lists the course's projects. When the list shows several courses, a course without a test SHALL take one line: its name, that it has no test yet, and New test. Its projects SHALL follow as before.

The tests SHALL be listed newest first. Tests without a sitting SHALL come first, the most recently created first. All other tests SHALL follow, ordered by the start of their first sitting, latest first. A make-up SHALL NOT move a test.

Each test's row SHALL be coloured by where the test stands:
- **open right now** while any of its sittings is open (an offline sitting once started), whatever its other sittings are;
- otherwise **done** once it has sittings and every one is over;
- otherwise **within the next 6 days** while a sitting that is not over opens on a calendar day at most six days after today, both days taken in the school's time zone (Europe/Vienna) and the time of day not counting - a sitting later today included, and so is a planned offline sitting past its time that has not been started;
- otherwise **later, or no sitting yet**.

The colour SHALL NOT be the only carrier: each row SHALL name its state in words (as its tooltip), and a legend above the list SHALL show the four states with their colours. The marked row SHALL keep its own highlight over the colour, and the row's colour SHALL still be visible at its edge.

#### Scenario: The course's tests

- **WHEN** a teacher opens the online tests of `WMC 4BHIF 2026/27`
- **THEN** every test of that course is listed with its sittings and the count of submitted attempts, and no test of another course appears

#### Scenario: A sitting that is over

- **WHEN** a teacher opens the online tests of a course whose test's only sitting ended yesterday
- **THEN** that sitting links its live view, and does not link the view for the class
- **AND** the test's row is marked as done

#### Scenario: Newest first

- **WHEN** a course has a test without a sitting, a test whose first sitting was last week and a later make-up next month, and a test whose first sitting is tomorrow
- **THEN** the list shows the test without a sitting first, then the test of tomorrow, then the test of last week

#### Scenario: A test being written right now

- **WHEN** one of a test's sittings is open and a make-up is scheduled for next week
- **THEN** its row is marked as open right now, not as within the next 6 days

#### Scenario: The next test

- **WHEN** a test's only sitting opens in three days
- **THEN** its row is marked as within the next 6 days
- **AND** a test whose only sitting opens in ten days is marked as later

#### Scenario: Next week's test on the same weekday

- **WHEN** a teacher looks at the list on Monday at 10:00 Vienna time, and one test's only sitting opens next Monday at 08:00 and another's on Sunday at 23:00
- **THEN** the test of next Monday is marked as later
- **AND** the test of Sunday is marked as within the next 6 days

#### Scenario: A test later today

- **WHEN** a test's only sitting opens today at 23:00 Vienna time and it is 08:00 now
- **THEN** its row is marked as within the next 6 days

#### Scenario: A class's courses without tests

- **WHEN** a teacher opens the tests of a class with four courses, two of which have no test
- **THEN** each of those two takes one line with its name, "no test yet" and New test, and the page and its tab read "Tests and projects"

### Requirement: Teachers follow a sitting live

A teacher SHALL be able to open a sitting's live view before it opens. During the sitting the teacher SHALL see, per participant: not started, writing (with remaining time), or submitted; focus losses; the suspicious signal (manipulated browser, hidden by timing, out of full screen, full screen not available, without heartbeat); the tick rate; and refused devices. The status, the time left and a short mark of the signs SHALL stand in the participant's line, and every figure SHALL be in the participant's details. The view SHALL be pushed to the teacher's browser as changes happen, over a stream that requires the teacher's authenticated session and is separate from the unauthenticated hot-reload channel. Exam data SHALL NOT be sent over the hot-reload channel. The stream SHALL be re-checked against the session while it is open and SHALL end when the session no longer acts as a teacher. When the stream cannot be kept open, the view SHALL keep updating by fetching snapshots, without reloading the page.

The participants SHALL always be ordered by what needs the teacher: flagged participants first, then the others who write, then those not started, those submitted last. Flagged is defined in "The live view shows one line per participant and filters by its counts". Within each of these groups they SHALL be ordered by their clean share (lowest first), and then by name. Participants who have not started have no clean share and SHALL be ordered by name. There SHALL be no choice of order. The order SHALL follow the figures as they change, but SHALL NOT move the rows while the mouse is on a button in the table or a note of it is being written.

The head of the view SHALL take at most two lines above its actions:
- the live state, the window, the latest end and the server's time;
- the test, the course and the duration.

#### Scenario: Ordered by focus

- **WHEN** two students write, one of them with a lower clean share than the other, both bars green, one student writes and is away right now, two have not started and one has submitted
- **THEN** the student away right now is listed first, then the student with the lower clean share, then the other writer, then those not started by name, and the submitted student last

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

In the live view of an online sitting, the row of a participant who has submitted SHALL be coloured green (good), following the module's row colours (`exam-ui-conventions`). It SHALL no longer be shown faded. The rows of participants who have not started SHALL stay neutral, and so SHALL those of participants who are writing, except while a sign is current. While a writing participant is **right now** away by the focus log, hidden by timing, out of full screen or with tick rate down, their row SHALL be tinted red (bad), without pulsing or any other animation. The tint SHALL end as soon as none of these is current any more. Away by the focus log is current from the moment it is reported until the student is back. The other three are current while the latest heartbeat counted its span in them. The view learns of them at the latest with its next regular update, every 5 seconds or so. The red tint SHALL NOT change the status or the grade, and SHALL NOT appear on the view for the class. A participant's row that carries the suspicious signal (manipulated browser, hidden by timing, out of full screen, full screen not available, or without heartbeat) or a tick rate down SHALL show an amber stripe at its left edge, without a tint, on top of the colour of its status. The stripe SHALL only flag the row. It SHALL NOT change the status or the grade, and SHALL NOT appear on the view for the class. Tint and stripe SHALL count for the order only through the group of flagged participants. A legend SHALL name the green row, the red row and the amber stripe. It SHALL stand behind the help control at the table, folded away at first (`exam-ui-conventions`). The cards up to 700 px SHALL carry the same colours and stripe.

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
- **AND** as soon as they are back, the row is neutral again; leaving the page alone draws no amber stripe, which only the suspicious signal and a tick rate down do

#### Scenario: Out of full screen right now

- **WHEN** a writing student leaves full screen with Esc and keeps writing on the page
- **THEN** their row turns red at the latest a few seconds after the next heartbeat, and turns neutral again once a heartbeat finds them back in full screen

#### Scenario: Tick rate down right now

- **WHEN** a writing student's latest heartbeat counted its span as tick rate down
- **THEN** their row is red until a heartbeat counts a normal span

#### Scenario: The legend

- **WHEN** a teacher opens the live view for the first time and opens the help at the table
- **THEN** the legend names the green row, the red row and the amber stripe

### Requirement: Teachers note participants in the live view

In the live view of a sitting, every participant's row SHALL hold a note for teachers: a text of up to 4000 characters, kept as it was entered, line breaks included. A student and a test SHALL have at most one such note. It SHALL belong to the student and the test, not to one sitting: the live view of any sitting of that test, a make-up sitting included, SHALL show the same note, and it SHALL stay there after the sitting is over.

The row of an online sitting SHALL show a note mark, filled while a note exists, with the note on mouse-over. The mark SHALL be at least 24 × 24 px. Choosing the mark, or Note in the row's menu, SHALL open a popover at the row with a field that takes line breaks. Escape or a click outside SHALL close it. Closing it by key SHALL put the focus back on the mark. The attendance table of an offline sitting SHALL keep its note field in the row. The field SHALL be saved as it changes, with the same marking of saving, saved and refused as the fields of the sheet. A text that is empty or consists only of white space SHALL remove the note. A text longer than 4000 characters SHALL be refused, and the stored note SHALL stay as it was. Any teacher SHALL be able to write and remove it. A note one teacher saves SHALL reach every other open live view of that test as the view updates, and its mark SHALL follow.

The note SHALL be shown to teachers only. It SHALL NOT be sent to a student by any route, page or API, including their attempt page, their Exams page and their results. It SHALL NOT appear on the view for the class. It SHALL be kept apart from the cell note of the test's column in the sheet, and neither SHALL change the other. It SHALL count in no calculation: it SHALL NOT change the order of the rows, a participant's status, the row's colour or stripe, the score, the grade or any proposal.

#### Scenario: A note during the sitting

- **WHEN** a teacher chooses the note mark in a writing student's row and enters "Looked at the neighbour's screen twice\ncheck against Huber"
- **THEN** the note is saved with its line break, the row's note mark is filled and shows the note on mouse-over, and the row stays where it was in the order while the popover is open

#### Scenario: A second teacher sees it

- **WHEN** two teachers have the live view of the same sitting open, and one of them saves a note
- **THEN** the other's view shows the filled mark with the note without being reloaded

#### Scenario: After the sitting

- **WHEN** a teacher opens the live view of a sitting that ended a week ago
- **THEN** each participant's note is shown and can still be changed

#### Scenario: In the make-up sitting

- **WHEN** a student has a note in the first sitting of a test and is a participant of its make-up sitting
- **THEN** the make-up sitting's live view shows the same note in their row

#### Scenario: The student does not see it

- **WHEN** a student who has a teacher note writes, submits and then opens their Exams page and their results
- **THEN** no response to that student contains the note's text, and no page shows that a note exists

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown during a sitting in which participants have notes
- **THEN** it shows no note and no sign of one

#### Scenario: Apart from the sheet

- **WHEN** a student has a teacher note for a test and a cell note in that test's column of the sheet
- **THEN** the sheet shows only the cell note, the student's results show only the cell note, and the live view shows only the teacher note

#### Scenario: Emptying the note

- **WHEN** a teacher replaces a note with white space only
- **THEN** the note no longer exists and the mark is empty

#### Scenario: A note that is too long

- **WHEN** a teacher enters a note of 4001 characters
- **THEN** it is refused with the reason, and the row keeps the note it had

#### Scenario: A student cannot write one

- **WHEN** a request from a student's session, or without a session, writes a teacher note
- **THEN** it is refused and nothing is written

### Requirement: The live view shows the browser an attempt is bound to

The server SHALL record the browser string (the `User-Agent` request header) of the browser an attempt is bound to, at the start of the attempt and whenever an unbound attempt binds to the next browser that opens it. It SHALL record the browser string of every browser that is refused. A browser string longer than 512 characters SHALL be cut to 512.

For each participant with an open attempt, the teacher's live view SHALL show a column "Browser" with the bound browser shortened to browser name, major version and operating system. The full browser string SHALL be available both on mouse-over and in the participant's details, which can be opened by touch and keyboard and show it in place, without a browser dialog. An attempt bound before its browser string was recorded SHALL show "unknown". An unbound attempt SHALL show that it waits for the next browser, and SHALL show the newly bound browser as soon as one opens it, without the page being reloaded. The refused browsers SHALL count in the sign mark. The details SHALL show the number of refusals and the shortened and full string of the most recently refused browser.

The action that lifts the binding SHALL be called "Unbind browser", SHALL stand in the participant's menu and SHALL take effect on a single click, without confirmation. The browser strings SHALL NOT be shown to students, SHALL NOT appear on the class screen, and SHALL be kept and deleted together with their attempt.

#### Scenario: A student writes in Firefox on Windows

- **WHEN** a student starts an attempt in Firefox 131 on Windows and the teacher opens the live view
- **THEN** the student's row shows `Firefox 131 · Windows` under "Browser", and the full browser string on mouse-over

#### Scenario: The full string on a tablet

- **WHEN** the teacher follows the sitting on a tablet and taps Details in a student's menu
- **THEN** the full browser string is shown in place, and closing the details hides it

#### Scenario: Unbinding and re-binding

- **WHEN** the teacher chooses "Unbind browser" in a student's menu, and the student then opens the attempt in Chrome on Android
- **THEN** no confirmation is asked, the browser cell first says the attempt waits for the next browser, and then shows `Chrome 130 · Android` without the teacher's page being reloaded

#### Scenario: An attempt from before the change

- **WHEN** an attempt was bound before browser strings were recorded
- **THEN** its browser cell shows "unknown"

#### Scenario: A refused browser

- **WHEN** the same account opens a bound attempt from Safari on iOS
- **THEN** the request is refused, the student's sign mark counts the refused browser, and the details show `1 refused` and `Safari 18 · iOS`

#### Scenario: Nothing reaches the students

- **WHEN** the class screen of the sitting is shown and a student reads their own attempt
- **THEN** neither contains any browser string

### Requirement: The live view explains its columns and figures on mouse-over

Every column header of the live view's participant table, every entry of its legend, every filter chip, and every figure in its cells and in a participant's details SHALL carry an explanation shown on mouse-over. The figures are the status, the time left, the clean share, the focus log, each suspicious sign, the tick rate and "Tickrate Down!", and the grade, and the bound and refused browsers. The sign mark SHALL list in its tooltip every sign it stands for, each with its explanation. The explanation SHALL say in the reader's language what is measured and how it is counted. For a time it SHALL say whether it is a sum of stretches, and for a count that it counts stretches. Where a stretch can belong to several signs, it SHALL say that each stretch counts in one of them only. For the figures that are only signals it SHALL say that they never change the grade. An element with an explanation SHALL be recognisable as such. The explanations SHALL NOT appear on the view for the class.

#### Scenario: The teacher hovers a suspicious sign

- **WHEN** a teacher moves the mouse over "out of full screen 11×, 4 min 55 s" in a participant's details
- **THEN** a tooltip explains that this counts the stretches in which the page had focus but was not in full screen, that the time is their sum, that a stretch already counted as away or hidden by timing is not counted here, and that it does not change the grade

#### Scenario: The teacher hovers a sign mark

- **WHEN** a teacher moves the mouse over the sign mark "2× out of full screen · 18 s +1" of a participant whose tick rate was also down
- **THEN** the tooltip lists both signs with their figures and their explanations

#### Scenario: The teacher hovers the clean column

- **WHEN** a teacher moves the mouse over the header "Clean"
- **THEN** a tooltip explains that the bar shows the share of the attempt so far without any of the four signs, and what its colours mean

#### Scenario: Explanations in German

- **WHEN** a teacher whose language is German moves the mouse over a figure
- **THEN** the explanation is in German
