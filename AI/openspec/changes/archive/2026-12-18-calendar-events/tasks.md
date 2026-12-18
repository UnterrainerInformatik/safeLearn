## 1. Storage and server logic

- [x] 1.1 Add `exam/migrations/047-calendar-events.sql`: table `calendar_event` (design D1), indexes, closed-year triggers as in 044
- [x] 1.2 `exam/calendar.js`: `calendarEventsOf`, `setEvent` (per kind subtract/insert/merge, grade deadline single date, whole days only, within the year), `renameEvent`, `deleteEvent`; events included in what a level sees (class page incl. its courses)
- [x] 1.3 Unit checks in `test/exam-calendar.test.js`: kinds, single-date grade deadline, range outside the year, two kinds on one day, clearing a day out of a range, merging, idempotence, cascade on class/course delete, next-year copy without events, closed year refused
- [x] 1.4 Rights check for both entry types: a teacher who is not an admin is refused on the school's level for time off and events, in the routes and over MCP; a teacher of the class may write the class's and course's level; others get not found; students refused

## 2. Routes and undo

- [x] 2.1 `exam/routes-calendar.js`: calendar GET returns `events`; `PUT /calendar/events`, `PATCH`/`DELETE /calendar/events/:id`
- [x] 2.2 `exam/undo.js`: snapshot and restore a level's events for marking, clearing and removing
- [x] 2.3 Course payloads that carry `timeOff` (test, gradebook overview, project, homework) also carry `events`

## 3. Calendar page

- [x] 3.1 `exam/client/calendar-names.js`: the four kinds with names (en/de), colours (CSS custom properties, light and dark) and shapes; shared `eventMark(kind)`
- [x] 3.2 Year view: event marks in the day's corner beside the time-off pattern; tooltip and accessible name with kind, name, level; legend names the four kinds
- [x] 3.3 Toolbar: one "What to mark" choice (time off kinds per level + four event kinds), reset to free on load; click, drag, week and month act on the chosen kind; grade deadline range refused with a notice; name field after marking; Undo
- [x] 3.4 Week view: events named in the day's head; with an event chosen the head toggles it, cells change nothing
- [x] 3.5 List of the level's events below the time off: dates, kind, name field saving as it changes, remove with Undo; read-only in a closed year and for those who may not write

## 4. Date pickers and the grade-deadline hint

- [x] 4.1 `exam/client/date-input.js`: a mark may carry `events`; draw them below the number, join names into title and accessible name
- [x] 4.2 `exam/client/event-marks.js`: `withEvents(marks, events)`; shared `gradeDeadline(events, year, iso)` (earliest deadline within the date's semester)
- [x] 4.3 Wire every course date picker: sitting forms and new project/offline test (`tests.js`), column dialog and homework handout date (`gradebook.js`), planned start and due date (`projects.js`)
- [x] 4.4 Hint beside the date field in the sitting form and column dialog; at sittings on the test's page; icon with tooltip in the column's head; never by colour alone, never refusing

## 5. Start page and lesson log

- [x] 5.1 `exam/home.js` `lessonsAhead`: events of the seven days the teacher sees; days with events but no lessons listed; multi-day event once under its first day; `noLessonsAhead` ignores events
- [x] 5.2 `exam/client/classes.js`: draw the events in "Your next lessons"
- [x] 5.3 `exam/plan.js`: `week.events` for the course (teacher and student routes); `exam/client/plan.js` `info(week)` draws them first, no calendar link for students

## 6. MCP

- [x] 6.1 `get_calendar` returns `events` (level, fromDate, toDate, kind, name in the caller's language)
- [x] 6.2 New tool `set_event` (level, from, to, kind, on, label) with `writes`; listed among the changing tools in the server's instructions
- [x] 6.3 MCP checks in `test/mcp-tools.test.js`: read, set, idempotence, admin-only school level, grade-deadline range refused

## 7. Texts, docs, checks

- [x] 7.1 `i18n/en.json` and `i18n/de.json`: same keys in both (BabelEdit), kind names, legend, choice, notices, hint, list
- [x] 7.2 Browser group checks: marking an event in the class's calendar, grade deadline on a date picker, the hint in the column dialog, events in a student's lesson log; measure the year view in Chromium and Firefox at 1440 and 390 px, light and dark
- [x] 7.3 `test/coverage-map.json` for the new requirements
- [x] 7.4 Docs: `docs-exam-module.md` (events, one per kind/level/day), `docs-mcp.md` (`set_event`, `events` in `get_calendar`), `AI/architecture.md`
