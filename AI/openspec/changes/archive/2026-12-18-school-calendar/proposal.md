Source: AI/open-proposals.md — **Freie Tage: Kalender für Schule, Klasse und Fach** (category "Planung")

## Why

safeLearn knows the lessons of a course (`course-timetable`) but not the days on which they do not take place: the date picker of a sitting form marks a lesson on Christmas Eve, and a new sitting is proposed for a Monday in the holidays. Teachers keep that knowledge by hand, as `FERIEN` and `FREI` rows typed into the Markdown tables of every class, once per class and semester. The lesson plan that is to replace those tables (the next two backlog entries) needs the dated lessons of a course, and those cannot be computed without the days off.

## What Changes

- **Time off on three levels.** The school (public holidays, school holidays, days the school declares free, a conference), a class (a ski course, a field trip) and a course (one lesson that does not take place). A level inherits what is off above it. Time off is a range of days, or a range of periods of one day, with an optional name ("Ski course"). A lesson that lies in time off of its course, its class or the school is cancelled.
- **Holidays are filled in by rule.** Austria's public holidays (the fixed ones and those that follow Easter) and the school holidays of the Schulzeitgesetz (autumn, Christmas, semester, Easter and Whitsun breaks, All Souls' Day, the federal state's patron saint) are computed for a school year and its federal state. They are entered when a school year is created and on request for an existing one, and are ordinary entries afterwards: an admin can remove, shorten or rename them.
- **A calendar page**, for the school year, for a class and for a course:
  - a **year view** with every month of the school year on one screen, time off of the level in colour, inherited time off quiet and fixed;
  - a switch **"Mark time off"**. While it is on, a click on a day, a drag across days, a click on a week's number or on a month's name marks them off or makes them school days again; every click is saved at once and can be undone;
  - a **week view** with the school's periods and the lessons of the class or course, in which a click on a lesson cancels it, a click on a weekday's head the whole day, and a drag down a column "from period 5 on";
  - a list of the level's entries below, where a name is typed and an entry removed.
- **Who may change what:** the school's time off is an admin's; a class's and a course's is every teacher's who may see that class. Students are not shown the calendar.
- **The sitting forms know days off.** The date picker marks a day on which the course has no lesson because of time off, with the reason; the day's list of periods says which lessons are cancelled; a new sitting is proposed for the teacher's next lesson that takes place. **BREAKING** (spec): `course-timetable` says today that the marks do not know holidays, and `school-periods` proposes the next lesson whether it takes place or not. Every day and every period stays choosable.
- **MCP:** a tool that reads the calendar of a year, a class or a course, including a course's dated lessons with whether they are cancelled; a tool that marks time off or removes it; a tool that fills in the holidays. An assistant asked for "the next WMC lesson of 4BHIF after the holidays" can compute it.
- Without `SCHOOL_PERIODS` the calendar knows whole days only and has no week view.

Not part of this change: showing the calendar or a timetable to students, the semester overview of the Obsidian plugin, importing holidays from a file, key dates such as the end of grade entry, a teacher's own absence and substitutions, lessons on a day the level above declares off, alternating weeks, and marking days off in any date field but those of the sitting forms (homework, projects).

## Capabilities

### New Capabilities

- `school-calendar`: time off of the school, a class and a course, the holidays filled in by rule, and the calendar page on which it is seen and marked.

### Modified Capabilities

- `course-timetable`:
  - "The date picker of a sitting form marks the days with lessons": a day without a lesson of the course because of time off carries its own mark, and a day with some cancelled lessons names them.
  - "The period is picked from the day's timetable": a row says when its lesson is cancelled or its period is off, and so does the note beside the field.
- `school-periods`:
  - "A sitting is scheduled by date and periods": the default skips the teacher's cancelled lessons.
  - "An offline sitting is planned by date, start lesson and end lesson": the same for a new first sitting and a new make-up.
- `mcp-school-year-tools`: the calendar can be read, time off can be marked and removed, and the holidays can be filled in over MCP.

## Impact

- `exam/migrations/044-time-off.sql`: a new table `time_off` with the closed-year triggers, and `school_year.region`.
- `exam/holidays.js` (new): the public holidays and school holidays of a school year and a federal state. No dependency.
- `exam/calendar.js` (new): reading the time off a year, a class or a course sees, the one write that marks or clears a range, renaming and removing an entry, filling in the holidays.
- `exam/classes.js`: a new year takes the federal state of the year before it and gets its holidays; `getCourse` and the test detail carry the time off the course sees.
- `exam/routes-calendar.js` (new) and `exam/index.js`: the three pages and their API; `exam/undo.js`: taking a change of the calendar back.
- `exam/client/periods.js`: whether a date and period are off, and the lessons-aware functions (`lessonsOn`, `dayTimetable`, `defaultStart`, `defaultPeriods`) taking time off. Still free of DOM code.
- `exam/client/calendar.js` (new): the year view, the week view, marking and the entry list. `exam/client/date-input.js`: a third tone of mark. `exam/client/period-input.js` and `exam/client/tests.js`: cancelled rows, the note, the defaults. `exam/client/classes.js`: the links to the calendar from the start page, the class page and the course page.
- `exam/mcp-tools/school-year.js`: `get_calendar`, `set_time_off`, `fill_holidays`; the server instructions in `exam/mcp-tools/index.js`.
- `skills/`: the core skill that schedules sittings reads the calendar.
- `css/exam.css`: the calendar, light and dark. `i18n/en.json`, `i18n/de.json`: new keys (BabelEdit format), among them the names of the holidays.
- `test/`: unit checks for the holiday rules, the range arithmetic and the lessons functions; storage, rights and the closed year; the calendar page and the sitting forms in the browser (Chromium), with the layout measured in Firefox as well; the MCP checks.
- `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- No new dependency and no new deployment variable.
