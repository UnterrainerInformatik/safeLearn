## Context

See proposal.md for the motivation. What the design builds on:

- A school year has `starts_on`, `summer_starts_on` and `ends_on`; its dates stay as created. A class belongs to a year, a course to a class.
- `course_lesson` (migration 043) holds a course's lessons as teacher, weekday (Monday to Friday) and period number. `exam/client/periods.js` is the one module, shared by server and browser and free of DOM code, that knows periods and lessons: `lessonsOn`, `dayTimetable`, `defaultStart`, `defaultPeriods`.
- `<sl-date-input>` takes `marks`, a function from an ISO date to `null` or `{ tone, title }`, with the tones `own` (dot) and `other` (ring), and stays ignorant of what a mark means.
- Rights: `classScope` answers which classes a teacher sees; a record of another class is answered as not found. Years are created by teachers; classes and closing a year are an admin's.
- Removals a teacher can take back go through `exam/undo.js`: the state before is kept in memory for 60 seconds under a one-use token in the `Exam-Undo` header.
- Every field saves as it changes (`exam-ui-conventions`); there is no save button anywhere in the module.
- The Markdown tables this replaces mark whole weeks as `FERIEN` or `FREI` by hand. Checked against `4-WMC-forcast/forcast.md` of the secureLectures corpus for 2026/27 in Upper Austria: the class has its lessons on Mondays, and the Mondays marked there (26 October, 2 November, 28 December, 4 January, 15 February, 22 and 29 March, 17 May) are exactly the ones the rules of D3 make free; Monday 7 December is a day the school declared free.

## Goals / Non-Goals

**Goals:**

- One answer to "does this lesson take place?" for every later consumer: the sitting forms now, the lesson plan and the students' view in the follow-up changes.
- Marking with as few clicks as the task allows: nothing for the holidays, one for a day, a week or a month, two for "from period 5 on".
- No per-year maintenance the software can do itself.

**Non-Goals:**

- A general calendar with events, key dates or reminders. An entry says "no lessons", nothing else.
- Lessons on a day a level above declares off (a class that has school on a day the school has free).
- A view for students, and the Obsidian plugin's semester overview. Both read what this change stores; neither is built here.

## Decisions

### D1: Time off is a range, not a row per lesson

`time_off` holds one row per entry:

| column | |
|---|---|
| `id` | |
| `school_year_id` | always set; the year the entry belongs to |
| `class_id`, `course_id` | both `NULL`: the school. `class_id` set: that class. `course_id` set (`class_id` `NULL`): that course. Never both. `ON DELETE CASCADE` |
| `from_date`, `to_date` | ISO dates, `from_date <= to_date`, within the year |
| `from_period`, `to_period` | `NULL`, `NULL` for whole days. Set only when `from_date = to_date`; either may be `NULL` for "from the first" and "to the last" |
| `kind` | `holiday` (public holiday), `vacation` (school holidays), `free` (everything entered by hand) |
| `code` | for filled-in entries, which rule made them (`christmas-break`, `easter-monday`); `NULL` otherwise |
| `label` | the name a person gave, 1 to 60 characters, or `NULL` |

A lesson on date `d` in period `p` of course `k` is cancelled when an entry of the school, of `k`'s class or of `k` covers `d` and, if it has period bounds, `p`. Nothing is stored per lesson.

Why ranges: an entry is what people mean ("Ski course, 1 to 5 March") and what the list below the calendar, the tooltip and the lesson plan's `FERIEN` row show. Rows per day and period would need the same grouping on every read to show a name once, and a week would be 5 to 85 rows. Why period bounds on a single day only: "Monday period 5 to Wednesday period 2" and "periods 5 to 8 on each of three days" are both plausible readings of a multi-day range with periods; nobody asked for either, and a drag in the week view is within one day.

Open bounds (`NULL`) instead of the first and last configured period, so a whole day does not depend on `SCHOOL_PERIODS` and an instance without periods stores the same rows.

The table gets the closed-year triggers of `010-year-change.sql`, through `school_year_id`.

Alternative considered: a status "cancelled" on a dated lesson. There are no dated lessons to carry it, lessons are a weekly pattern, and a holiday would be hundreds of statuses.

### D2: One write that marks or clears a rectangle

Every change from the page and from MCP is the same call: a level, a range of dates, optional period bounds on a single date, `off` true or false, and an optional name. In one transaction, for the entries of **that level** only:

1. Subtract the rectangle (dates × periods) from every entry it overlaps. What remains of an entry is up to four pieces: the days before, the days after, and on a single day the periods before and after. The pieces keep the entry's kind, code and name.
2. With `off` true, insert one entry for the rectangle with kind `free` and the given name.
3. Merge whole-day entries of that level that touch and agree in kind, code and name. Two entries touch when no Monday to Friday lies between them, so Friday and the next Monday merge.

`off` is explicit, never "toggle": the call is idempotent, which MCP needs and which makes a repeated request harmless. The page decides what a click means from what it shows (D6). Entries of the levels above are never changed by a call for a level below; marking a range that is already off above is allowed and simply stored, so "Ski course" across a public holiday is one entry.

The call answers the level's entries afterwards. It offers Undo for every change: `restore()` puts back the level's entries as they were, and is refused when they are no longer what the call left behind.

Alternative considered: separate create, update and delete of entries with the page computing splits. The arithmetic would live in the browser and again in every MCP client.

### D3: Holidays are computed once and stored

`exam/holidays.js` is a pure module: a school year's dates and a federal state in, a list of entries out. Easter by the Gregorian computus.

Public holidays (`holiday`), nationwide: 1 January, 6 January, Easter Monday, 1 May, Ascension Day (Easter + 39), Whit Monday (Easter + 50), Corpus Christi (Easter + 60), 15 August, 26 October, 1 November, 8 December, 25 and 26 December.

School holidays and school-free days (`vacation`), after §2 Schulzeitgesetz:

- autumn break: 27 to 31 October;
- All Souls' Day: 2 November;
- Christmas break: 24 December to 6 January;
- semester break: Monday to Saturday of one week from a Monday in February — the first in Lower Austria and Vienna, the second in Burgenland, Carinthia, Salzburg, Tyrol and Vorarlberg, the third in Upper Austria and Styria — unless an ordinance under §2 (2a) moved it by a week for one state and year (below);
- Easter break: the Saturday before Palm Sunday to Easter Monday;
- Whitsun break: the Saturday before Whit Sunday to Whit Monday;
- the federal state's patron saint: 11 November (Burgenland), 19 March (Carinthia, Styria, Tyrol, Vorarlberg), 15 November (Lower Austria, Vienna), 4 May (Upper Austria), 24 September (Salzburg); Carinthia also 10 October.

Entries are clipped to the school year; one that falls outside it is left out, which also drops 15 August. The summer holidays are not an entry: they are the gap between two school years. Without a federal state the two rules that need one are left out.

The federal state is `school_year.region`, one of nine codes, `NULL` until somebody chooses it. A new year copies it from the year before and is filled at once; the school level of the calendar offers the choice and a "Fill in holidays" action, which adds the entries whose `code` the year does not hold yet and changes no other. Filled-in entries are ordinary rows afterwards (D2 applies to them), which is how a deviation ordered for one year is handled: the admin removes or shortens the entry.

Why stored and not computed on every read: one code path for everything that is off, and an entry an admin removed stays removed. Why a column and not a deployment variable: no deployment for a setting that an admin can make in the page, and a new variable would have to pass through four files (`deployment-surface`).

The names of filled-in entries are not stored. `code` selects an i18n key, so each reader sees "Weihnachtsferien" or "Christmas break"; a name an admin types is stored in `label` and wins.

Alternative considered: importing an ICS file. The rules above are law and need no source; whatever else is needed can be marked through MCP (D8) by an assistant that reads any list.

**Moved semester breaks.** §2 (2a) lets the minister move a state's semester break by one week for one school year by ordinance, and that happens: for 2026/27 BGBl. II 322/2025 (Tyrol), 343/2025 (Salzburg) and 297/2025 (Vorarlberg) move it from the second to the third week, to 15 February 2027. `holidays.js` keeps a small table of such ordinances, one line per state and school year with its BGBl. number, and the rule applies wherever the table holds nothing. A new ordinance is one line of code; until it is entered, an admin corrects the filled-in week in the calendar.

**Verified (2026-12-18):** §2 against its text in the RIS (version of 2026-12-18): Easter and Whitsun breaks end on the Monday, the semester break is Monday to Saturday, the weeks per state as above. The output for 2026/27 against the national holiday calendar of oesterreich.gv.at for Upper Austria, Vienna and Tyrol. No official calendar of 2027/28 was reachable; its checks follow the rule. The patron saints' dates are named in §2 only as "the patron saint's feast day" and are taken as commonly known.

### D4: Reading returns what a level sees, with its level

`calendarOf(db, scope)` answers the entries a level sees, each with `level` (`school`, `class`, `course`), its dates and bounds, kind, code, label and the id of its class or course:

- school year: the school's entries;
- class: the school's, the class's, and those of the class's courses, so the class's week shows a cancelled lesson of one course;
- course: the school's, the class's and the course's.

The page of a level changes only entries of that level. `getCourse` and the test detail carry the course's view as `timeOff`, beside `lessons`.

`periods.js` gets `offAt(timeOff, date, period)` answering the covering entry or `null` (the highest level wins when several cover, for the reason shown), and the functions that know lessons take `timeOff` as one more argument: `lessonsOn` and `dayTimetable` flag a lesson or row as cancelled with its entry, `defaultStart` and `defaultPeriods` skip cancelled lessons. Without the argument they behave as today, so every existing caller and check stays valid.

### D5: Three pages, one view

- `/exam/calendar?year=<id>` (the current year without the parameter), `/exam/classes/:id/calendar`, `/exam/courses/:id/calendar`, all behind `teacherPage`.
- `GET /exam/api/calendar?year=|class=|course=` reads; `PUT` on the same path is the write of D2; `PATCH /exam/api/time-off/:id` sets the name; `POST /exam/api/years/:id/holidays` sets the federal state and fills in.
- Rights are decided by the level the call names: the school level is written by an admin and read by every teacher; a class or course level is read and written by whoever sees the class (`classScope`), and is answered as not found otherwise.

One client view, `<exam-calendar>` in a new `exam/client/calendar.js`, serves all three. Above the calendar it shows the path of levels as links ("2026/27 · 4BHIF · WMC"); the level of the page is the one that is changed. The start page's year administration, the class page and the course page (beside its timetable) link to their calendar. The module's bar is not changed.

### D6: Marking

The page holds one switch, "Mark time off" (a toggle button with `aria-pressed`), off when the page opens and remembered per user like the module's help. Why a switch at all: in the year view a click on a week otherwise opens that week, and a calendar that changes on every stray click would be an admin's risk at the school level.

With the switch on, in the year view:

- a day: off on this level → a school day again; not off → off; off only by a level above → nothing, and the day says which level;
- a drag from one day to another: the range, with the meaning of its first day;
- a week's number: Monday to Friday of that week; a month's name: the month. Both mark the range, unless every Monday to Friday in it is already off on this level or above; then they clear this level's time off in it.

Ranges are clipped to the school year. Each gesture is one call of D2. Afterwards the page shows the Undo notice of `exam-ui-conventions` and, at the marked range, a small field for the name that saves on change and goes away with the next click; typing nothing is fine.

With the switch off, a click on a day or a week's number opens that week in the week view.

Keyboard: the months are grids with roving focus as in `<sl-date-input>`; arrow keys move, Space or Enter acts as a click, Shift with an arrow key extends a range that Space or Enter then marks.

### D7: Year view and week view

**Year view.** The months from the year's first to its last, each a table with a column of ISO week numbers and the days Monday to Sunday, laid out in as many columns as fit (four at 1440 px, one on a phone). A day shows how it is off, never by colour alone:

- off on this level: filled, with a pattern per kind;
- off by a level above: the same pattern, quiet, and not changeable;
- off in some periods only: a marked corner;
- a legend below names the three kinds and "from above".

The tooltip and accessible name of a day give the entry's name, its level and its periods.

**Week view.** With periods configured: a grid like the course page's timetable, weekdays as columns and periods as rows, with buttons to the previous and next week and back to the year. The lessons are drawn in: at the class level those of every course of the class, with subject or display name and teachers; at the course level those of the course; at the school level none. With the switch on, a click on a cell marks or clears that period on that day, a click on a weekday's head the whole day, a drag down a column the range of periods. At the school and class level every cell can be marked, because not every teacher has entered their lessons and a field trip does not depend on them; at the course level only the cells that hold a lesson of the course. Without periods configured there is no week view and a click with the switch off does nothing.

**Entries.** Below either view, the level's entries in order of date: dates, periods if any, the name as a field, and a button that removes the entry (a call of D2 with `off` false over its range, so it can be undone). This is also the way to work without a pointer or a grid.

### D8: MCP

Three tools in `exam/mcp-tools/school-year.js`:

- `get_calendar` — one of `yearId`, `classId`, `courseId`, and optional `from`, `to`. Answers the entries of D4 with a `name` in the caller's language. For a class or a course with periods configured it also answers the dated lessons between `from` and `to` (default: today and the 27 days after; at most 366 days): date, period, clock times, course, teacher, the lesson's name, and `cancelled` with the entry that cancels it.
- `set_time_off` — the write of D2.
- `fill_holidays` — `yearId` and an optional federal state.

`set_time_off` and `fill_holidays` join the tools that change data in the server instructions. The dated lessons come from one server function that the lesson plan will use as well.

### D9: The sitting forms

- `<sl-date-input>` learns a third tone, `off`: the day's number struck through. It still knows nothing about calendars.
- The forms' `marks` function, in `exam/client/tests.js`: a day that is off as a whole for the course, or whose lessons of the course are all cancelled, gets `off` with the entry's name; a day with some lessons cancelled keeps `own` or `other` and names the cancelled periods in its title; everything else as today.
- `dayTimetable` rows carry `cancelled`; `<sl-period-input>` shows such a row without the lesson's mark and with "cancelled" and the entry's name, and the note beside the field says the same.
- `defaultStart` and `defaultPeriods` get the course's `timeOff`.

Nothing is refused: a make-up in the holidays is the teacher's decision.

## Risks / Trade-offs

- [A holiday rule is wrong for a state or a year] → the checks of D3 against published dates; entries are editable, so a wrong one costs an admin a click, not a release.
- [Existing years have no holidays after the migration] → the calendar of a year without filled-in entries leads with "Fill in holidays" (`exam-ui-conventions`, empty states). Nothing is filled silently into a year people already work in.
- [The subtraction of D2 leaves surprising pieces, such as a named week split in two by a click] → the pieces keep the name, the entry list shows them, and Undo takes the click back.
- [A class-level entry hides that a single course still has its lesson] → out of scope (Non-Goals); a teacher can schedule a sitting on any day regardless.
- [The year view is eleven months of buttons] → about 340 cells, drawn once; a change redraws the months it touches.
- [Firefox lays out tables differently from Chromium, as the pool list showed] → the month and week grids are measured headless in Firefox as part of the verification, beside the Chromium harness.

## Migration Plan

Migration 044 only adds: the table and a nullable column. No existing row changes and no year is filled. Rolling back the code leaves an unused table and column behind; the database is refused by an older build only because of its version, as with every migration.

## Open Questions

- Whether a student's page shows their class's calendar is decided with the students' lesson plan, which is its first reader.
- Key dates that are not time off (end of grade entry) wait for the lesson plan, which is where they are shown today.
