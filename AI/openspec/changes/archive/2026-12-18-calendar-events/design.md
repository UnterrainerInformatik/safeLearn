## Context

The calendar (`school-calendar`, migration 044) holds `time_off`: ranges of whole days or periods, on the levels school, class and course. It has three kinds, and a lesson on time off is cancelled. `exam/calendar.js` resolves a level (`resolveTarget`) and checks rights (`checkAccess`: school writes are admins' only). It also clips and merges ranges (`subtract`, `mergeTouching`) and serves the browser (`exam/routes-calendar.js`) and MCP (`get_calendar`, `set_time_off` in `exam/mcp-tools/school-year.js`). `<sl-date-input>` takes `marks`, a function from an ISO date to `{ tone, title }`. Today only the sitting form fills it (`lessonDays` in `exam/client/tests.js`), from the course's `lessons` and `timeOff` that the test's payload carries. The lesson log's Info column (`exam/plan.js` → `week.homework`, `week.sittings`) and the start page's next lessons (`exam/home.js` `lessonsAhead`) are built on the server.

Events add a second kind of entry that is shown in the same places but never cancels a lesson.

## Goals / Non-Goals

**Goals:**
- One table for events, on the same three levels, with the same rights and closed-year protection as time off.
- Marking events with the calendar's existing click, drag, week and month mechanics, through the existing switch.
- Events visible in the year and week views, in every course date picker, on the start page, and in the lesson log (teachers and students).
- A grade-deadline hint for sittings and columns.

**Non-Goals:**
- Clock times, recurring events, reminders or notifications.
- Kinds an admin defines. The four kinds are fixed in code.
- Refusing a date after the grade deadline. It is a hint only.
- Exporting the calendar (iCal).
- Changing how time off works.

## Decisions

### D1 Own table `calendar_event`, not a fifth kind of `time_off`

`time_off` means "no lesson". Every reader of it (cancelled lessons, the plan's slots, the date picker's `off`) would have to filter out a non-cancelling kind. A separate table keeps all of that untouched.

```sql
CREATE TABLE calendar_event (
  id INTEGER PRIMARY KEY,
  school_year_id INTEGER NOT NULL REFERENCES school_year (id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES class (id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES course (id) ON DELETE CASCADE,
  from_date TEXT NOT NULL, to_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('matura-written','matura-oral','grade-deadline','other')),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 60),
  CHECK (class_id IS NULL OR course_id IS NULL),
  CHECK (from_date <= to_date),
  CHECK (kind <> 'grade-deadline' OR from_date = to_date)
);
```

The table has indexes on year, class and course, and the three closed-year triggers as in 044, with `purge_in_progress` on delete. Migration `047-calendar-events.sql` only adds the table. Alternative considered: a `kind` column on `time_off` with a `cancels` flag. Rejected, because every existing query would change.

### D2 Server logic beside time off in `exam/calendar.js`

`calendarEventsOf(db, resolved)` returns what a level sees: its own events and those of the levels above, each with `level`. For a class page, the events of its courses are included, as time off is. `setEvent(db, resolved, { from, to, kind, on, label })` reuses `checkedRange` (whole days only) and `checkedLabel`. Per kind, it subtracts the range from the level's events of that kind. On `on`, it inserts the range and then merges touching runs of the same kind and label with `mergeTouching`; a grade deadline is never merged. `renameEvent` works like `renameTimeOff`. Access always goes through the existing `checkAccess(resolved, …, { write: true })`, so the "school is admin-only" rule is literally the same code for both. Task 1.4 asserts this for both, in the routes and in MCP.

### D3 Routes

`GET` of the calendar already returns `entries`, and now also returns `events`. New endpoints sit next to time off: `PUT /calendar/events` (set or clear a range of one kind) and `PATCH`/`DELETE /calendar/events/:id`. Undo goes through `exam/undo.js` as for time off: the level's events before the change are snapshotted and restored.

### D4 Kinds: colour, shape, emphasis

These are fixed in `exam/client/calendar-names.js`, next to the time-off kinds. Colours are CSS custom properties with light and dark values, each checked for ≥3:1 against the day's background and the time-off patterns.

| kind | shape | note |
|---|---|---|
| `matura-written` | filled square | |
| `matura-oral` | filled circle | |
| `grade-deadline` | filled triangle (flag), larger, with an outline | emphasised; also a thin bar along the day's bottom edge |
| `other` | diamond | |

The marks sit in a row in the day cell's top corner, so the time-off hatching underneath stays readable (it is a background). The tooltip and the `aria-label` list "Kind: name (level)". German labels are *Matura schriftlich*, *Matura mündlich*, *Notenschluss* and *Sonstiges*; English labels are *Matura written*, *Matura oral*, *Grade deadline* and *Other*. The same shape component (`eventMark(kind)`) is used in the calendar, the date picker, the start page and the Info column, so the four places look alike.

### D5 Marking: one choice for time off and events

The school's toolbar already has a kind choice (free, holiday, vacation). This becomes a single "What to mark" choice. It is grouped as *Time off* (free; on the school's level also holiday and vacation) and *Events* (the four kinds). It is shown on every level while the switch is on, and reset to free on load. The click, drag and range code of `exam/client/calendar.js` is shared. Only the "is this day marked on my level / above" test and the request differ by the choice. A grade deadline with a range longer than one day is refused in the client, with a notice, before any request is sent; the server refuses it as well. The week view: with an event chosen, the weekday head toggles the event on that day, and cells change nothing.

Alternative considered: a separate "Add event" form. Rejected, because the calendar already teaches click-to-mark, and a second way would be slower and inconsistent.

### D6 Date picker: a mark carries events

`marks(iso)` may return `{ tone?, title?, events?: [{ kind, name }] }`. `<sl-date-input>` draws the tone as today, and a tiny row of `eventMark`s in the day's top corner (not below the number: the lesson's dot sits there). In the year view the row runs along the day's top edge and the marks are sized by the day (`--sl-cal-day`), so four fit at 1440 px as at 390 px. It joins the event names into the title and the accessible name. A helper `withEvents(marks, events)` in a new `exam/client/event-marks.js` wraps any existing marks function, or none. Each caller passes the course's `events`. The payloads that carry a course for these forms (the test, the gradebook overview, the project, the homework) also get `events` (what the course sees, via `calendarEventsOf`). Callers: the sitting forms and the new project or offline test form (`tests.js`), the column dialog and the homework handout date (`gradebook.js`), the planned start and the due date (`projects.js`).

### D7 Grade deadline per semester

`gradeDeadline(events, year, iso)` returns the earliest `grade-deadline` among the course's events that lies within the semester of `iso`, or null. Winter is `starts_on`..`summer_starts_on − 1`, summer is `summer_starts_on`..`ends_on`. It is a pure function shared by the client and the server (in `exam/client/`, like `periods.js`). The earliest deadline wins, so a final class's earlier deadline beats the school's. The hint shows:
- beside the date field in the sitting form and the column dialog, live on change (`sl-exam-hint`, an icon plus text);
- on the test's page, at each sitting that lies after the deadline;
- in the gradebook, as a small warning icon with a tooltip in the column's head.

Nothing is stored. The hint is computed whenever it is drawn.

### D8 Start page and lesson log

`lessonsAhead` gets the teacher's events for the seven days: the school's, those of the classes they are entered in, and those of their courses. Its day groups become "days with lessons or events". An event that spans several days is attached to the first of its days within the window. For the `noLessonsAhead` line, events do not count. `planOf` adds `week.events` (the events the course sees that touch the week), and the client's `info(week)` draws them first. `MyPlanView` inherits this. The student route already checks the roster, so students get events only through that route.

### D9 MCP

`get_calendar` adds `events: [{ level, fromDate, toDate, kind, name }]`. The new tool `set_event` takes `yearId | classId | courseId`, `from`, `to?`, `kind`, `on: boolean` and `label?`, uses the `writes` annotation, and is listed among the tools that change data in the server's instructions. It answers `{ level, events }`. Like `set_time_off`, it uses `calendarLevel(req, level, true)` and therefore the same `checkAccess`.

## Risks / Trade-offs

- [Crowded day cells in the year view at 1440×900] → The marks are at most about 6 px each, at most four in a row. Measure in Chromium and Firefox in light and dark mode, and at 390 px.
- [Colour contrast of four extra colours against three time-off patterns, in two themes] → Each kind also has its own shape. Contrast is checked in the browser group with computed colours.
- [Payload growth: `events` is added to several course payloads] → There are few events per year (dozens), so the cost is small.
- [One event per kind, level and day: two different "other" events on the same day of the same level are not possible] → Accepted for now. Clicking toggles the kind, so a second "other" event would clear the first. The name can list both. Record this in the docs.
- [The start page needs periods] → Without `SCHOOL_PERIODS`, "Your next lessons" is not shown, and neither are the events there. The calendar, the date pickers and the lesson log still show them. See the open question.

## Migration Plan

Migration 047 runs at startup like the others. It only adds a table, so a rollback means dropping it. There is no backfill. secureLectures gets it through the normal merge and deploy.

## Open Questions

- Should the start page show events on an instance without periods (in "Now and this week")? Assumed no for now. Decide when an instance without periods needs it.
