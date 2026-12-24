# online-test Specification

## Purpose
Defines the online multiple-choice test from its assembly to its grade: tests, sittings and make-ups, the attempt a student writes, how it is graded and timed, what keeps it from being cheated, and what the teacher sees while it runs.

## Requirements

### Requirement: A test is assembled by hand and snapshots its questions

A teacher SHALL create a test for a course by choosing questions from the pool, in the question browser, with that course chosen in the module bar, and giving the test a name. A retired question SHALL NOT be offered. Creating the test SHALL record the question's usage for that course. A test without a question SHALL be refused at creation.

A test begins when its first sitting opens, or when its first attempt starts if that is earlier. Until it begins, the test SHALL show, preview and hand out its questions exactly as the pool currently holds them: texts, answers, correct flags and images in both languages. When it begins, the test SHALL fix a snapshot of its questions as they are at that moment. From then on, editing, retiring or deleting a pool question SHALL NOT change the test, its attempts or any grade derived from it, unless a teacher explicitly takes over a correction of the question (`written-test-correction`). Such a correction SHALL reach only the attempts that start afterwards. Make-up sittings SHALL use the same snapshot, with every correction taken over until they start. Every student SHALL get all of the test's questions, each in the version current when their attempt starts.

#### Scenario: A question is edited after the test

- **WHEN** a pool question is edited after a test containing it was written
- **THEN** the test, its attempts and their grades are unchanged

#### Scenario: A question is edited before the sitting

- **WHEN** a teacher corrects a question in the pool that is part of a test whose first sitting opens next week
- **THEN** the test's page and its preview show the corrected question at once, and the students write the corrected version

#### Scenario: An edit while the sitting is open

- **WHEN** a pool question is edited while the first sitting of a test containing it is open, before any student has started
- **THEN** the test keeps the version it had when the sitting opened, and every student, including those in a later make-up, writes that version

#### Scenario: A correction taken over for the make-up

- **WHEN** a pool question of a written test is corrected after the first sitting, and a teacher takes over the correction before the make-up
- **THEN** the make-up's students write the corrected version, and the first sitting's attempts keep theirs

#### Scenario: Assembling for a course

- **WHEN** a teacher with `WMC 4BHIF 2026/27` chosen in the bar ticks four questions in the browser and creates the test `HTTP caching`
- **THEN** the course has the test `HTTP caching` with those four questions, and each of them shows the usage `WMC 4BHIF` in the browser

#### Scenario: No course chosen

- **WHEN** a teacher browses the pool with no course chosen in the bar
- **THEN** the browser offers no way to create a test

### Requirement: A test can be changed only until it is first written

Until the first attempt of a test has started, a teacher SHALL be able to rename it, change its questions and delete it. Changing the questions SHALL take the pool's current version of the chosen ones, and SHALL accept a retired question the test already holds. Deleting SHALL remove its usage records and its sittings. Once an attempt has started, the test's choice of questions SHALL NOT change and the test SHALL NOT be deleted; renaming SHALL remain possible, and so SHALL taking over a correction of one of its questions as a new version (`written-test-correction`).

If rescheduling or deleting sittings leaves a test with no attempt and no sitting that has opened, the test SHALL drop its snapshot, take the pool's current version of its questions and follow the pool again. A question deleted from the pool in the meantime SHALL no longer be part of the test.

Discarding the test while its first sitting is open (`exam-record-maintenance`) SHALL leave it with no attempt and no sitting. It SHALL then follow the pool again in the same way, and the teacher SHALL again be able to rename it, change its questions, delete it and schedule a new sitting for it, as for a test that was never started.

#### Scenario: Deleting a written test

- **WHEN** a teacher deletes a test of which one student has started an attempt
- **THEN** it is refused, and the test, the attempt and the gradebook are unchanged

#### Scenario: Swapping a question of a written test

- **WHEN** a teacher tries to swap a question of a test of which one student has started an attempt
- **THEN** it is refused, and the test holds the questions it held

#### Scenario: Correcting a test before the sitting

- **WHEN** a teacher swaps one question of a test whose sitting has not yet opened
- **THEN** the test holds the new question as the pool has it, and the swapped-out question no longer shows that usage

#### Scenario: A sitting set again with all its attempts

- **WHEN** an admin reschedules the only sitting of a test to next week, deleting its attempts, and a question of the test was edited in the pool after the sitting had opened
- **THEN** the test shows the edited question and follows the pool again until the new sitting opens

#### Scenario: A make-up rescheduled while the first sitting has attempts

- **WHEN** a teacher reschedules a make-up sitting of a test whose first sitting has submitted attempts
- **THEN** the test keeps its snapshot

#### Scenario: A discarded test is editable again

- **WHEN** a teacher discards a test whose open sitting has two attempts, and then swaps one of its questions and renames it
- **THEN** both changes are saved, the test holds the new question as the pool has it, and the test has no sitting

#### Scenario: A discarded test follows the pool

- **WHEN** a question of a test was edited in the pool after the test's sitting had opened, and the teacher then discards the test
- **THEN** the test shows the edited question

#### Scenario: A discarded test can be deleted

- **WHEN** a teacher deletes a test they have just discarded
- **THEN** the test is gone, together with its usage records

### Requirement: A test without questions cannot be scheduled or written

A test SHALL be allowed to lose its last question when that question is deleted from the pool before the test begins. Such a test SHALL remain, with its name and its sittings. Scheduling a sitting for it SHALL be refused. A student SHALL NOT be able to start it, and the refusal SHALL say that the test has no questions. The test's page and the course's list of tests SHALL show that it has no questions. Once a teacher gives it questions again, it SHALL behave like any other test.

#### Scenario: The only question deleted

- **WHEN** a teacher deletes from the pool the only question of a test that has a sitting next week
- **THEN** the test remains without questions, its page says so, and the sitting stays scheduled

#### Scenario: Scheduling an empty test

- **WHEN** a teacher schedules a sitting for a test without questions
- **THEN** it is refused with the notice that the test has no questions

#### Scenario: Starting an empty test

- **WHEN** a student opens the start of a test without questions during an open sitting
- **THEN** no attempt is created, and the student is told that the test has no questions

#### Scenario: Questions added again

- **WHEN** a teacher chooses two questions for the empty test before its sitting opens
- **THEN** students can start the test in that sitting and get both questions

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

### Requirement: A sitting sets the window and the duration

A test SHALL be written in one or more sittings. A sitting SHALL have a start window (from, to), an attempt duration, and its participants. The start window is the time in which a participant can start their attempt; it SHALL NOT limit how long an attempt runs. The duration SHALL be between 1 and 600 minutes and MAY be longer than the start window. The start window SHALL open before it closes and SHALL close in the future when the sitting is scheduled or changed. Only students on the course's roster who have not left SHALL be participants. A make-up sitting SHALL use the same duration and the same rules. A participant SHALL be offered a test they have not started only while the start window of a sitting they participate in is open. A participant who has started SHALL see the test until they have submitted or their deadline has passed, also after the start window has closed. The test SHALL be shown in the course's language.

The participants of the first sitting SHALL be the whole roster or the students the teacher chooses. The participants of a make-up sitting SHALL NOT be chosen. They SHALL be every student on the roster who has not left and has no attempt of the test, together with the students the teacher has marked to write the test again (retakes). Until the make-up's start window opens, its participants SHALL follow the roster and the attempts as they stand: a student who joins the roster, or who does not start in an earlier sitting, SHALL become a participant without the teacher doing anything, and a student who starts an attempt in another sitting SHALL stop being one. When the start window opens, the participants SHALL be fixed, and a student who has an attempt in the make-up SHALL stay a participant of it. A make-up MAY be planned before the first sitting is over.

The form for a make-up SHALL NOT offer a choice of participants. It SHALL say that the make-up is for everybody who has not written the test yet, and SHALL list, by name, the students on the roster who already have an attempt and are therefore not participants. Each of them SHALL carry a box that marks them as a retake. Retakes SHALL be changeable until the make-up's start window opens. A student marked as a retake who leaves the roster SHALL no longer be one. Wherever a make-up names its participants, retakes SHALL be marked as such.

Stored sittings SHALL NOT be converted: the window a sitting was stored with SHALL be read as its start window. A make-up whose start window had opened before this rule applied SHALL keep its participants. A make-up still ahead SHALL get its participants by this rule.

#### Scenario: Duration longer than the window

- **WHEN** a teacher creates a sitting with a start window from 10:05 to 10:15 and a 20-minute duration
- **THEN** it is accepted

#### Scenario: A start window that does not open before it closes

- **WHEN** a teacher creates a sitting whose start window opens at 10:15 and closes at 10:15
- **THEN** it is refused

#### Scenario: Not started when the start window closes

- **WHEN** the start window of a sitting closes at 10:15 and a participant has not started
- **THEN** from 10:15 that participant is no longer offered the test, and a request to start it is refused

#### Scenario: Started before the start window closes

- **WHEN** a participant started a 20-minute attempt at 10:14 and the start window closed at 10:15
- **THEN** at 10:20 the participant still sees the test with their answers and about 14 minutes remaining

#### Scenario: A make-up

- **WHEN** two of 24 students did not start in the first sitting and a teacher plans a make-up without marking a retake
- **THEN** exactly those two can start the test during its start window, with the same duration as the first sitting, and the form named the 22 others as having written

#### Scenario: A student joins the class before the make-up

- **WHEN** a make-up is planned for next week and a student is added to the roster two days later
- **THEN** that student is a participant of the make-up when its start window opens

#### Scenario: Missed the first make-up too

- **WHEN** a student did not start in the first sitting nor in a first make-up, and the teacher plans a second make-up
- **THEN** the student is a participant of the second make-up

#### Scenario: Planned before the first sitting

- **WHEN** a teacher plans a make-up before the first sitting has opened, and a student then submits in the first sitting
- **THEN** that student is no longer a participant of the make-up, and the form lists them as having written

#### Scenario: Fixed when the start window opens

- **WHEN** the start window of a make-up has opened and a student is then added to the roster
- **THEN** that student is not a participant of the make-up

#### Scenario: A retake

- **WHEN** a teacher plans a make-up and marks a student who submitted in the first sitting as a retake
- **THEN** that student can start the test during the make-up's start window, and the make-up's participants show them as a retake

#### Scenario: A retake taken back

- **WHEN** a teacher unmarks a retake before the make-up's start window opens
- **THEN** that student is no longer a participant, and their first attempt and result are unchanged

#### Scenario: Choosing participants of a make-up

- **WHEN** a request plans a make-up for a list of chosen students
- **THEN** it is refused

### Requirement: One attempt per student and test, resumed on reload

A student SHALL have at most one attempt per test across all sittings. Opening the test SHALL start the attempt and record its start time on the server. Reloading or reopening the page SHALL resume the same attempt with its saved answers and the remaining time, never start a new one.

A student who is a retake of an open make-up and has not started in it SHALL be able to start a new attempt in it. Starting it SHALL delete their earlier attempt, with its answers and its review, in the same step that creates the new one. From then on only the new attempt SHALL count, in the test's column and everywhere else. Until it starts, the earlier attempt SHALL stay and count. A retake whose earlier attempt is still running SHALL NOT start a new one; opening the test SHALL resume the running attempt, as a reload does. A retake who never starts SHALL keep their earlier attempt and its result. The teachers' note on the student and the notes on their field in the test's column SHALL stay.

#### Scenario: Reload during the test

- **WHEN** a student reloads the page three minutes into a 10-minute attempt
- **THEN** the page shows their saved answers and about seven minutes remaining

#### Scenario: A second attempt

- **WHEN** a student who has submitted requests to start the test in a make-up they are not a retake of
- **THEN** no new attempt is started

#### Scenario: A retake starts

- **WHEN** a student who scored 3 of 10 in the first sitting is a retake of a make-up and starts the test in it
- **THEN** their first attempt is gone, the test's column shows no result for them until they submit, and after they submit with 8 of 10 the column shows 8 of 10

#### Scenario: A retake does not come

- **WHEN** a student is a retake of a make-up and does not start before its start window closes
- **THEN** their first attempt and its result remain

#### Scenario: A retake reloads

- **WHEN** a retake reloads the page during their new attempt
- **THEN** the same new attempt is resumed, and no further attempt is started or deleted

#### Scenario: The first attempt still runs

- **WHEN** a student whose attempt in an overlapping sitting is still running requests to start as a retake in a make-up
- **THEN** no new attempt is started, the running attempt is resumed, and it is unchanged

### Requirement: The server owns the deadline and submits automatically

An attempt's deadline SHALL be its start plus the sitting's duration. The end of the start window SHALL NOT shorten it. Only a teacher's action SHALL change it (`exam-record-maintenance`). The server SHALL accept answers only before the deadline. Every change of answer SHALL be saved to the server as it is made. When the deadline passes, the attempt SHALL be submitted with the last answers saved before it, whether or not the page is still open, and the test SHALL no longer be shown to the student.

#### Scenario: The page is closed

- **WHEN** a student closes the browser two minutes before the deadline
- **THEN** at the deadline the attempt is submitted with the answers saved before closing

#### Scenario: A late write

- **WHEN** a request to save an answer arrives after the deadline
- **THEN** it is refused and the submitted answers are unchanged

#### Scenario: Started late in the window

- **WHEN** a student starts a 20-minute attempt at 10:14 and the start window closes at 10:15
- **THEN** the deadline is 10:34

### Requirement: Questions and answers are shuffled per student, and nothing on the client reveals correctness

The order of questions and the order of answers within each question SHALL be shuffled per attempt on the server. The client SHALL receive the question text and the answer texts in that order, one question at a time as the attempt reaches it, each answer identified by a random token valid for this attempt only. No response to a student SHALL contain correct flags, the original answer order, or anything from which either can be derived while the sitting of their attempt is open, before or after their submission. The one exception is the student's own review of their submitted attempt once its sitting is over (`exam-attempt-review`). The text stating how many answers are correct SHALL be preserved.

#### Scenario: Two neighbours

- **WHEN** two students write the same test
- **THEN** they see the questions in different orders with high probability, and the same answer carries different tokens for each

#### Scenario: Reading the page

- **WHEN** a student inspects every response the writing page received
- **THEN** none contains which answer is correct

#### Scenario: Submitted early

- **WHEN** a student has submitted while the sitting's window is still open and inspects every response they receive
- **THEN** none contains which answer is correct

### Requirement: Grading is server-side and all-or-nothing

At submission the server SHALL grade each question as 1 if the set of chosen answers equals the set of correct answers and 0 otherwise, for the version of the question the attempt holds and by that version's treatment (`written-test-correction`): an earlier version that counts as correct scores 1, and one that counts by the corrected solution is graded by the current version's correct answers. The attempt's points SHALL be the sum of the weights of the questions that scored, out of the total weight of the versions the attempt holds, and the server SHALL store the attempt's fraction (points over total weight). When a correction, a treatment or an earlier version's weight changes, every submitted attempt holding that version SHALL be graded again. That fraction SHALL be the student's result in the test's column of the online-test category of the course's gradebook (`gradebook-sheet`). The column SHALL be dated by the start of the test's first sitting, which decides its semester, including for results from a later make-up. A participant who never started an attempt SHALL have no result in the column, not a zero. After submission the student SHALL see their points out of the total weight and their grade. They SHALL NOT see which answers were correct until the sitting of their attempt is over, and then only in their review (`exam-attempt-review`).

#### Scenario: One correct answer missed

- **WHEN** a `multichoiceset` question has correct answers A and C and the student chose only A
- **THEN** the question scores 0

#### Scenario: After submission

- **WHEN** a student has submitted 3 of 4 correct in a test whose questions all weigh 1
- **THEN** they see 3/4 and the grade for 0.75, and no answer is marked correct or wrong

#### Scenario: A weighted question

- **WHEN** a test has four questions weighing 1, 1, 1 and 3, and a student answered only the three questions of weight 1 correctly
- **THEN** they have 3/6, and their result is 0.5

#### Scenario: Into the sheet

- **WHEN** a student's attempt at `HTTP caching`, whose first sitting started on 2026-12-01, is submitted with 3 of 4
- **THEN** the course's sheet shows 0.75 for that student in the online-test column `HTTP caching` dated 2026-12-01, and the winter-semester proposal includes it

#### Scenario: Absent and no make-up

- **WHEN** a participant never opened the test and the sitting is over
- **THEN** their field in the test's column is empty, and their online-test category is computed without it

### Requirement: An attempt is bound to the device that started it

An attempt SHALL be bound to the browser that started it. A request for the same attempt from another browser SHALL be refused and shown to the teacher, until the teacher releases the attempt to a new browser in the live view. A restart of the server SHALL NOT, by itself, lock a student out of their own attempt.

#### Scenario: Someone at home logs in as the student

- **WHEN** a student is writing in class and the same account opens the test on another device
- **THEN** the other device is refused, and the live view shows the refused device for that student

#### Scenario: The student's laptop fails

- **WHEN** the teacher releases a student's attempt in the live view
- **THEN** the student can resume it on another device with the saved answers and the remaining time

#### Scenario: Server restart during a sitting

- **WHEN** the server restarts during a sitting and the student logs in again on the same browser
- **THEN** the student resumes their attempt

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

### Requirement: An attempt is written in full screen

An online test SHALL only be started with one button, labelled "Start the test in full screen". The button SHALL put the page into full screen and then start the attempt. There SHALL be no other way to start an attempt, and this SHALL hold for every sitting, with no setting to turn it off. Before the button the student SHALL read that they are to stay in full screen and not switch tabs until they have finished and submitted, as anything else may look suspicious. The teacher SHALL NOT need to announce full screen, and the live view SHALL NOT ask them to.

A resumed attempt SHALL show its questions only after the student has pressed "Continue in full screen". The remaining time SHALL keep running in the meantime, as the server owns the deadline. When the page leaves full screen during an attempt, it SHALL show a bar with a "Back to full screen" button. The bar SHALL NOT cover the questions or prevent answering or submitting.

If the browser refuses full screen, the attempt SHALL start or resume anyway, and the attempt SHALL be flagged as **full screen not available**. A teacher trying their own test SHALL go through the same button, and nothing SHALL be recorded.

Once the attempt has been submitted, by the student or by the server at the deadline, the page SHALL leave full screen by itself and show the result. A page that is not in full screen at that moment SHALL stay as it is.

A teacher's try SHALL end at the Submit of its last question, as a student's attempt does, and when its countdown runs out, without submitting, saving or grading anything. The page SHALL then leave full screen by itself. In place of a result, it SHALL show that the preview has ended and nothing was submitted, or that the time is up, together with a button to start the preview again. Starting it again SHALL show a freshly shuffled preview behind "Start the test in full screen".

#### Scenario: Starting a test

- **WHEN** a student opens the Exams page during an open sitting
- **THEN** the only control for the test reads "Start the test in full screen", with the request to stay in full screen above it
- **AND** pressing it shows the questions in full screen

#### Scenario: Reload during the attempt

- **WHEN** a student reloads the page during an attempt
- **THEN** the page shows "Continue in full screen" instead of the questions, and the remaining time has gone on
- **AND** pressing it shows the question the attempt is at, with the answer saved for it, in full screen

#### Scenario: Leaving full screen

- **WHEN** a writing student presses Esc
- **THEN** a "Back to full screen" bar appears above the questions, the questions can still be answered, and pressing the button returns to full screen

#### Scenario: A browser without full screen

- **WHEN** a student's browser refuses full screen
- **THEN** the attempt starts and the live view flags it as full screen not available

#### Scenario: Submitting leaves full screen

- **WHEN** a student writing in full screen submits the attempt
- **THEN** the page leaves full screen and shows the points and the grade

#### Scenario: The time runs out

- **WHEN** the deadline passes while the student writes in full screen
- **THEN** the page leaves full screen as soon as it shows the result

#### Scenario: Submitting a teacher's try

- **WHEN** a teacher trying their own test in full screen presses Submit on its last question
- **THEN** the page leaves full screen and says the preview has ended and nothing was submitted, with a button to start it again
- **AND** no attempt, answer or result has been recorded

#### Scenario: The time of a teacher's try runs out

- **WHEN** the countdown of a teacher's try reaches zero while the page is in full screen
- **THEN** the page leaves full screen and says the time is up, with a button to start the preview again

#### Scenario: Starting a teacher's try again

- **WHEN** the teacher presses the button to start the preview again
- **THEN** the test is shown behind "Start the test in full screen" with a newly shuffled order and no answer chosen

### Requirement: The page around an attempt offers no way off it

While the student's own attempt is open, the page SHALL NOT show the sidebar (nav tree, search), the links of the top bar's path (Home and the pages between), the button that opens and closes it, the top bar's buttons on the right (Exams, the switch between teacher and student view, the presentation view and the settings), or the settings menu. The top bar SHALL keep the page title. This SHALL hold for the whole attempt: from its start, behind "Continue in full screen" after a reload, and while the page is out of full screen. A page reloaded during the attempt SHALL be shown without them from the start, so they never appear for a moment. On a content page that places the test element, they SHALL be hidden from the moment the attempt is shown.

While the attempt is open, a corpus change that would reload the page by hot reload SHALL NOT reload it, and the page SHALL NOT reload for it after the attempt either, so the result shown after submitting stays. The page SHALL be current again with the next page the student opens.

Once the attempt has been submitted, by the student or by the server at the deadline, all of them SHALL be shown again, without a reload. When no attempt of the student is running, the page SHALL show them as before.

A teacher's preview of a test SHALL hide the same parts of the page while it shows the test: behind "Start the test in full screen", while the teacher writes, and while the page is out of full screen. A reload of the preview page SHALL show it without them from the start. Once the preview has ended, by Submit or at the end of its countdown, they SHALL be shown again, without a reload. Unlike a student's attempt, a corpus change SHALL still reload the preview page by hot reload, so a teacher who edits the test alongside sees the change.

#### Scenario: Starting a test

- **WHEN** a student on `/exam/my` starts an open test
- **THEN** neither the sidebar nor the buttons on the right of the top bar nor the settings menu are shown, and the top bar shows the page title

#### Scenario: Out of full screen

- **WHEN** a writing student presses Esc
- **THEN** the "Back to full screen" bar appears, and the sidebar and the buttons stay hidden

#### Scenario: Reloading during the test

- **WHEN** a student reloads `/exam/my` while their attempt is running
- **THEN** the page is shown without the sidebar, the buttons and the settings menu from the start, behind "Continue in full screen"

#### Scenario: A corpus change during the test

- **WHEN** the nav tree changes while a student writes
- **THEN** the writing page is not reloaded, and after submitting the result stays on the page

#### Scenario: After the test

- **WHEN** the student submits, or the server submits at the deadline
- **THEN** the sidebar, the buttons on the right of the top bar and the settings are shown again, without a reload

#### Scenario: A teacher's preview

- **WHEN** a teacher opens the preview of their own test, and again after pressing "Start the test in full screen"
- **THEN** neither the sidebar nor the buttons on the right of the top bar nor the settings menu are shown, and the top bar shows the page title

#### Scenario: Reloading a teacher's preview

- **WHEN** a teacher reloads the preview page
- **THEN** the page is shown without the sidebar, the buttons and the settings menu from the start

#### Scenario: A corpus change during a teacher's preview

- **WHEN** the corpus changes in a way that reloads pages by hot reload while a teacher's preview is shown
- **THEN** the preview page is reloaded and shows the test behind "Start the test in full screen", still without the sidebar and the buttons

#### Scenario: After a teacher's preview

- **WHEN** the teacher's preview ends by Submit or at the end of its countdown
- **THEN** the sidebar, the buttons on the right of the top bar and the settings are shown again, without a reload

### Requirement: A page writing in full screen is framed in violet

While a student's own attempt is open and the page is in full screen, the page SHALL show a violet frame around the whole screen. The frame SHALL be there for as long as both hold, and SHALL disappear the moment the page leaves full screen, without a reload. It SHALL come back when the page returns to full screen during the attempt.

The frame SHALL NOT be shown behind "Start the test in full screen" or "Continue in full screen", on the result page after the attempt has been submitted, on any page without an open attempt, or on the handout page of an offline test.

A teacher's preview of a test SHALL show the same frame while it shows the test in full screen. Once the preview has ended, by Submit or at the end of its countdown, the frame SHALL be gone.

The frame SHALL be drawn in the same violet in the light and the dark theme. It SHALL NOT take clicks, and SHALL NOT prevent reading, answering or submitting.

#### Scenario: Writing in full screen

- **WHEN** a student presses "Start the test in full screen" and the questions are shown in full screen
- **THEN** a violet frame runs around the whole screen

#### Scenario: Leaving full screen

- **WHEN** a writing student presses Esc
- **THEN** the frame disappears and the "Back to full screen" bar is shown
- **AND** pressing "Back to full screen" shows the frame again

#### Scenario: Behind the gate

- **WHEN** a student reloads the page during an attempt and sees "Continue in full screen"
- **THEN** no frame is shown until the page is in full screen again

#### Scenario: After submitting

- **WHEN** the student submits, or the server submits at the deadline
- **THEN** the page leaves full screen and shows the result without a frame

#### Scenario: A teacher's preview

- **WHEN** a teacher presses "Start the test in full screen" in the preview of a test
- **THEN** the violet frame is shown while the preview is in full screen, and it is gone once the preview has ended

#### Scenario: An offline sitting's handout

- **WHEN** a present student opens their handout during an offline sitting
- **THEN** no frame is shown, whether or not the browser is in full screen

#### Scenario: The frame does not block the page

- **WHEN** the frame is shown
- **THEN** every answer and the Submit button near the edges of the screen can still be clicked

### Requirement: The tick rate of the writing page is measured and shown

While an attempt is open, the writing page SHALL measure two rates and send them with each heartbeat: the animation frames drawn and the timer ticks run. The server SHALL keep the attempt's **tick rate** as a percentage of the student's own baseline, which it SHALL take from the attempt's first normal heartbeats. The baseline SHALL NOT be a fixed frame rate, because displays run at different rates. When the tick rate is below the threshold, the stretch SHALL count as **Tickrate Down!**, with a count and a total time. A stretch the focus log, hidden by timing or the time out of full screen already counts SHALL NOT also count as tick rate down.

The threshold SHALL be half of the student's own rate. A browser switched into an energy-saving mode during an attempt may read as tick rate down. That is accepted, because the signal only flags the row for the teacher.

The live view SHALL show the tick rate in its own column: the current percentage while writing, and the red warning "Tickrate Down!" with count and total time when it was down. After the attempt the column SHALL show the figures as they stood when it ended. A total time SHALL be formatted like the time away. The tick rate SHALL NOT change the grade, SHALL NOT end, lock or delay the attempt, and SHALL NOT be shown to the student or on the view for the class.

#### Scenario: A normal attempt

- **WHEN** a student writes the whole attempt in full screen without leaving it
- **THEN** the tick-rate column shows a percentage around 100 % and no warning

#### Scenario: The rate drops

- **WHEN** a writing student's page draws at a fifth of its baseline for 40 seconds and then recovers, without leaving full screen or the page
- **THEN** the tick-rate column shows "Tickrate Down! 1×, 40 s" for that student, and the focus figures are unchanged

#### Scenario: A tab switch is not counted as a drop

- **WHEN** a student switches to another tab for 30 seconds
- **THEN** the focus log counts the absence, and the tick rate counts nothing for it

#### Scenario: A different display

- **WHEN** two students write on displays running at 60 Hz and at 144 Hz
- **THEN** both are shown at around 100 %

### Requirement: Signs of a hidden page are flagged beside the focus log, never penalized automatically

While an attempt is open, the writing page SHALL check whether the browser's visibility and focus properties (`document.visibilityState`, `document.hidden`, `document.hasFocus`) are still the browser's own. If one has been replaced or overridden, the page SHALL report it and the server SHALL keep it with the attempt as a **manipulated browser** finding. The finding SHALL name the properties found, and once recorded SHALL stay for the rest of the attempt.

While an attempt is open, the writing page SHALL also send the server a heartbeat every few seconds. The server SHALL decide from the heartbeats, independently of what those properties report, when the page was not visible. Such a stretch SHALL be counted as **hidden by timing**, with a count and a total time, but only while the focus log does not already count the student as away. No stretch SHALL be counted in both. While an attempt is open and no heartbeat has arrived for more than 20 seconds, the attempt SHALL be shown as **without heartbeat**, together with the time since the last one.

While an attempt is open, the server SHALL also keep how often and how long the page was **out of full screen**, but only for stretches the focus log and hidden by timing do not already count. Reloading the page counts as out of full screen until the student continues in full screen. An attempt whose browser refused full screen SHALL carry the **full screen not available** finding instead, which SHALL stay for the rest of the attempt.

Teachers SHALL see these signs in the live view during and after the sitting, as one signal separate from the focus figures. They SHALL NOT change the grade, SHALL NOT end, lock or delay the attempt, and SHALL NOT be shown to the student or on the view for the class. A total time hidden by timing or out of full screen SHALL be formatted like the time away (seconds below one minute, minutes and seconds from then on).

#### Scenario: An extension keeps the page "visible"

- **WHEN** a student's browser runs an extension that makes `document.visibilityState` always answer `visible`, and the student starts an attempt
- **THEN** the live view shows that student's browser as manipulated, naming `visibilityState`, and the focus figures are unchanged

#### Scenario: Another tab despite the extension

- **WHEN** such an extension suppresses every focus and visibility event, and the student spends 90 seconds in another tab in two stretches
- **THEN** the focus log still shows "never left", and the live view shows the student as hidden by timing 2×, 1 min 30 s

#### Scenario: A normal tab switch is not counted twice

- **WHEN** a student without any extension switches to another tab for 30 seconds
- **THEN** the focus log counts the absence, and nothing is counted as hidden by timing or out of full screen

#### Scenario: Out of full screen beside the page

- **WHEN** a student leaves full screen with Esc and keeps writing on the page for 25 seconds before returning to full screen
- **THEN** the live view shows "out of full screen 1×, 25 s" in the suspicious signal, and the focus figures are unchanged

#### Scenario: A clean browser shows no signal

- **WHEN** a student without any extension writes the whole attempt on the page in full screen
- **THEN** the live view shows no suspicious signal for them

#### Scenario: The heartbeat stops

- **WHEN** no heartbeat has arrived from an open attempt for 45 seconds
- **THEN** the live view shows that attempt as without heartbeat for 45 seconds, and the attempt goes on as before

#### Scenario: Nothing reaches the student

- **WHEN** a student whose attempt carries a manipulated-browser finding reads their attempt, their results or the view for the class
- **THEN** none of them mentions the finding, the time hidden by timing, the time out of full screen, the tick rate or the heartbeat

#### Scenario: After the sitting

- **WHEN** a sitting is over and a teacher opens its live view from the test's page
- **THEN** every participant's suspicious signal is shown as it stood when their attempt ended, with no heartbeat warning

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

### Requirement: Tests are not visible after they were written

A test SHALL be hidden from a student once they have submitted or their deadline has passed. Its questions SHALL NOT be retrievable by any student afterwards, except by the attempt's own student in their review once the sitting is over (`exam-attempt-review`). An image of a question SHALL be served to a student only while they have an open attempt whose test contains that question, or while the review of a submitted attempt of theirs showing it is open to them.

#### Scenario: After the sitting

- **WHEN** a student requests a test's questions for writing after their attempt was submitted
- **THEN** the request is refused

#### Scenario: An image during and after the attempt

- **WHEN** a student requests an image of a question in their open attempt, again after submitting while the sitting is still open, and once more after the sitting is over
- **THEN** the first request is served, the second is refused and the third is served

### Requirement: The Exams page hides the student's results while they write

On the student's Exams page (`/exam/my`), the results section, both its heading and its list, SHALL NOT be shown while the student's own attempt is running. This SHALL apply whether the attempt was started on the page or resumed when the page was opened or reloaded. Once the attempt has been submitted, by the student or by the server at the deadline, the page SHALL show the results section again, without a reload. The section SHALL then include the result of the attempt just submitted. The page SHALL show the results whenever no attempt of the student is running. A content page that places a test element and a results element SHALL show both as placed. A teacher's preview of a test SHALL NOT hide anything.

#### Scenario: Starting a test

- **WHEN** a student on `/exam/my` starts an open test
- **THEN** the writing view is shown and the page shows neither the results heading nor the results list

#### Scenario: Reloading during the test

- **WHEN** a student reloads `/exam/my` while their attempt is running
- **THEN** the attempt is resumed and the results are not shown

#### Scenario: Submitting

- **WHEN** the student submits the attempt
- **THEN** the page shows their points and grade, and below them the results again, including this test's result

#### Scenario: Time is up

- **WHEN** the deadline passes while the student's page is open and the server submits the attempt
- **THEN** the page shows the result and the results section again

#### Scenario: No test running

- **WHEN** a student opens `/exam/my` without a running attempt
- **THEN** the open tests and the results are both shown, as before

#### Scenario: A content page with both elements

- **WHEN** a student writes a test from a content page that also places a results element
- **THEN** that results element stays visible

### Requirement: The view for the class keeps its counts current

The view for the class SHALL show how many participants are writing, have submitted and have not started, and SHALL bring those counts up to date within a few seconds of a change, without a reload, for as long as the page stays open. It SHALL show no participant's name and offer nothing to click. It SHALL NOT say how often or by what means it updates: while its updates succeed, it shows no connection line at all. When an update fails, it SHALL say it is waiting for the connection, and SHALL drop that line again with the next update that succeeds. When the session no longer acts as a teacher, it SHALL stop updating and say so.

#### Scenario: A student starts while the board shows the sitting

- **WHEN** the view for the class shows "0 writing · 0 submitted · 2 not started" and a participant starts their attempt
- **THEN** within a few seconds it shows "1 writing · 0 submitted · 1 not started", without the page being reloaded

#### Scenario: A student submits

- **WHEN** a participant who is writing submits while the view for the class is open
- **THEN** within a few seconds that participant is counted as submitted and no longer as writing

#### Scenario: Open for a whole lesson

- **WHEN** the view for the class has been open for longer than the teacher's access token lives and then a participant submits
- **THEN** the view counts that participant as submitted within a few seconds

#### Scenario: Updating normally

- **WHEN** the view for the class is open and its updates succeed
- **THEN** it shows no line about its updates, such as "updating every 5 seconds"

#### Scenario: The connection drops and comes back

- **WHEN** an update of the view for the class fails
- **THEN** it says it is waiting for the connection
- **AND WHEN** a later update succeeds
- **THEN** that line disappears again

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

### Requirement: A sitting is open until its last attempt is over

A sitting of an online test SHALL be scheduled before its start window opens. It SHALL be open from the moment its start window opens until the start window has closed and no attempt in it is still running. It SHALL be over from then on. An attempt is running while it is not submitted and its deadline has not passed. A sitting SHALL therefore be over at the latest at the end of its start window plus the duration, plus any writing time a teacher added. It SHALL be over as soon as the start window has closed and every attempt in it is submitted. Everything that depends on a sitting being open or over SHALL use this meaning, including the list of tests, the live view and the student's review (`exam-attempt-review`).

#### Scenario: Attempts still running

- **WHEN** a sitting's start window closed at 10:15 and one participant's attempt runs until 10:34
- **THEN** the sitting is open until 10:34 and over from then on

#### Scenario: Everybody submitted early

- **WHEN** a sitting's start window closes at 10:15 and every participant who started has submitted by 10:12
- **THEN** the sitting is over at 10:15

#### Scenario: Nobody started

- **WHEN** a sitting's start window closes and no participant started an attempt
- **THEN** the sitting is over at the end of its start window

#### Scenario: In the list of tests

- **WHEN** a sitting's start window has closed but one attempt is still running
- **THEN** the list of tests shows the test as open right now

### Requirement: The live view and the view for the class show the start window and the latest end

The live view and the view for the class of an online sitting SHALL show the sitting's start window and the time at which the time runs out for the last participant. While the start window is open, that time SHALL be the end of the start window plus the duration, or the latest deadline of the attempts still running when a teacher's extension of the writing time put one later. Once the start window has closed, it SHALL be the latest deadline of the attempts still running. Once none is running, the sitting is over and the view SHALL say so. Both SHALL bring these times up to date without a reload when they change, such as when an attempt is submitted, the start window is extended or writing time is added. The live view SHALL keep showing every writing participant's own remaining time, computed from that participant's deadline. The view for the class SHALL show no participant's name and no participant's own time.

#### Scenario: During the start window

- **WHEN** a sitting has the start window 10:05–10:15 and a 20-minute duration, and it is 10:08
- **THEN** the view for the class shows the start window 10:05–10:15 and that the time runs out at 10:35 at the latest

#### Scenario: After the start window

- **WHEN** the start window closed at 10:15, and the two attempts still running end at 10:27 and 10:31
- **THEN** both views show 10:31 as the time the last one's time runs out

#### Scenario: The last one submits

- **WHEN** the attempt ending at 10:31 is submitted at 10:29 while the other one, ending at 10:27, was submitted before
- **THEN** within a few seconds both views show the sitting as over, without being reloaded

#### Scenario: Each participant's time in the live view

- **WHEN** two participants started at 10:06 and 10:14 on a 20-minute sitting, and it is 10:20
- **THEN** the live view shows about 6 minutes left for the first and about 14 minutes left for the second

### Requirement: An online test holds no free-text question

An online test SHALL hold only choice questions (`multichoiceset`, `multichoice`, `truefalse`). While a test is assembled or its questions are changed, the browser SHALL show free-text questions without a box to choose them, with the reason that online tests cannot hold free-text questions. A request that creates an online test with a free-text question, or adds one to it, SHALL be refused, naming the question, and SHALL change nothing. A test begun before a question became a free-text question SHALL keep its snapshot of that question unchanged.

#### Scenario: Assembling with free-text questions in the category

- **WHEN** a teacher with a course chosen in the bar opens a category holding three choice questions and two free-text questions
- **THEN** the three choice questions can be ticked for the test, and the two free-text questions show no box and say that online tests cannot hold them

#### Scenario: A request with a free-text question

- **WHEN** a request creates an online test from two choice questions and one free-text question
- **THEN** it is refused, the free-text question is named, and no test is created

### Requirement: Each question of an online test carries a weight

Each question of an online test SHALL carry a weight, a whole number from 1 to 10, 1 when chosen. A teacher SHALL set it on the test's page, saved as it changes, and the page SHALL show the test's total weight. A weight SHALL be changeable as long as the test's questions are (`A test can be changed only until it is first written`), and SHALL be part of the snapshot from then on. A version added by a correction SHALL be weighted like that, while no attempt holds it. An earlier version of a corrected question SHALL keep a changeable weight from 0 to 10 (`written-test-correction`). A value out of range SHALL be refused and the stored value kept. Every test created before weights existed SHALL hold the weight 1 for every question, and its results SHALL stay as they are.

#### Scenario: Weighting before the sitting

- **WHEN** a teacher sets the weight of one of four questions of `HTTP caching` to 3 before its sitting opens
- **THEN** the test's page shows a total weight of 6

#### Scenario: After the first attempt

- **WHEN** a student has started an attempt at `HTTP caching` and a teacher tries to change a weight
- **THEN** it is refused, and the weight stays as it was

#### Scenario: The weight of an earlier version

- **WHEN** a teacher sets the weight of the earlier version of a corrected question of a written test from 3 to 2
- **THEN** it is saved, and every submitted attempt holding that version is graded again out of its new total

#### Scenario: An old test

- **WHEN** a test was written before weights existed, with a student's 3 of 4
- **THEN** each of its questions has the weight 1, and the student still has 3/4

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

### Requirement: The live view shows a submitted participant's grade

Once a participant of an online sitting has submitted, by their own choice, at their deadline or by "End now", the live view SHALL show their grade in a column "Grade". It is the grade the attempt's points out of its total give on the grading scale, the same the student is shown on submitting. Its tooltip SHALL give the points out of the total. While a participant has not started, the cell SHALL show "–". While a participant is writing, the cell SHALL show their grade so far ("The live view shows a writing participant's grade so far"). The grade SHALL appear without reloading the page, as the view updates. It SHALL be shown to teachers only. Neither the grade nor the points SHALL be sent to the view for the class. The grade SHALL NOT change the order of the rows or the row's colour or stripe.

#### Scenario: A student submits

- **WHEN** a student submits an attempt worth 14.5 of 18 points, and the grading scale gives that a 2
- **THEN** their row in the live view shows the grade 2 within a few seconds, with "14.5 / 18" in its tooltip, no longer set apart as a grade so far

#### Scenario: Submitted at the deadline

- **WHEN** a writing student's time runs out and the attempt is submitted with its saved answers
- **THEN** their row shows the grade of that attempt

#### Scenario: Still writing

- **WHEN** a student is writing
- **THEN** the grade cell of their row shows their grade so far, set apart from a final grade

#### Scenario: Not started

- **WHEN** a participant has not started the test
- **THEN** the grade cell of their row shows "–"

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown while students have submitted
- **THEN** neither the page nor the data it loads contains any grade or points

### Requirement: The live view shows a writing participant's grade so far

While a participant of an online sitting is writing, the live view SHALL show in the Grade column their grade so far: the grade the points of their saved answers out of the attempt's total give on the grading scale, scored by the same rule as on submission. A question without a saved answer SHALL count as wrong, so a participant who has just started shows the lowest grade of the scale. The grade so far SHALL follow every saved answer without reloading the page, within a few seconds. It SHALL be set apart from a final grade (muted and italic) and its tooltip SHALL give the points so far out of the total and say that it is the grade so far, with unanswered questions counted as wrong. Once the attempt is submitted, the cell SHALL show the final grade without that distinction. The grade so far SHALL be shown to teachers only: neither it nor its points SHALL be sent to the view for the class, and the student SHALL NOT be shown it. It SHALL NOT change the order of the rows or the row's colour or stripe. An offline sitting SHALL show no grade so far.

#### Scenario: Just started

- **WHEN** a student starts an attempt of 18 points and has answered nothing yet
- **THEN** their row shows the lowest grade of the scale, set apart as a grade so far, with "0 / 18" in its tooltip

#### Scenario: An answer is saved

- **WHEN** a writing student saves a correct answer to a question of weight 2 and had 6 of 18 points so far
- **THEN** within a few seconds their row shows the grade 8 of 18 points give on the scale, still set apart as a grade so far, with "8 / 18" in its tooltip

#### Scenario: A wrong answer replaces a correct one

- **WHEN** a writing student changes the answer of a correctly answered question to a wrong one
- **THEN** their grade so far drops by that question's points with the next update

#### Scenario: The class does not see it

- **WHEN** the view for the class is shown while students are writing
- **THEN** neither the page nor the data it loads contains any grade or points

#### Scenario: The student does not see it

- **WHEN** a student is writing an online test
- **THEN** the writing page and the Exams page show no grade or points for that attempt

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

### Requirement: A fitting duration is proposed from the number of questions

When a teacher plans the first sitting of an online test, the page SHALL propose as its duration 1.5 minutes for each of the test's questions, rounded up to whole minutes, and SHALL say beside the field that the proposal comes from the number of questions. The teacher SHALL be able to set any other duration allowed. For a first sitting already planned the stored duration SHALL stay; while it can still be changed and differs from the proposal, the page SHALL name the proposal and offer to take it. A make-up SHALL keep the duration of the first sitting.

#### Scenario: Eight questions

- **WHEN** a teacher plans the first sitting of an online test with 8 questions
- **THEN** the form proposes 12 minutes and says that this is for 8 questions

#### Scenario: Rounded up

- **WHEN** the test has 5 questions
- **THEN** the form proposes 8 minutes

#### Scenario: Questions added after planning

- **WHEN** a first sitting is planned with 12 minutes, has not opened, and the teacher adds two questions to the 8 of the test
- **THEN** the sitting keeps its 12 minutes, and its form offers 15 minutes for 10 questions

### Requirement: An attempt is written one question at a time and only forward

The writing page SHALL show exactly one question of the attempt at a time, in the attempt's order, with its answers. Below the question "Next" SHALL lead on to the following question and close the one shown: its answer SHALL be final from then on. The page SHALL offer no way to a closed question and no way to choose which question comes: no list of questions, no button back, and the browser's own way back SHALL NOT show an earlier question. Until the student goes on they SHALL be able to change the answer of the question shown. This SHALL hold for every online test and every sitting, with no setting to turn it off.

On the last question that is still open the button SHALL read "Submit" and SHALL submit the attempt at once, without a second confirmation. "Next" and "Submit" on a question with no answer chosen SHALL ask once, in the button itself, whether to go on without an answer, and SHALL go on at the second press.

The page SHALL say how far the student is in relation to the questions of this test: how many of its questions are closed, of how many, and how many are put off for later. Beside the figures a progress display SHALL show one mark for each question of the test, in the attempt's order, and SHALL tell apart by more than colour the closed questions, the question shown, the questions put off or opened again that still wait, and the questions not yet shown. A mark SHALL be no control: it SHALL NOT lead to its question. Each state SHALL have a name for assistive technology. Before the test starts the student SHALL read that the questions come one at a time and that there is no way back. When the page shows another question it SHALL put the focus on it and tell assistive technology where the student stands.

#### Scenario: The fourth of twelve

- **WHEN** a student who has closed three questions of a test of twelve looks at the writing page
- **THEN** it shows one question, reads "Question 4 of 12", and offers nothing that leads to a closed question

#### Scenario: The progress display

- **WHEN** a student of a test of six questions has closed the first two, put off the third and is at the fourth
- **THEN** the display shows six marks: two as closed, the third as put off, the fourth as the one shown and two as not yet shown, and a click on a mark does nothing

#### Scenario: No way back

- **WHEN** a student presses "Next" on a question and then the browser's back button
- **THEN** the following question is shown and the closed one is not shown again

#### Scenario: Changing the mind before going on

- **WHEN** a student chooses an answer, then another, and presses "Next"
- **THEN** the second choice is the answer of that question

#### Scenario: Going on without an answer

- **WHEN** a student presses "Next" on a question with no answer chosen
- **THEN** the button asks whether to go on without an answer, and only a second press shows the next question

#### Scenario: The last question

- **WHEN** a student who has chosen an answer presses "Submit" on the last open question
- **THEN** the attempt is submitted at once and the page shows the result

### Requirement: A question can be put off once and comes again at the end

Beside "Next" the page SHALL offer "Later" while another question of the attempt is still open. "Later" SHALL keep the answer chosen so far, leave the question open and show the following one. A question put off SHALL come again after every question not yet shown, in the order in which the questions were put off, with the answer kept for it. A question SHALL be put off only once: when it comes again the page SHALL offer no "Later" for it, and it is closed by "Next" or "Submit" like any other. The attempt SHALL be submitted only by the "Submit" of its last open question or by the deadline, so a question put off cannot be skipped by submitting.

#### Scenario: A hard question

- **WHEN** a student puts off the third of five questions and closes the fourth and the fifth
- **THEN** the third comes again, the page says it was put off, the progress display shows its mark as the one shown with the others closed, and its button reads "Submit" with no "Later" beside it

#### Scenario: Two put off

- **WHEN** a student puts off the second and then the fourth of five questions
- **THEN** after the fifth the second comes again, then the fourth

#### Scenario: An answer kept

- **WHEN** a student chooses an answer and presses "Later"
- **THEN** the question comes again with that answer chosen, and the student can change it

#### Scenario: The only one left

- **WHEN** one question of the attempt is still open
- **THEN** the page offers "Submit" and no "Later"

### Requirement: The server serves the current question only and takes no answer for another

An open attempt SHALL have a current question. While an attempt is open, every response to its student SHALL contain the text and the answers of the current question only, with the counts the page shows; it SHALL contain no text, answer or token of any other question, closed, put off or not yet shown. The server SHALL accept an answer only for the current question and SHALL refuse one for any other, leaving the saved answers as they were. Going on and putting off SHALL be steps the server takes: it saves the answer sent with the step, closes or puts off the current question, makes the following one current, and submits the attempt when the step closes the last open question. It SHALL refuse to put a question off a second time or when no other question is open. A step that names a question other than the current one SHALL NOT move the attempt, so a request sent twice moves it once. The student SHALL NOT be able to submit an attempt while one of its questions is open; the deadline SHALL submit it as before, with the answers saved until then.

#### Scenario: Reading every response

- **WHEN** a student who has closed three questions and put one off inspects the response the page receives for the question shown
- **THEN** it holds that question alone, and nothing of the closed ones, of the one put off or of those to come

#### Scenario: An answer for a closed question

- **WHEN** a student sends a request to save an answer for a question they have closed
- **THEN** it is refused, and that question's answer is what it was

#### Scenario: A question that is not current

- **WHEN** a student sends a request to go on from a question that is not the current one
- **THEN** it is refused, and the attempt stays where it is

#### Scenario: A doubled press

- **WHEN** the request to go on from a question arrives twice
- **THEN** the attempt has moved by one question, not by two

#### Scenario: Putting off twice by hand

- **WHEN** a student sends a request to put off a question that has come again
- **THEN** it is refused

#### Scenario: The deadline in the middle

- **WHEN** the deadline passes while questions are open or put off
- **THEN** the attempt is submitted with the answers saved until then, and a question without one counts as not answered

### Requirement: An attempt is resumed at its current question

Reloading or reopening the page, and opening the attempt in the browser it is bound to after a crash or after a teacher unbound it, SHALL show the current question with the answer saved for it, the counts and the remaining time. It SHALL NOT show the first question again or any closed question.

#### Scenario: Reload at the sixth question

- **WHEN** a student who has closed five questions and chosen an answer of the sixth reloads the page
- **THEN** after "Continue in full screen" the page shows "Question 6 of 12" with that answer chosen

#### Scenario: Another device after unbinding

- **WHEN** a teacher unbinds the browser of a student at their sixth question and the student opens the test on another device
- **THEN** that device shows the sixth question, and nothing of the five closed ones

### Requirement: A teacher's try walks forward like an attempt

A teacher's try of a test SHALL show one question at a time with the same counts, the same "Next" and "Later", the same question before going on without an answer and the same "Submit" on the last open question, and SHALL offer no way back. As before it SHALL save, submit and grade nothing.

#### Scenario: Trying a test of three questions

- **WHEN** a teacher starts the preview of a test of three questions, puts off the first and closes the other two
- **THEN** the first comes again with "Submit", and pressing it ends the preview with nothing submitted

### Requirement: The live view shows how far a writing participant is

In the live view of an online sitting, the status of a participant who is writing SHALL name how many questions of the test they have closed, of how many, in the table and on the cards up to 700 px, and SHALL follow as the participant goes on. The participant's details SHALL also name how many questions they have put off. Neither SHALL be shown for a participant who has not started or has submitted, and neither SHALL appear on the view for the class.

#### Scenario: Three writers

- **WHEN** three participants of a test of twelve questions have closed 1, 6 and 11 questions
- **THEN** their lines read "1/12", "6/12" and "11/12" with their status, and a submitted participant's line shows no such figure

#### Scenario: Staying on one question

- **WHEN** a participant closes no question for five minutes while the others go on
- **THEN** their line keeps its figure while the others' lines count up

### Requirement: A teacher opens a closed question again for one participant

In the live view of an online sitting, the menu of a participant who is writing, and of one who has submitted while the sitting is open, SHALL offer to open a question again. It SHALL list the questions that participant has closed, last closed first, and the teacher SHALL choose one. Once the attempt is submitted it SHALL list all of its questions, those the participant did not finish before the deadline last and named as not finished. Each SHALL be shown by its title and the beginning of its text, with how many of the participant's choices are right, how many are wrong and how many right answers are missing, on a light green ground when the question counts as right, a light red one when it counts as wrong and a light yellow one when nothing was chosen; the same SHALL be said in words. That question SHALL then be open again for that participant only: it SHALL come after the questions not yet shown, like one put off, with the answer saved for it, which the participant can change; it SHALL NOT be put off. The participant's page SHALL say, without a reload, that a question was opened again, and its counts and its progress display SHALL follow, the question's mark turning from closed to waiting. The deadline of an attempt never submitted SHALL NOT change. A question SHALL be opened again as often as a teacher chooses. The participant's details SHALL list every question opened again, with the time and the teacher.

Only a teacher who may see the sitting's live view SHALL open a question again; a student's request SHALL be refused. A question SHALL NOT be opened again once the participant's sitting is over ("A sitting is open until its last attempt is over"), since from then on the reviews show the correct answers (`exam-attempt-review`); the menu SHALL then show the entry as not available and say why.

#### Scenario: A slip of the finger

- **WHEN** a student at their fifth question tells the teacher they pressed "Next" on the question about HTTP caching by mistake, and the teacher opens that question again in the student's menu
- **THEN** the student's page says a question was opened again, the figure in the teacher's line goes from "4/12" to "3/12", and the question about HTTP caching comes again after the student's remaining questions with the answer it had

#### Scenario: At the last question

- **WHEN** a teacher opens a question again while the student's page shows "Submit" on their last open question
- **THEN** pressing the button shows the opened question instead of submitting, and the attempt is submitted only after that one is closed

#### Scenario: Only this participant

- **WHEN** a teacher opens a question again for one of two students who both closed it
- **THEN** the other student's attempt is unchanged

#### Scenario: You, and you too

- **WHEN** two students tell the teacher of a slip of the finger, one still writing and one who has submitted, while the sitting is open
- **THEN** the teacher's menu offers to open a question again for both

#### Scenario: Already submitted

- **WHEN** a teacher opens the menu of a participant whose attempt the deadline submitted with two questions never finished, while the sitting is open
- **THEN** it offers to open a question again, and the list holds every question of the attempt, those two last and named as not finished

#### Scenario: How the questions stand

- **WHEN** a teacher opens the dialog for a participant who chose the right answer of one question, one right and one wrong answer of a second and nothing in a third
- **THEN** the first stands on light green with "1 right", the second on light red with "1 right, 1 wrong", and the third on light yellow saying that nothing was chosen, each with its title

#### Scenario: The sitting is over

- **WHEN** a teacher opens the menu of a participant of a sitting that is over
- **THEN** the entry is shown as not available with the reason that the answers can be reviewed, and a request made by hand is refused

#### Scenario: In the details

- **WHEN** a teacher opens the details of a participant for whom a question was opened again at 10:12
- **THEN** they name the question, 10:12 and the teacher who did it

### Requirement: An attempt opened again after its submission is written on

When a teacher opens a question again for a participant who has submitted, or whose deadline has passed, while the sitting is open, the attempt SHALL be running again: it SHALL no longer count as submitted, it SHALL keep every saved answer, and only the questions opened again SHALL be open. Its deadline SHALL be the later of its earlier deadline and 1.5 minutes from the opening for each question that is open; a teacher SHALL be able to add writing time as for any running attempt (`exam-record-maintenance`). Until it is submitted again the participant SHALL have no result in the test's column and SHALL see none, as a retake does who has started; the earlier points SHALL be kept in the record of the opening. The attempt SHALL be submitted again by the "Submit" of its last open question or by its deadline, and SHALL then be graded anew. A participant who does not come back SHALL so end with the answers, and therefore the points, they had.

The participant's Exams page SHALL show the test again without a reload, saying that a question was opened again, and SHALL lead into it by "Continue in full screen" in the browser the attempt is bound to. The writing page SHALL then show only the questions opened again, one at a time, with its progress display showing every other question as closed. In the live view the participant's line SHALL be that of a writing participant again, with its figure and time left, and the sitting SHALL stay open while the attempt runs. The participant's details SHALL say that the attempt had been submitted, when, and with which points, beside what was opened again.

#### Scenario: Opened after submitting

- **WHEN** a student submitted at 10:20 with 7 of 10 points and at 10:22 a teacher opens the question about HTTP caching again
- **THEN** the student's Exams page shows the test with "Continue in full screen", the writing page shows that one question with its earlier answer and "Submit", the deadline is not before 10:23:30, and the test's column shows no result for the student

#### Scenario: Corrected and submitted again

- **WHEN** that student chooses the right answer and presses "Submit"
- **THEN** the attempt is graded anew, the column shows the new points, and the details say it was first submitted at 10:20 with 7 of 10

#### Scenario: The student does not come back

- **WHEN** the new deadline passes without the student opening the test
- **THEN** the attempt is submitted with the answers it had and shows 7 of 10 again

#### Scenario: Two questions

- **WHEN** a teacher opens two questions again for a participant who has submitted
- **THEN** the writing page shows the first with "Next" and the second with "Submit", and the deadline is not earlier than three minutes after the second opening

#### Scenario: The sitting stays open

- **WHEN** the start window has closed, every other participant has submitted, and one attempt opened again runs until 10:23:30
- **THEN** the sitting is open until 10:23:30, and no student can open a review before then

#### Scenario: The deadline had passed

- **WHEN** a student's attempt was submitted by its deadline at 10:30 and a teacher opens one of its questions again at 10:31, while another attempt of the sitting still runs
- **THEN** the attempt runs again until 10:32:30 at the earliest with that question alone open, also when others were never finished
