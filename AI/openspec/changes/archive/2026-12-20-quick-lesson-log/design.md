## Context

The held mark and "Reached up to …" exist since `held-entries`: `PUT /courses/:id/plan/entries/:entry/held`, `PUT /courses/:id/plan/held` (all of a lesson) and `POST /courses/:id/plan/entries/:entry/continue` (with Undo), all in `exam/routes-plan.js`, with their rules in `exam/plan.js` (`setEntryHeld`, `markLessonHeld`, `continueEntry`). The start page's "Your next lessons" is read by `lessonsAhead` in `exam/home.js`, which walks `planOf(db, course, periods, { from, to, people, at })` per course the teacher has lessons in, and is drawn by `lessonsSection()` in `exam/client/classes.js`. The lesson log (`exam/client/plan.js`) opens at `?week=` or at `.sl-exam-plan-week.is-current` (line ~180). See proposal.md for the why, the delta specs for the behaviour.

## Goals / Non-Goals

**Goals:**
- One tap per entry to check it off from the start page, no new write path.
- Same rules as the lesson log, enforced by the existing server functions.

**Non-Goals:**
- No new bar entry (variant 3 was not chosen).
- No MCP change: `get_lesson_log`/`set_lesson_log` already cover held.
- No change to what "held" means or to the students' pages.

## Decisions

**D1 – One read, `lessonsToCheck`, beside `lessonsAhead`.** In `exam/home.js`, the same course selection as `lessonsAhead` (courses with a `course_lesson_teacher` row for the user in the current year), then `planOf` from 14 days back to today. A lesson qualifies when: not cancelled, taught by the user, started (`date < today`, or `date === today && start <= now`), and holds an entry with `kind !== "task" && !held`. Returned latest first, each with `courseId`, `monday`, date, period, start/end, class and course names and the entries as the plan gives them. `older` is the number of qualifying lessons before the window, from a second `planOf` from the year's start to the day before the window (only counted, not returned). Route `GET /api/exam/home/check` (name to match `/home/lessons`), loaded after the rest of the page like the next lessons. *Alternative:* extend `/home/lessons` with a `toCheck` part – rejected: it would make the next lessons wait for the year-long count.

**D2 – The window is a constant of 14 days.** Long enough for a week off plus a missed week; short enough that a teacher who never used "held" does not get the whole year on the start page (the `older` line tells them it exists, and the lesson log is the place to clear it). *Alternative:* the whole year – rejected for that reason; configurable – not needed yet.

**D3 – Tiles share the brick and the held controls with the lesson log.** The entry brick (`brickOf`/`pageLine` from `curriculum.js`, `heldMark` from `plan.js`) and the "Reached up to …" dialog move into a small shared module (`exam/client/held-controls.js`) used by both `plan.js` and the start page. On a tile, held is a toggle button directly on each page/text brick (✓ / empty box, accessible name "Mark as held" / "Held – take back"), not inside a menu: the point of the section is one tap. "Reached up to …" sits in the brick's menu; "Mark all as held" is a button on the tile. Each call goes to the existing endpoint of the tile's course; the answer is not used to redraw the section, only the tile (D4).

**D4 – A checked-off tile stays until reload.** After each write the tile re-reads its own lesson (`GET /courses/:id/plan?from=&to=` for that date, or the write's answer if it carries the lesson) and redraws in place; when no page/text entry is left un-held it gets the state `is-done` with the words "Checked off". The section's heading count is only recomputed on a reload. Removing the tile at once would move the next tile under the pointer – the same reason the lesson log never moves things on its own.

**D5 – Where the lesson log opens is decided by the server.** The teacher's plan answer (`planOf` for the requesting user, writable view only) gains `openAt: { date, period, monday } | null`: the oldest lesson of D1's rule in the window, for the requesting user. `plan.js` scrolls to `?week=` if given, else to `openAt`'s week and chooses that cell (the existing chosen-cell state), else to the current week. The students' answer and a closed year carry no `openAt`. *Alternative:* compute in the client from the drawn plan – possible, but the server already has the rule from D1 and the client would duplicate "taught by me" and "started".

**D6 – The card link.** In the course cards (`exam/client/classes.js`), `Lesson log` is added when `me.periods` is not empty, pointing to `/exam/courses/:id/plan` with the bar's query (`barQuery()`), same as the bar's entry.

## Risks / Trade-offs

- [Two `planOf` walks per course on every start page load, one over the whole year] → only for courses the teacher teaches; `planOf` is already used for whole-year views; the section loads after the rest, so it cannot slow the page's first paint. If it shows up, the `older` count can drop to a direct SQL over `plan_entry`.
- [A lesson running now is listed while it is still being taught] → intended: teachers often check off in the last minutes; the spec says "started".
- [Shared module refactor touches `plan.js`] → the lesson log's existing held and reached checks in `exam.test.js` / `exam-lesson-log-tasks.test.js` cover the move.
