## 1. Baseline and test helpers

- [x] 1.1 Pull, then run `SHOTS_FILTER` over bar, start, class, gradebook, student page and screen with `node AI/ui-review/shots/driver.mjs shots.mjs` and `probe.mjs`, and keep the numbers (bar height at 390/1440, page widths 563/421) as the "before"
- [x] 1.2 Add a browser-test helper `chooseInBar(page, position, label)` (and `createInBar(page, what)`) and move every check that drives `select[data-position]` or `button[data-create]` to it, still against today's markup; run those checks green

## 2. Breadcrumb on the server

- [x] 2.1 `exam/bar.js`: render each position as a crumb button with a hidden listbox (options with `data-value` and `data-keep-*`, chosen one marked), positions only up to the last with a value plus one "Choose …" crumb, dropped when it would offer nothing (D1, D3)
- [x] 2.2 Move creation into the lists as a last `data-create` entry with the place named ("New class in 2026/27"), admin-only for classes, offered only with every position to the left chosen; remove the "+" buttons
- [x] 2.3 Render the tabs: Gradebook (course chosen, semester or `semesterToday`), Tests, Question pool, Grading scale (course chosen), Seating plan (class chosen, popup), Photos (photo admin); mark the current one; gradebook route passes `current: "gradebook"` (D4)
- [x] 2.4 Render the phone summary line (`class · course · semester-short` and current tab) in the bar's markup (D5)
- [x] 2.5 Add the i18n keys (`exam.bar.chooseClass`, `chooseCourse`, `chooseSemester`, `newClassIn`, `newCourseIn`, tab names, summary) to `i18n/de.json` and `i18n/en.json`

## 3. Breadcrumb on the client

- [x] 3.1 `exam/client/bar.js`: open/close lists, one at a time, outside click and Escape close, focus back on the crumb (D2)
- [x] 3.2 Keyboard: Enter/Space/Down open with the chosen entry active, Up/Down/Home/End move via `aria-activedescendant`, Enter chooses, Tab closes
- [x] 3.3 Choosing: reuse `destination`/`keptDestination`/`samePage`; choosing the chosen value opens the overview; a `data-create` entry calls `openCreator`; keep `openCreatorOf` working for page buttons
- [x] 3.4 Cascade: drop `isModuleStart()` as a trigger, keep the year-choice cascade (D10)
- [x] 3.5 Phone toggle on the summary line; `publishBottom` publishes only the top bar's height while the bar is not sticky (D5)
- [x] 3.6 `css/exam.css`: crumb, separator, listbox, "New …" entry, tabs at the right, one line at 1440 px; ≤700 px summary line, stacked open state, `position: static`; uses the design variables only

## 4. Headings, titles and sidebar

- [x] 4.1 `teacherShell`: `<h1>` gets the page name only, document title `record – page` with the record from `barState` (D6)
- [x] 4.2 Remove long headings from the callers (gradebook `heading`, live, projects, seating, tests, pool, photos); the class page stops rewriting its `h1`
- [x] 4.3 Smaller `h1` below 700 px
- [x] 4.4 `wrapInPage` option `sidebarFolded` rendered by `teacherShell`, so module pages open folded above 1024 px; ☰ toggles from there, nothing stored (D7)

## 5. Start page

- [x] 5.1 `GET /exam/api/home?year=`: running sittings with end time and writing/submitted/flagged counts, sittings up to the end of day +7, unreleased columns with results per course, and the courses of classes the user is entered in with students/tests/projects counts; scoped by `classScope`; the first three only for the current year (D8)
- [x] 5.2 Server unit tests for the route: scope (another teacher's class is absent), the seven-day edge in Vienna time, an unreleased column without results not counted, an admin entered in no class gets no courses
- [x] 5.3 `ClassesHome`: "Now and this week" section (running → upcoming → unreleased, links to live view, class screen, test page, gradebook; one line when empty)
- [x] 5.4 Course cards (class · subject, counts or "no test yet", Gradebook and Tests links; empty note pointing below)
- [x] 5.5 Move the year heading, dates, actions, classes table, next classes, close and retention unchanged into one disclosure, closed on the current year with per-user state, open on any other year (D9)

## 6. Class page

- [x] 6.1 `/classes/:id` answers each course's test count
- [x] 6.2 `ClassView` order: header line (year, teachers, seating plan), admin teacher picker folded, course cards with `+ Course`, roster, adding students (D11)
- [x] 6.3 Roster: no date for students on it since the year began, "since" for late joiners; quiet remove control with the student's name as accessible name, red on hover/focus; two tables side by side above 1024 px
- [x] 6.4 Directory search as a form (Enter searches) with the three answers: list, nobody found, everyone already on the roster (D12)

## 7. Phone widths

- [x] 7.1 At 390 px find the widest element on the student's page in a course and on `/sittings/:id/screen` and fix it at its rule; tables that need width scroll inside their frame (D13)

## 8. Verification

- [x] 8.1 Browser checks for the bar: path text, choosing with mouse and keyboard, keeping class/course on switch, "Choose …" crumb, creating through the list, admin-only class creation, tabs and their marking, one line at 1440 px, one line and not sticky at 390 px
- [x] 8.2 Browser checks for headings and titles (gradebook `Gradebook` / `4AHIF WMC – Gradebook`), sidebar folded on a module page and shown on the next corpus page
- [x] 8.3 Rewrite the single-choice checks to the year-choice path; add one that `/exam/` stays open for a single-course teacher
- [x] 8.4 Browser checks for the start page (running sitting reaches the live view in one click, card reaches the gradebook in one click, quiet week line, admin folded state remembered)
- [x] 8.5 Browser checks for the class page (cards above the roster, no date for regular students, Enter searches, everyone-already-there line) and for both 390 px widths (`scrollWidth <= innerWidth`)
- [x] 8.6 Run the shots and probe again and compare with sketches 3, 6, 8 and the numbers from 1.1
- [x] 8.7 Run the affected checks, then the full `npm test` once
