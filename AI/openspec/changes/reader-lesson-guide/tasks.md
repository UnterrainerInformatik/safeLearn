## 1. The module's side

- [x] 1.1 `lessonGuideCourses(req)` in `exam/`: the user's courses with a plan in open years, students by roster and teachers by the courses they teach, ordered by the next lesson; registered as a hook beside `openTestsCheck`; unit tests for a student with one and two courses, a student on no roster, a teacher, a closed year
- [x] 1.2 `GET /exam/api/my/guide` (design D2): weeks around a date for one course, cut from `studentPlanFor` for a student and from the plan with the teacher's own readability for a teacher; no held field; a course that is not the user's answers as a missing one
- [x] 1.3 The `page` part of the answer: the lesson a page belongs to, the nearest readable pages before and after in the plan, and the user's other course that names the page (design D5)
- [x] 1.4 Unit tests: the guide's span equals the same weeks of the students' plan for a seeded course; holidays and cancelled lessons; a page the class cannot read has no link and is passed over for before and after; another class's course; without a session

## 2. The sidebar's two views

- [x] 2.1 Read `sv` and `gc` from the preference block and store them through the existing write; extend the harness baseline
- [x] 2.2 `getSideBar`: with courses from the hook, render the switch, the chosen view's pane and the course's name or list; without the hook, an empty list or an error, render the tree only (design D1)
- [x] 2.3 The lesson log pane in the theme of `reader-theme-foundation`: week headings, lessons with weekday and date, entries with number, name and kind, days off and holiday spans, homework handed out and due, "Earlier weeks"; no sign of held
- [x] 2.4 `obsidian-page.js`: fetch the guide after the page is shown, fill the pane, switch views and courses without a reload, keep the search above both, fall back to the tree on a failure
- [x] 2.5 Today and over by the clock, on a timer aligned to lesson boundaries (design D7)
- [x] 2.6 i18n: the existing word for the lesson log, "All pages", the course list's name, "Earlier weeks", today, the line for a page of another course, in English and German

## 3. The page

- [x] 3.1 Before and after at the end of every page from the folder's order on the server, with the folder named; one below the other at 640 px and below (design D3)
- [x] 3.2 The line below the top bar, its place reserved only for readers with courses, filled from the guide's `page` part and collapsed when the plan does not name the page (design D4)
- [x] 3.3 Replace before and after by the plan's when the plan names the page; the line that offers the other course

## 4. Checks with the module on

- [x] 4.1 Seed for the checks: a class with two courses that have plans naming pages of the demo corpus, one page readable by teachers only, a holiday, a homework; the second demo accounts get the same roles
- [x] 4.2 Student with a course: first page starts in the lesson log view with no tree shown first; switching is remembered on the next page; searching from the view covers the corpus
- [x] 4.3 Student with two courses: choosing a course is remembered; a page of the other course offers the change and does not switch
- [x] 4.4 The line and before/after by the plan on a planned page; none and the folder's order on a page outside the plan; a page not readable is passed over
- [x] 4.5 A lesson ending while the page is open turns to over (clock moved in the browser)
- [x] 4.6 Student on no roster, teacher without a course, anonymous instance and an instance without the module: tree only, no switch, no guide request; a failing guide request leaves the tree and a readable page
- [x] 4.7 A teacher sees their courses and a link to a teacher-only page; a student sees its name without a link
- [x] 4.8 Before and after by the folder for an anonymous reader, at the first and the last page of a folder, and past a hidden page

## 5. Verification and records

- [x] 5.1 Extend the step file of `AI/ui-review/shots/` with the lesson log view, the course list, the line on a page and the page's end at 1440, 820 and 390 px, light and dark, in Chromium and Firefox; compare with `reader-after/*-guide.png`
- [x] 5.2 `tools/exam-load-check.mjs` before and after for a page render with the hook (that tool renders no reader page, so the hook was timed on its own on 48 courses: 5.6 ms median for a student with four courses, 0.2 ms after the next lesson is remembered for a minute; 0.2 ms for a reader without a course)
- [x] 5.3 Run the unit group and the affected browser groups; ask Gerald before a full `npm test`
- [x] 5.4 Update `docs-exam-module.md`, `AI/architecture.md` and the reader's section of `DESIGN.md`
- [x] 5.5 A folder chosen from the thumb index gets the open topic's head in the tree (reported by Gerald on 2026-12-23)
