## 1. Holiday rules

- [x] 1.1 `exam/holidays.js`: Easter by the Gregorian computus, and `holidaysOf({ startsOn, endsOn }, region)` answering `{ fromDate, toDate, kind, code }` for the public holidays and the school holidays of D3, clipped to the year, the two state rules left out without a region; the table of semester breaks moved by ordinance (D3), starting with Tyrol, Salzburg and Vorarlberg 2026/27; export the nine region codes
- [x] 1.2 Read §2 Schulzeitgesetz and the dates the ministry publishes for 2026/27 and 2027/28, and correct D3 and the delta spec's scenario "Upper Austria 2026/27" first if a rule differs — §2 agrees with D3; the semester breaks of Tyrol, Salzburg and Vorarlberg 2027 are moved by ordinance (D3 and the scenario "A semester break moved by ordinance" added); no official 2027/28 calendar was reachable, so 2027/28 is checked against the rule (decided 2026-12-18)
- [x] 1.3 `test/exam-holidays.test.js`: Easter for 2024 to 2030; the published dates of 2026/27 for Upper Austria, Vienna and Tyrol, and 2027/28 by the rule; clipping at both ends of the year; no region

## 2. Storage

- [x] 2.1 `exam/migrations/044-time-off.sql`: `time_off` as in D1 with its checks (one level at most, `from_date <= to_date`, period bounds only on a single date, `kind` one of three, `label` 1 to 60 characters), `ON DELETE CASCADE` to year, class and course, indexes on `school_year_id`, `class_id` and `course_id`, the closed-year insert, update and delete triggers through `school_year_id`, and `school_year.region` nullable with a check on the nine codes
- [x] 2.2 `exam/calendar.js`: `calendarOf(db, scope)` for a year, a class and a course, each entry with `level`, as in D4
- [x] 2.3 `exam/calendar.js`: the rectangle arithmetic as pure functions (subtract a rectangle from an entry into up to four pieces; merge touching whole-day entries across weekends) and `setTimeOff(db, scope, { from, to, fromPeriod, toPeriod, off, label }, periods)` in one transaction, with the refusals of the spec, each with its own `exam.errors.calendar.*` key (D2)
- [x] 2.4 `exam/calendar.js`: `renameTimeOff(db, id, label)` and `fillHolidays(db, yearId, region)`, which stores the region and adds the entries whose `code` the year does not hold yet (D3)
- [x] 2.5 `exam/classes.js`: `createYear` copies the region of the year before and fills the new year in the same transaction; `getYear` returns `region`
- [x] 2.6 `exam/calendar.js`: `datedLessons(db, scope, from, to, periods)` answering the lessons of a class or course per date with `cancelled` and the cancelling entry (D8)
- [x] 2.7 Unit checks: every scenario of "Time off is held for the school, a class or a course" and "Marking and clearing change only the level they are made on"; idempotence; the pieces of a subtraction keep kind, code and name; filling in twice; a new year after one with a region; cascade with class and course; a closed year refused; nothing copied into the next year's class and course

## 3. Routes and Undo

- [x] 3.1 `exam/routes-calendar.js`, mounted in `exam/index.js`: `GET` and `PUT /exam/api/calendar` (`year`, `class` or `course`), `PATCH /exam/api/time-off/:id`, `POST /exam/api/years/:id/holidays`, with the rights of D5 (the school's level written by an admin, a class's or course's through `classScope`, not found otherwise)
- [x] 3.2 `exam/undo.js`: a change of the calendar offers Undo, restoring the level's entries and refusing when they are no longer what the change left behind (D2)
- [x] 3.3 The three pages `/exam/calendar`, `/exam/classes/:id/calendar` and `/exam/courses/:id/calendar` behind `teacherPage`, with the module's bar at the year, class and course of the page
- [x] 3.4 `getCourse` and the test detail carry `timeOff`, the course's view of the calendar (D4)
- [x] 3.5 Checks: the rights of every route for a teacher of the class, a teacher outside it, an admin and a student; Undo after marking, after clearing, and refused after a second change

## 4. Time off in `periods.js`

- [x] 4.1 `offAt(timeOff, date, period)`, with the highest level winning; `lessonsOn` and `dayTimetable` take `timeOff` and flag cancelled lessons and rows with their entry; `defaultStart` and `defaultPeriods` take it and skip cancelled lessons; every function unchanged without the argument (D4)
- [x] 4.2 Unit checks in `test/exam-periods.test.js`: the new scenarios of the `school-periods` delta, a whole day, periods of a day with open bounds, a lesson cancelled on each of the three levels, and the existing checks untouched

## 5. Calendar page

- [x] 5.1 `exam/client/calendar.js`: `<exam-calendar>` with the path of levels, the year view of D7 (months, week numbers, the day states, tooltips and accessible names, the legend), days outside the year, and the empty state of a year without filled-in holidays with the region select and "Fill in holidays"
- [x] 5.2 The switch "Mark time off" (remembered per user, absent without the right and in a closed year) and the gestures of D6 in the year view: day, drag, week number, month name, each one call, with the Undo notice and the name's field at the marked range
- [x] 5.3 The keyboard of D6: roving focus across the months, Space and Enter, Shift with the arrow keys
- [x] 5.4 The week view of D7: the grid with dates and clock times, the lessons of the class or course, cancelled lessons, previous, next and back, the gestures on a cell, a weekday's head and a drag within a column, the markable cells per level, and nothing without periods
- [x] 5.5 The entry list below both views: dates, periods, the name field through `saveStatus`, and removing with Undo
- [x] 5.6 `exam/client/classes.js`: the links to the calendar in the year's administration on the start page, on the class page and beside the timetable on the course page
- [x] 5.7 `css/exam.css`: months in as many columns as fit, the whole year visible at 1440 × 900 and one column on a phone; the patterns of the three kinds, inherited and partial days, the week grid; light and dark, with a visible focus ring
- [x] 5.8 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit, same keys): the page, the switch, the legend, the levels, the names of the holidays by `code`, the nine federal states, the notices and the refusals of 2.3

## 6. Sitting forms

- [x] 6.1 `<sl-date-input>`: the tone `off` (the day's number struck through, not colour alone) beside `own` and `other`; a check beside the element's existing ones (D9)
- [x] 6.2 `exam/client/tests.js`: the forms' `marks` function with the course's `timeOff` — `off` for a day without a lesson of the course because of time off, the cancelled periods in the title of a day that keeps its mark
- [x] 6.3 `<sl-period-input>` and the two editors: rows that are off say so with the entry's name and carry no lesson mark, and the note beside the field says that the chosen lesson is cancelled
- [x] 6.4 `drawSittingForm`, the offline plan and the make-up pass `timeOff` to `defaultStart` and `defaultPeriods`
- [x] 6.5 i18n keys: "off: {name}", "lesson {n} is cancelled", "cancelled ({name})"

## 7. MCP and skills

- [x] 7.1 `exam/mcp-tools/school-year.js`: `get_calendar`, `set_time_off` and `fill_holidays` as in D8, with their descriptions; `exam/mcp-tools/index.js`: the tools among those that read and those that change data, and a paragraph on the calendar in the server instructions
- [x] 7.2 `skills/`: the core skill that schedules sittings reads `get_calendar` before it proposes a date
- [x] 7.3 Checks: the six scenarios of the `mcp-school-year-tools` delta

## 8. Verification

- [x] 8.1 Browser check, year view: the filled-in year of the school, a class's calendar with inherited and own time off, a day off in part, the empty state and filling in, no switch for a teacher on the school's level and in a closed year
- [x] 8.2 Browser check, marking: day, week number, the same week again, a week that is partly a holiday with Undo, a drag, an inherited day, the switch off opening the week, the name's field, the keyboard range, each still there after a reload
- [x] 8.3 Browser check, week view: a class's lessons, cancelling one lesson of a course, "from period 5 on" for the school, a weekday's head, an empty cell of a course, no week view without periods
- [x] 8.4 Browser check, sitting forms: the mark of a day off and its tooltip, a day with one cancelled lesson, a cancelled row and the note, the default across the Christmas break for an online and an offline sitting
- [x] 8.5 Measure the year view and the week view headless in Firefox against the real CSS at 1440 × 900 and at a phone's width, in light and dark
- [x] 8.6 Run the affected checks while working, then `npm test` once at the end

## 9. Documentation

- [x] 9.1 `docs-exam-module.md`: the calendar, the levels, filling in the holidays, who may change what; `docs-mcp.md`: the three tools
- [x] 9.2 `AI/architecture.md`: migration 044, `exam/holidays.js`, `exam/calendar.js`, `exam/routes-calendar.js`, `exam/client/calendar.js`, and time off in `periods.js`
