## 1. Storage

- [x] 1.1 `exam/migrations/043-course-lessons.sql`: `course_lesson (course_id, username, weekday, period, label)` with the primary key over the first four, `label` nullable with `length(label) BETWEEN 1 AND 40`, `ON DELETE CASCADE` to `course`, `weekday BETWEEN 1 AND 5`, `period >= 0`, an index on `username`, and the closed-year insert, update and delete triggers through `course` → `class` as in `027-seating-plan.sql` (D1)
- [x] 1.2 `exam/classes.js`: `courseLessons(db, courseId, periods)` returning `{ weekday, period, username, name, label, title }` for configured periods only (D1a, D2), with names as the class's teacher list resolves them; `getCourse` returns it as `lessons` (D2)
- [x] 1.3 `exam/classes.js`: `setCourseLessons(db, courseId, username, lessons, periods)` replacing that username's rows in one transaction, trimming each label and storing an empty one as `NULL`, refusing a weekday outside 1 to 5, an unconfigured period, a label over 40 characters, and any lesson without periods configured, each with its own `exam.errors.classes.*` key (D3)
- [x] 1.4 `removeTeacher`: delete the removed username's `course_lesson` rows in the courses of that class, in the same transaction (D4)
- [x] 1.5 Unit checks beside the existing class and course checks: enter, replace and empty; two teachers in the same cell with different display names; a display name set, changed and emptied; refusals; the removed period filtered and back again when configured; cascade with the course; removal with the teacher; a closed year refused; a copied course without lessons

## 2. Routes and MCP

- [x] 2.1 Hand the parsed periods to the class routes and the MCP tools where `getCourse` is called (`exam/index.js`, `exam/routes-classes.js`, `exam/mcp-tools/school-year.js`, `exam/tests.js`)
- [x] 2.2 `PUT /exam/api/courses/:id/lessons` through `seen(req, "course", …)` with the session's username; `GET /exam/api/courses/:id` and the answer of the `PUT` carry `lessons` with `mine` (D3)
- [x] 2.3 The test detail carries `course.lessons` and `course.classLessons` (the class's other courses, with `subject`), each with `mine`, and the year's `startsOn` and `endsOn` where they are missing (D2)
- [x] 2.4 MCP: `get_course` returns `lessons` with `weekday`, `period`, `start`, `end`, `username`, `mine`, `label` and `title`; `update_course` takes optional `lessons` (each with an optional `label`) and replaces the caller's; update both tool descriptions and the course paragraph of the server instructions
- [x] 2.5 Checks: the route's rights (a class the teacher does not see is not found, a student is refused), `mine` per caller, and the four MCP scenarios of the delta spec

## 3. Lessons in `periods.js`

- [x] 3.1 `weekdayOf(date)`, `lessonsOn(lessons, date)` and `dayTimetable(periods, lessons, classLessons, date)` (D5)
- [x] 3.2 `defaultStart(periods, now, lessons)` and `defaultPeriods(periods, now, lessons)`: the first own lesson from today on, unchanged without own lessons (D5)
- [x] 3.3 Unit checks in `test/exam-periods.test.js`: the scenarios of the `school-periods` delta (Friday → Monday period 2; during the lesson; after its start window; only a colleague's lessons), `dayTimetable` (own, colleague and merged lessons of the course, a lesson with a display name, another course of the class, an empty day), and a week across the DST change

## 4. Course page

- [x] 4.1 `CourseView` in `exam/client/classes.js`: the timetable grid of D9 with checkboxes for the caller's lessons, the display-name field in a ticked cell (placeholder: the subject, saved on `change`), colleagues' names and display names in their cells, saving the whole set on each change through `saveStatus`, and nothing without periods
- [x] 4.2 `css/exam.css`: the grid (one-line rows, row header with number and clock times, quiet colleague names), light and dark
- [x] 4.3 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit, same keys): the heading ("Timetable" / "Stundenplan"), its help text, the weekday column heads, the checkbox label "{weekday}, lesson {n}", the name field's label "Display name, {weekday}, lesson {n}", and the refusals of 1.3

## 5. Sitting forms

- [x] 5.1 Browser-test helpers `choosePeriod(page, name, n)` and `periodOf(page, name)`; move every check that drives `select[name=period]`, `fromPeriod` or `toPeriod` off the selects and run those checks green
- [x] 5.2 `<sl-date-input>`: the `marks` property, `data-mark`, the dot, the title and the accessible name on a day, and a redraw when it is set (D6); a check beside the element's existing ones
- [x] 5.3 `exam/client/period-input.js`: `periodPopup(host, toggle, { rows, chosen, choose })` and `<sl-period-input>` with `value`, `rows`, `min`, the listbox popup, its keyboard and its placement (D7); load it where `date-input.js` is loaded
- [x] 5.4 `periodsEditor`: marks on the date, `<sl-period-input>` instead of the select, rows from `dayTimetable` on every date change, and the note beside the field (the lesson's `title` with its mark, or "no lesson of {subject}")
- [x] 5.5 The offline lessons editor: the same for the start lesson and the end lesson (`min` from the start lesson), the note at the start lesson
- [x] 5.6 Both clock editors: marks on the date and the button beside the start time that opens `periodPopup` and writes the chosen period's start into the field
- [x] 5.7 `drawSittingForm` and the offline plan pass the course's lessons to `defaultStart` and `defaultPeriods`; `rescheduleForm` gets the marked date and the picker and keeps its proposal (D8)
- [x] 5.8 A course without lessons, and a class without any: no marked day, rows with number and times only, no note; without periods nothing changes
- [x] 5.9 `css/exam.css`: the day marks (dot and ring), the period field, the popup's three-column rows with the chosen and the focused row, the marks in a row, light and dark, with a visible focus ring; the popup scrolls below the height of 17 rows
- [x] 5.10 i18n keys: the tooltip of a marked day ("{subject}: lessons {list}"), "no lesson of {subject}", "Pick a period", the popup's label, and the wording for colleagues

## 6. Verification

- [x] 6.1 Browser check, course page: tick and untick with the save status, the tick after a reload, a display name typed, kept after a reload and emptied again, a colleague's name in a cell that cannot be removed, keyboard switching, read-only in a closed year, no timetable without periods
- [x] 6.2 Browser check, date picker: strong and quiet marks on the right weekdays, the tooltip of a marked day, none outside the school year, an unmarked day still taken, the marks in both modes
- [x] 6.3 Browser check, period picker in the online form: the proposed next own lesson; rows with times; own, colleague and other-course rows; a lesson named `POSE` in its row, in the note and in the day's tooltip; choosing by mouse and by keyboard; the rows and the note following the date; scheduling outside the lessons
- [x] 6.4 Browser check, offline form: the proposed lesson with the test's duration, start and end lesson pickers, the end lesson's list starting at the start lesson
- [x] 6.5 Browser check, clock-time fields: picking a period writes its start, online and offline (end kept, duration recomputed), and typing still works
- [x] 6.6 Browser check: a course without lessons shows no mark and plain rows, a colleague's lesson does not change the proposal; then the targeted checks of every file touched, and `npm test` once
- [x] 6.7 Measure the period field, its popup and the marked month grid in headless Firefox on a static page with the real CSS, at 1440 px and 390 px, and compare with Chromium
- [x] 6.8 Run `SHOTS_FILTER='tests|course'` with `node AI/ui-review/shots/driver.mjs shots.mjs` and look at the course page and the sitting form with lessons entered

## 7. Documentation

- [x] 7.1 `docs-exam-module.md`: the timetable on the course page and what the sitting forms do with it; `docs-mcp.md`: `lessons` in `get_course` and `update_course`
- [x] 7.2 `AI/architecture.md`: the feature, the table, the route and the additions to `periods.js`
