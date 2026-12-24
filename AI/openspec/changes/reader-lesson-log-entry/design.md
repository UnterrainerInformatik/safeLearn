## Context

See proposal.md for the motivation. What shapes the approach:

- The top bar is built in `obsidian.js` and is the same on corpus pages and on module pages (`wrapInPage`), with `obsidian-page.js` loaded on both. The "Tests" button (`slExamsButton`) is shown to every session not acting as a teacher when the module is active.
- `lessonGuideCourses` (`exam/guide.js`) answers a user's courses with a lesson log, students' and teachers' together, next lesson first, synchronously, with the order cached a minute per course. The reader gets it through `registerLessonGuide`.
- The students' lesson log page is `/exam/my/courses/:id/plan`; `studentCourse` admits roster members only.
- `/` is redirected in `app.js`: the last visited page when `preferences.sl == 1` and one is stored, else `getStartPage()`. The home link of the top bar links to `getStartPage()` directly, not to `/`.
- Preferences are one JSON block (Keycloak attribute `config`, or a cookie without an identity provider), parsed by `parsePreferences`; the page script writes the whole block on every change.
- Found while reading: the page script loads `sl: a.sl || 1`, so a stored `0` becomes `1` in the browser, and the next save of any preference stores `1`. In practice everybody who ever changed a setting starts with the last visited page, and turning it off does not last.

## Goals / Non-Goals

**Goals:**
- One rule for "this session has lesson log courses as a student", used by the button, the setting and the root.
- The root's decision as a pure function that unit tests cover.

**Non-Goals:**
- No change to the lesson log page, to `/exam/my` or to the sidebar's view.
- No button for teachers.
- The lesson log page does not remember a course by being opened; only a choice does.

## Decisions

**D1 - The student's courses come from `lessonGuideCourses`, narrowed to the roster.** `lessonGuideCourses` gets an option that leaves the teacher branch of its query out; the module registers the result as `studentCourses(req)` beside `courses` in `registerLessonGuide`. The reader shows the button when the session is not acting as a teacher (the rule of the "Tests" button) and the list is not empty. A teacher in student view who is on no roster gets no button, since the page behind it would refuse them. *Alternative:* `myPlanCourses`, which lists the links on `/exam/my` - but it also names courses without any entry, and it has no order by next lesson.

**D2 - With several courses the button is a menu button, drawn by the server.** One course: an `<a>`. Several: a `<button aria-haspopup="menu" aria-expanded>` and a list of links, built with the top bar, opened and closed by the page script (Escape, outside click, arrow keys). No request is needed to open it. The remembered course is `gc` when it is in the list, else the first, the rule `guideOf` already applies. *Alternative:* always link to the remembered course and switch on the lesson log page - rejected, Gerald decided on a list.

**D3 - A choice in the list stores `gc` and then follows the link.** The links are plain `href`s, so they work without script; the click handler awaits `setParam("gc", id)` first, as `chooseGuideCourse` does. *Alternative:* a query parameter the lesson log page stores - a write on a GET, and Keycloak attribute writes of one account must not overtake each other.

**D4 - A new preference `st` with `h`, `l`, `v`; `sl` stays as the fallback.** `st` absent means "never chosen". `parsePreferences` passes `st` through when it is one of the three. The decision, in one exported function `startTarget({ st, sl, lastVisitedUrl, studentCourses, gc, startPage })`:

1. `st = l`, or `st` absent and `studentCourses` not empty and the session not acting as a teacher: the lesson log page of the remembered course, or the start page without a course.
2. `st = v`, or `st` absent and `sl == 1`: the last visited page, or the start page without one.
3. Otherwise the start page.

So a student's stored `sl = 1` does not keep them from the new default: with the `|| 1` above it is no choice they made. A student who wants the last visited page chooses it and gets `st = v`. *Alternative:* extend `sl` with a third value - every place that reads `sl == 1` would silently change meaning for stored blocks.

**D5 - The setting is a choice group, and the toggle goes.** `choiceGroup` as for the language. It shows the effective value (D4 without the fallbacks to the start page) computed by the server, so a student who never chose sees "Lesson log" chosen. Choosing writes `st`; `sl` is written along as `1` for `v` and `0` otherwise, so an older tab or a rollback reads something sensible. The page script loads `sl` as stored.

**D6 - A failure reads as "no course".** The call for the courses is wrapped as in `guideOf`: logged, then no button, no option, and the root goes on with rule 2.

**D7 - The button's look follows the "Tests" button**: class `sl-exam-button`, label hidden where the "Tests" label is, hidden with the rest of the menu while a test is written (`sl-writing`). Icon `CalendarDays`. Never violet; it has no state.

## Risks / Trade-offs

- [Students who relied on the last visited page land on the lesson log after the deploy] → intended by Gerald's decision; one choice in the settings brings it back, and it then lasts, which it did not before.
- [Readers other than students whose block holds `sl = 1` only through the `|| 1` keep starting with the last visited page] → unchanged for them; turning it off now works.
- [A top bar with one more button at narrow widths] → icon alone below the breakpoint of the "Tests" label; measure at 390 px in Chromium and Firefox.
- [`lessonGuideCourses` runs on every page for the button] → `guideOf` already calls it once per request; the student list is taken in the same call and kept on the request.

## Migration Plan

No data migration. Rollback is the previous build: `st` is ignored by it and `sl` holds a matching value for everybody who chose.
