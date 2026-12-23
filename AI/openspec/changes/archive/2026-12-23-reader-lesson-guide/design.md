## Context

See proposal.md for the motivation. Builds on `reader-theme-foundation` (the frame, the variables, the sidebar's tree view with the thumb index, the page number). The reference is the default state of `.impeccable/mocks/reader/tabellenbuch.html` (no `#tree`) and `AI/ui-review/shots/png/reader-after/*-guide.png`; both folders are ignored by git and exist on Gerald's machine only. Two things in the mock are wrong and are not built: it shows a ✓ for "held" (the students' plan never tells that, `exam/plan.js` `studentPlan`, held-entries D7), and its dates are invented.

What exists:

- `exam/routes-plan.js`: `GET /exam/api/my/courses/:id/plan` answers the whole students' plan of one course (`studentCourse`, `studentPlanFor`), and `studentPreviewFor` builds the class's view for a teacher. The students' page `/exam/my/courses/:id/plan` renders it.
- The reader already takes one fact from the module while it renders: `openTestsCheck?.(req)` in `getTopBar` (`obsidian.js`), a hook the module registers (`exam/index.js`), and the page hears changes through the event `sl-exam-open-tests`.
- Preferences are the `config` block with short keys (`reader-preferences.js`, Keycloak attribute or cookie).
- The reader must work without the module (`exam-foundation`: "A module failure never stops the reader").

## Goals / Non-Goals

**Goals:**

- The right view on first paint, with no second view flashing.
- One source for what a student is shown: the students' plan.
- No dependency of the reader on the module beyond optional hooks.

**Non-Goals:**

- Editing anything from the sidebar; marking entries as held; the teacher's lesson log page.
- A guide for readers without a course (anonymous, module off): they keep the tree.
- Showing the forecast where nothing is planned, beyond what the students' plan already contains.

## Decisions

**D1 - A second hook tells the reader the user's courses while it renders.** The module registers `lessonGuideCourses(req)`, synchronous like `openTestsCheck`: the user's courses with a plan in open years (`[{ id, subject, className }]`), from SQLite, empty for anyone else. `getSideBar` renders the switch, the chosen view and the course's name from it and from the preferences, so the first paint is right. Without the hook, on an empty list or when it throws, the sidebar is the tree as in `reader-theme-foundation`. Alternative: decide in the page script after a fetch. Rejected: the tree would show first and be swapped.

**D2 - The rows are fetched by the page.** `GET /exam/api/my/guide?course=<id>&from=<date>&to=<date>` answers `{ course, courses, weeks: [{ start, lessons: [{ date, period, takesPlace, reason, entries: [{ kind, name, number, href, pageKind }], tasks }] }], page }`. For a student it is cut from `studentPlanFor`; for a teacher from the course's plan with links decided by the teacher's own right to read. No field for held in either. `page` is filled when the request names the open page (`&page=<path>`): the lesson the page belongs to (first not over, else last), the nearest readable page before and after, and, when the chosen course does not name the page, the user's other course that does. The fetch runs after the page is shown; while it runs the pane shows the course's name and a quiet placeholder of fixed height. A failure removes the switch and shows the tree. The script that fills the pane is `exam/client/guide.js`, whose address the hook hands to the reader; the page script imports it, so an instance without the module neither has nor asks for it. A homework, project or test counts as an entry for the span. An entry the course's lesson plan shows through is shown as on the students' page and counts like one written down. Alternative: render the rows on the server. Rejected: `studentPlanFor` is asynchronous and reads permissions per page; it would put the module on the reader's render path.

**D3 - Before and after are rendered by the server for the folder and replaced by the page for the plan.** The folder's neighbours come from the listing the tree is built from (permission-filtered), so every page has them without the module. When D2's `page` is filled, the script replaces them and their caption. The swap happens below the fold.

**D4 - The line below the top bar is filled by the same answer.** Its place is reserved only when D1 says the user has courses, so a reader without courses has no empty band. A page the plan does not name collapses the band. The band has one height, empty and filled, so the text below does not move when the answer comes; the dates of the pages before and after stand at the page's end only.

**D5 - Matching a page to an entry is by corpus path.** An entry's `href` is the path the reader serves; the open page's path is compared after decoding. Embedded pages and anchors do not count.

**D6 - Preferences: `sv` and `gc`.** `sv`: `l` (lesson log) or `t` (tree); missing means lesson log when D1 lists a course. `gc`: the course id; a value that is not in D1's list is ignored and the course with the nearest next lesson is taken (computed by the hook: it returns the list in that order).

**D7 - The clock.** The page computes "now" and "over" from the lesson times in the answer, on a timer aligned to the next lesson boundary, as the students' lesson log page does (`lesson-plan`: "The lesson log marks what is over and what runs now"). The answer carries the school's wall clock (`now`) and each lesson's start and end as `HH:MM` in it, and the page follows it with the module's own `exam/client/lesson-time.js` (`schoolClock`, `followClock`), so a wrong clock in the browser changes nothing and there is one rule for "over".

**D8 - Wording.** The switch reads the word the students' pages already use for this record ("Lesson log" / "Lehrstoff"); "All pages" / "Alle Seiten" is new. No second name ("guide", "Leitfaden") appears in the interface. Internal names use `guide` to keep them apart from the module's `plan`.

**D9 - Teachers.** A teacher's courses come from the same hook (courses they teach). On module pages the sidebar opens folded (`exam-navigation`) and the view applies when it is opened. The teacher switch to the student view does not change the list of courses: it is the teacher's own guide.

## Risks / Trade-offs

- [A second query on every page render] → the hook is one indexed SQLite read. Laying out each course's next lesson for their order cost about 1.3 ms a course, so it is remembered for a minute per course; measured on 48 courses with 40 weeks of entries each (see tasks 5.2).
- [The guide and the students' page drift apart] → both are cut from `studentPlanFor`; a unit test compares the guide's span with the same weeks of the plan for a seeded course.
- [Leaking a page's name the class may not read] → names without links are already what the students' plan shows; the guide adds nothing. The test for another class's course asserts the "does not exist" answer.
- [Shared demo accounts carry `sv` and `gc`] → checks set both; the harness baseline gains them.
- [A course id in a preference outlives the course] → D6 ignores it.
- [Long course lists for a teacher] → a native select; no search.

## Migration Plan

No data migration. Preferences without the new keys behave as specified. Rollback is a revert; stored `sv`/`gc` are ignored by the old code.
