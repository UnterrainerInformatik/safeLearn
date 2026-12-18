## Context

See proposal.md for the motivation. What shapes the approach:

- The school's periods are deployment configuration (`SCHOOL_PERIODS`), parsed once at start and handed to every page through `/exam/api/me` (`exam/index.js`). All arithmetic on periods lives in `exam/client/periods.js`, which is free of DOM code and is loaded by the server, the unit checks and the browser alike.
- A course is a class, a subject and a year (`course`, migration 001). It has no owner: every teacher entered in the class (`class_teacher`, migration 026) and every admin sees and edits it. `seen(req, "course", id)` answers a course outside the caller's scope as not found.
- Every table with a path to `school_year` carries the closed-year triggers of migration 010; migration 027 shows the pattern for a table reached through `class`.
- The sitting forms are in `exam/client/tests.js`: `drawSittingForm` and `rescheduleForm` use `windowEditor` → `periodsEditor` (online), the offline plan uses its lessons editor. Both draw a period as an `<option>` of a `<select>` with its number as text and the clock times as `title`. The date is `<sl-date-input>` (`exam/client/date-input.js`), the module's own form-associated element with a text field and a month grid in a popup. The proposals come from `defaultStart` (online) and `defaultPeriods` (offline).
- A test's detail already carries its course (`exam/tests.js`, `course: { … }`), and the test page loads nothing else about the course.
- The harness is Chromium only and Gerald uses Firefox; `<option>` elements take colours and backgrounds differently in the two, and on Linux partly not at all, and an option cannot hold two columns.

## Goals / Non-Goals

**Goals:**

- One place that knows when a course is taught, cheap to enter (a handful of ticks per course and year) and cheap to change.
- The sitting forms answer "when is the next WMC lesson of this class" without a lookup, and still accept any period.
- The logic that turns lessons and a moment into a day's timetable and a proposal is testable without a browser.

**Non-Goals:**

- No history of a timetable: changing a lesson changes the pattern from now on. Sittings store instants, so nothing that was scheduled moves.
- No validation across courses (two courses of one teacher in the same period, a class with two subjects at once). The timetable is a hint for a form, not a planning tool.
- No server-side use of lessons beyond storing and returning them.

## Decisions

### D1: One row per course, teacher, weekday and period

`course_lesson (course_id, username, weekday, period, label)` with the first four as primary key, `label` a nullable text of 1 to 40 characters (the display name; `NULL` means the course's subject), `course_id REFERENCES course (id) ON DELETE CASCADE`, `weekday` checked 1 to 5 (ISO, Monday = 1), `period` a non-negative integer, `username` the lowercased directory username as in `class_teacher`. An index on `username` for the removal in D4. The closed-year triggers go through `course` → `class`, as in migration 027.

*Alternatives:* a JSON column on `course` like `weights` — it would need read-modify-write for one teacher's part and makes "remove this teacher's lessons" a rewrite of every course. One timetable per course without a teacher — rejected by Gerald: a split group has different lessons per teacher, and "mine stronger" needs the teacher.

The period is stored as its number, not as clock times. If the deployment renumbers its periods, the lessons follow the numbers; a number that no longer exists is filtered out on read (D2) and the row stays, so restoring the variable restores the lessons.

### D1a: The display name is a column of the lesson, not a second course

Gerald's case: WMC lost a lesson and is taught in a period the school's timetable calls `1POSEVS`. For safeLearn that lesson is WMC — its tests, its gradebook — and only its name differs. So the name is an optional `label` on the lesson row, per teacher like the row itself. It comes with this change because the planned follow-ups (free days, lesson plan and lesson table in `AI/open-proposals.md`) build a grid per course from these rows and use the name as a column head such as "1POSEVS (LANDH)"; adding the column now saves them a migration.

Stored trimmed; empty becomes `NULL`. Free text, no vocabulary: the heads in the corpus' lesson tables ("0WMC", "1POSEVS") are the teacher's to type. *Alternatives:* a label per course — the course keeps most of its lessons under its own name. A second course `POSE` — would split tests and grades of one subject.

### D2: The server returns lessons already filtered and named

`getCourse` gains `lessons: [{ weekday, period, username, name, label, title }]` (`label` the stored display name or `null`, `title` the name to show: the label or else the subject), read with the configured periods: rows whose period is not configured are dropped, and without periods the list is empty. `name` comes from the function that names a class's teachers (`exam/classes.js`, "by name where the directory holds one"), falling back to the username. `getCourse` carries `lessons` only when it is handed the periods; its other callers do not need them. The route adds `mine` per lesson from the request's username, so no client compares usernames.

The test detail carries the same list as `course.lessons`, and beside it `course.classLessons`: the lessons of the other courses of the same class, each with its `subject`, for the day list of D7. Every teacher who sees the test sees the class and therefore all its courses, so this shows nothing new. *Alternative:* the test page fetches `/courses/:id` and the class — two more requests on a page that opens the form immediately, and the proposal would have to wait for them.

### D3: Replacing the caller's lessons is one call

`PUT /exam/api/courses/:id/lessons` with `{ lessons: [{ weekday, period, label? }] }` replaces the caller's rows of that course inside one transaction and returns the course's lessons. The username is always the session's; no parameter names another teacher. Validation: weekday 1 to 5, period among the configured ones, a label of at most 40 characters after trimming, at most one row per weekday and period (duplicates in the list are merged). The grid sends the whole set of the caller's ticks on every change, so two fast clicks cannot leave a state the grid does not show. Only rows in configured periods are replaced: a row hidden by D2 survives a change made while its period is missing.

`update_course` (MCP) calls the same function when `lessons` is given; `get_course` returns the list of D2 with each period's `start` and `end` added, because MCP has no other way to learn the periods' clock times and a sitting is created with ISO instants.

*Alternative:* one call per tick (`POST`/`DELETE` of a lesson) — more routes for no gain, and MCP wants the set anyway.

### D4: Removing a teacher from a class removes their lessons there

`removeTeacher` in `exam/classes.js` deletes the `course_lesson` rows of that username in the courses of that class, in the transaction that deletes the `class_teacher` row. Otherwise a teacher who left a class would keep marking its sitting forms for the colleagues. An admin who is not entered in the class has no `class_teacher` row to remove, so their lessons stay until they untick them — whether a session is an admin is known only from its token, not in the database.

`deleteCourse` needs no change beyond the cascade; lessons do not count as something a course "still holds".

Two cases found while implementing: in a closed year the teachers' list may still change but the trigger refuses to delete lessons, so they stay as the year's record; and removing a teacher can be undone, so the undo restores the lessons of every course that still exists.

Copying a course into the next year (`school-year-change`) does not touch `course_lesson`: next year's timetable is a different one.

### D5: Lessons in `periods.js`

Three additions, all pure:

- `weekdayOf(date)` → 1 to 7 from a `YYYY-MM-DD`.
- `lessonsOn(lessons, date)` → the lessons of that date's weekday, merged per period: `{ n, mine, title, names }`, where `mine` wins when the caller is among the teachers — then `title` is the caller's — and `names` lists the colleagues, each with their own title where it differs.
- `dayTimetable(periods, lessons, classLessons, date)` → one entry per configured period: `{ n, start, end, course: { mine, title, names } | null, others: [{ title, names }] }`. The period picker draws exactly this.

`defaultStart(periods, now, lessons)` and `defaultPeriods(periods, now, lessons)` take the lessons as an optional third argument. With at least one lesson marked `mine` they walk the days from today — at most eight, since the pattern is weekly — and return the first own lesson whose default start window has not closed (online) or that has not ended (offline). Without own lessons they return what they return today, so every existing unit check keeps its meaning.

### D6: `<sl-date-input>` takes marks and stays ignorant of lessons

The element gets one property, `marks`: a function from an ISO date to `null` or `{ tone, title }`. While it draws a month it asks for each day and, for an answer, sets `data-mark` to the tone on the day's button, adds the title to the button's `title` and accessible name, and draws a dot below the number: filled for `own`, a ring for `other`. Shape carries the difference, colour only supports it. Setting `marks` redraws an open grid.

The sitting forms pass a function built from `lessonsOn` and the year's `starts_on` and `ends_on`: `own` when the caller has a lesson that weekday, `other` when only colleagues do, with a title such as "WMC: lessons 2, 3" or, with a display name, "POSE: lesson 1 · WMC: lessons 2, 3". Both editors, lessons and clock times, set it, so switching the mode keeps the marks.

*Alternative, the first draft of this change:* a line of quick-pick buttons for the next fourteen days above the fields. Gerald chose the marked picker instead: it shows the same thing where the date is chosen anyway, for any month, without a second control.

### D7: `<sl-period-input>` replaces the selects

A new form-associated element in `exam/client/period-input.js`, built like `<sl-date-input>` (light DOM, `ElementInternals`, `change` from itself): a button showing the chosen period as "2 · 08:55–09:45" that opens a `role="listbox"` popup. Its `value` is the period's number as a string, as the selects gave it; `name` stays `period`, `fromPeriod` and `toPeriod`. Properties: `rows` (the output of `dayTimetable` for the form's date) and `min` (the end lesson offers the periods from the start lesson on).

A row is a grid of three columns — number, times, what the class has — so the times line up. The third column holds the lesson's `title` with the mark of D6 (filled dot own, ring with names for colleagues) and after it the other courses as plain quiet text, "DBI (M. Huber)". Keyboard: Enter, Space and the down arrow open it on the chosen row; arrows, Home and End move; Enter chooses; Escape closes; a typed digit jumps to that period; focus returns to the button. The popup is placed with the same keep-inside-the-window logic as the calendar. The school's 17 rows fit a 900 px window; below that the list scrolls and keeps the chosen row in view.

The test page is redrawn from the answers of its saves, which carry no lessons, so it keeps the lessons of its first load.

The editors call `rows = dayTimetable(…)` from their `update` whenever the date changes. Beside the field, where the clock times stood, the note of the spec: the subject with its mark, or "no lesson of WMC" when the course has lessons and this is none. The times themselves moved into the field.

In the clock editors the same popup opens from a small button beside the start time (`aria-label` "Pick a period"): choosing a row writes the period's `start` into the text field and dispatches `input`, so the editor's own `update` does the rest — offline that keeps the end and recomputes the duration, as typing does. The popup is one function, `periodPopup(host, toggle, { rows, chosen, choose })`, used by the element and by that button.

*Alternatives:* option text in the native select (`2 · 08:55–09:45 · WMC`) — no columns, no mark that survives both browsers, and a closed select as wide as its longest option. A `<datalist>` on the time field — Firefox shows only the values, not the labels.

### D8: The reschedule form keeps its own proposal

`rescheduleForm` proposes the next weekday with the sitting's period (its own requirement, outside `school-periods`). It gets the marked date and the period picker through `windowEditor`, but its proposal is left alone: the change stays within the two requirements the proposal names.

### D9: The grid on the course page

A table under a heading "Timetable", after the year grade and before the submission section: one row per configured period (number and clock times in the row header), one column per weekday. A cell holds a checkbox for the caller's lesson, with `aria-label` "Monday, lesson 2"; once ticked, a short text field for the display name beside it, with the subject as placeholder and its own `aria-label`; and the names of colleagues who entered that cell as quiet text, with their display name where they set one. Every change sends the caller's whole set (D3) through the page's `saveStatus`; a refusal unticks the box again and shows the message. `readOnlyFor(course.year, …)` already disables the page's controls in a closed year, and the triggers refuse on the server.

The name field is saved on `change` (leaving it or Enter), not per keystroke. The school's list has 17 periods; the rows are one line high, so the grid stays below about 500 px. Rows are not hidden: evening classes use the late periods.

## Risks / Trade-offs

- [A marked day is a holiday or a day off] → Out of scope and stated in the proposal; the backlog entry "Freie Tage" builds on this change. The form's summary shows the weekday and date before saving.
- [The timetable changes at the semester and nobody updates the ticks] → The marks are hints, every period stays choosable, and the note "no lesson of WMC" appears only where lessons were entered. Changing the ticks takes a minute on the course page.
- [The new proposal surprises a teacher who schedules an ad hoc sitting right now, outside a lesson] → It applies only once that teacher has entered lessons for that course; "today, this period" is then two changes away. Accepted by Gerald.
- [A second custom form control to keep accessible] → It follows `<sl-date-input>` in structure and in its checks, uses the listbox pattern, and its keyboard path has its own browser check (task 6.3).
- [Checks that drive the three selects break] → They move to one helper before the element changes (task 5.1), as the last UI changes did.
- [The popup in Firefox] → Position and row layout are measured in headless Firefox as well (task 6.7).
- [Browser checks that rely on the form's default date] → They run on courses without lessons, where the proposal is unchanged; the new checks create their lessons themselves.

## Migration Plan

Migration `043-course-lessons.sql` only adds a table and its triggers; every course starts without lessons and behaves as before until a teacher ticks one. Rollback is the previous image: the table is then unused. secureLectures receives the change by the usual merge of `public/master`; nothing instance-specific is needed, `SCHOOL_PERIODS` is already set there.
