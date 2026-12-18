Source: AI/open-proposals.md, entry "Termine (Events) im Kalender: Matura, Notenschluss"

## Why

Today the calendar (`school-calendar`) knows only **time off**: days or periods on which no lesson takes place. The dates that matter most for planning tests are not time off: the written and the oral Matura, and the **grade deadline** (*Notenschluss*) of each semester. Lessons still take place on them, so today they cannot be entered. A teacher who plans a test after the grade deadline finds out too late. Decided by Gerald on 2026-12-18: the calendar gets **events**, with fixed kinds and colours, shown wherever a date is chosen or a week is planned.

## What Changes

- **Events, a second kind of calendar entry.** An event is a whole day or a range of whole days, with no clock times. It belongs to the school, a class or a course, like time off. It has one of four kinds: **Matura written**, **Matura oral**, **Grade deadline** (a single date) and **Other**, which carries a free-text name. Every kind has its own fixed colour, and the grade deadline is emphasised. Each kind also has a shape, so the colour never carries the meaning alone. An event never cancels a lesson. It can lie on a day off or on a school day.
- **Rights as for time off.** The school's events are an admin's. A class's and a course's events belong to every teacher who sees the class. Closed years are read-only. The existing time-off rule (school level: admins only) is checked again in the browser and over MCP, so that both entry types follow the same rule.
- **Calendar page.** The year view shows events as marks in the corner of the day, beside the time-off pattern, so a day can show both. Tooltips, accessible names and the legend name them. The marking toolbar's choice of what to mark offers the four event kinds on every level, in addition to the time-off kinds. A click, a drag, or a week or month click toggles the chosen event kind on the page's level. Marking *Other* opens the name field. A list of the level's events stands below the list of time off, with a name field and Undo on removal. The week view names a day's events in the day's head.
- **Date pickers.** Every `sl-date-input` that chooses a date of a course gets the events that course sees, marked with their kind's shape and named in the tooltip. That covers a test's sitting, a gradebook column, a homework's due date and handout date, a project's planned start, and a new project or offline test. The existing lesson and time-off marks stay.
- **Grade-deadline hint.** A sitting of a test, or a gradebook column, whose date lies after the grade deadline of its semester shows a hint. The hint appears beside the date field while the date is chosen, and on the test's page and the column's head once saved. It is a hint only: nothing is refused.
- **Shown elsewhere.** The start page's "Your next lessons" names the events of the coming seven days. The lesson log's Info column names a week's events. Students see the events of their class and course in their lesson log, and none of the calendar.
- **MCP.** `get_calendar` also returns `events`. A new tool, **`set_event`**, marks or clears an event on one level, with the same rights as `set_time_off`.
- **Database:** migration `047-calendar-events.sql` adds the table `calendar_event`, with the closed-year triggers. No existing row changes.

## Capabilities

### New Capabilities

- `calendar-events`: events in the calendar: their kinds, levels, rights and marking; how the calendar, the date pickers, the start page and the lesson log show them; the grade-deadline hint.

### Modified Capabilities

- `school-calendar`: the marking toolbar offers event kinds on every level, so a class's or a course's calendar now offers a choice of what to mark. The legend and the tooltips include events.
- `mcp-school-year-tools`: `get_calendar` returns events, and a new tool sets and clears them.
- `exam-home`: "Your next lessons" names the events of its seven days.
- `lesson-plan`: the Info of a week names its events, for teachers and students.

## Impact

- New `exam/migrations/047-calendar-events.sql`; `exam/calendar.js` (events next to time off: read, set or clear per level, merge, `checkAccess` reused); `exam/routes-calendar.js` (event routes); `exam/undo.js`.
- `exam/client/calendar.js`, `exam/client/calendar-names.js` (marks, legend, mark choice, events list, week head); `exam/client/date-input.js` (a mark may carry events); the callers in `exam/client/tests.js`, `gradebook.js` and `projects.js`; the course payloads that already carry `timeOff` also carry `events`.
- `exam/home.js` and `exam/client/classes.js` (start page); `exam/plan.js` and `exam/client/plan.js` (Info, students' plan).
- `exam/mcp-tools/school-year.js`, the server's instructions (`set_event` is a tool that changes data); `docs-mcp.md`, `docs-exam-module.md`, `AI/architecture.md`.
- `i18n/en.json`, `i18n/de.json` (BabelEdit format, same keys in both); the CSS for the event colours in light and dark mode.
- Checks: `test/exam-calendar.test.js`, `test/mcp-tools.test.js`, the calendar, the gradebook and the plan browser groups, `test/coverage-map.json`.
- secureLectures: none beyond the merge. The migration runs at deploy time.
