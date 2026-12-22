## Context

See proposal.md for the motivation; the specs hold the behaviour. What shapes the approach:

- The three pages are vanilla custom elements that redraw as a whole after every change. `PlanView` (`exam/client/plan.js`) draws the lesson log, `MyPlanView` the students' page, `ForecastView` the lesson plan; they share the panel, bricks, keys and dragging. `CurriculumView` stands alone. `change()` sends, `refresh()` runs `load()` again: the page's GETs run after every edit, not once per visit.
- Several parts exist and only need extending: the sticky bar with the months and "This week" (`yearHead`), a lesson's day and time in its cell (`.sl-exam-plan-cell-when`, hidden outside the open week above 700 px), `?course=` in a link that sets the bar's course, `nowOrNext()` on the lesson plan.
- The lesson plan's page gets a course's dates from `GET /courses/:id/lesson-dates`: the lessons that take place per semester and the time off, placed by "after n lessons". It has no columns.
- Planning entries are written in about twenty places. Undo (`exam/undo.js`) snapshots whole rows (`SELECT *`) before and after a change, puts them back with all columns, and refuses when the rows differ from its "after".
- `set_curriculum`, `set_lesson_plan` and `set_lesson_log` delete and insert rows. `plan_entry.id` has no AUTOINCREMENT, so SQLite may give a deleted row's id to its successor.
- The MCP tools answer from the same readers as the routes (`getCurriculum`, `getForecast`, `planOf`, `listCurricula`), and their answers must stay as they are.

## Goals / Non-Goals

**Goals:**

- Rules that can be wrong (rows, fit, what counts as changed, what a visit is) live in functions without DOM or request and are checked by unit tests.
- One place that records authors, so no writer can forget it.
- No new round trip on editing except the marks' own.

**Non-Goals:**

- No history table and no diff of what an entry said before.
- No virtualised or partial redraw of the grids.
- No change of the MCP tools' schemas or answers.

## Decisions

### D1: The change marks stay in this change, as its last group

They are the only part with a migration, but they depend on nothing the other groups build and nothing depends on them. They become the last group of tasks with a commit of their own. If they must wait, `planning-change-marks` and the one requirement in `mcp-planning-tools` move to another change without touching the rest.

*Alternative:* a change of their own now. It would repeat proposal, checks and docs for the same three pages, and Gerald chose all four groups together.

### D2: Authors are recorded by comparing the record before and after a write

Migration 057 adds to `curriculum_item`, `forecast_entry` and `plan_entry` four nullable columns: `added_at`, `written_at`, `written_by`, `written_via` (`page` or `mcp`). NULL means "before this was kept". It adds columns only and updates no row, so the closed-year triggers stay in place.

A new module `exam/planning-marks.js` has `recorded(db, record, by, change)`, with `record` as `{ kind: "curriculum" | "forecast" | "course", id }` and `by` as `{ username, via }`. In one transaction it reads the record's rows, runs `change()`, reads them again and stamps the difference:

1. A row whose id and content are what they were keeps its stamp. Moving, pushing, reordering and holding change no content, so they need no special case.
2. Every other row looks for a vanished row of the same content, each used once, and takes over its stamp. This is what a whole rewrite needs.
3. What is left is stamped: with a known id only `written_*`, otherwise `added_at` too. The whole writers pass `{ rewritten: true }`, which skips the "known id" case, because an id may be reused there.

Content is path, text, role and, on `plan_entry`, `reached_to` and `continued_from`. Task bricks (`task_id`) and dividers are left out.

The routes and `exam/mcp-tools/planning.js` call it, since only they know the user and the way in. It runs **inside** `withPlanChange`, `withCurriculumChange` and `withForecastChange`, so Undo's "after" contains the stamps and a restore brings the old ones back with the row. Outside, every Undo would be refused.

Writes that follow from another record stay unstamped: a corrected path on the references page, an online test's new title or a planned item's new file carried into lesson plans and lesson logs. The curriculum's own item is stamped, as its writer goes through `recorded`.

*Alternatives:* a `by` argument in each of the twenty writers, where a forgotten one is silent and whole rewrites still need the comparison; triggers, which know no user; a side table keyed by entry id, which breaks on reused ids and is not covered by Undo.

### D3: A visit is reported by the page, and the marks are an answer of their own

Table `planning_visit (username, record_kind, record_id, since, seen_at, PRIMARY KEY (username, record_kind, record_id))`, with an AFTER DELETE trigger on `curriculum`, `forecast` and `course` that removes a record's visits.

- `POST /exam/api/planning-visits { kind, id }`, sent once per page load: when `seen_at` is 30 minutes old or more, `since` becomes `seen_at`; then `seen_at` becomes now. A first visit starts with `since` = now, so nothing is marked at first, but what an assistant writes right afterwards is marked on a reload.
- `GET /exam/api/planning-visits/:kind/:id`, sent with each `refresh()`: the marks, moving nothing.
- `POST …/:kind/:id/seen`: `since` and `seen_at` become now.

All three answer `{ since, marks: [{ id, word: "new" | "changed", by, at, via }] }`: rows with `written_at > since`, without those with `written_by` = the reader and `written_via` = `page`; `new` when `added_at > since`. They use the page's own rights (`courseOf` for a course), and in a closed year they answer no marks and keep no visit. No route answers another teacher's visit.

*Alternatives:* counting the GET as the visit, which runs after every edit and also for MCP; stamps inside the records' answers, which would change the MCP tools' answers.

### D4: The mark is a word in the brick's line

The word stands after the kind's tag, as part of the line. It is drawn when the page opens and goes when the entry is edited or all is marked as seen; pointing never makes it appear, so it needs no overlay. An overlay on the brick's edge would sit where the tools' chip appears and cover the neighbour in a dense lesson. Who, when and "by an assistant" are its title and part of the brick's description.

Narrowing hides rows, cells' weeks or blocks without a mark with the `hidden` attribute after a draw; the state is a field of the view, not stored. `neighbour()` skips hidden rows, and the choice moves to the first marked lesson. Escape reaches it only when no field, menu or brick used it.

### D5: The lesson plan's rows come from one function

`exam/client/plan-rows.js`, without DOM, like `lesson-time.js`:

- `datedRows({ count, lessons, columns, off })` answers the rows of a semester in order: `{ kind: "week", monday, cells }` with one cell per column (a lesson's index or null), `{ kind: "off", off }`, and `{ kind: "beyond", cells }` for lessons the course has no date for. A week parted by time off is two rows with the same `monday`.
- `countedRows({ count, perWeek })` answers today's layout without dates.
- `fitOf(planned, takePlace)` answers `{ planned, takePlace, open, over }`.
- `openingLesson(...)` answers the lesson to open at: first of this week, else running or next, else the last dated one, none after the year.

`ForecastView.table()` only turns rows into elements. `lesson-dates` additionally answers `columns` (`weekday`, `period`, from `columnsOf`) and each lesson's ISO week number, so the server stays the one that numbers weeks. Rows keep `data-week` (now the Monday), so the arrow keys cross a parted week as they do today, and moving up or down keeps the column.

*Alternative:* the server lays the rows out. But the page redates locally after every change without asking again, and that should stay.

### D6: The dates' course is the bar's course

A course in the "Used by" line is a plain link `/exam/forecasts/:id?course=<course>`, the pattern the curriculum's list uses already. There is one choice, kept by the bar, and nothing to synchronise. `GET /forecasts/:id` answers `users: { courses, count }` from `coursesChoosing` over open years, added in the route and not in `getForecast`, which the MCP tool reads.

After a copy, the dialog leaves `{ copy, from, course }` in `sessionStorage`; the copy's page reads and removes it. So the notice shows once and not after a reload. A query parameter would stay in the address and in bookmarks.

### D7: Dates, bar and legend of the lesson log

- The day in `.sl-exam-plan-cell-when` is shown in every week, the time only where it is shown today. `aria-hidden` stays, since the cell's name already says the date. The week column uses `weekdayDay` of the Monday; the range in the open week stays.
- The semester buttons stand beside "This week", outside the part of the bar that scrolls sideways. Below 700 px they are short ("S1", "S2") with their full name for assistive technology. `markMonth()` also marks "This week" and the semester in view with `aria-current`.
- The legend is one function that draws sample trays and bricks with the grid's own classes inside an `inert` container, so a changed look changes the legend. It takes what the reader's page can show (student or teacher, lesson plan or none). The students' line is a `details` element whose state is kept in `localStorage`.

### D8: The panel's count uses the ticks

"Not planned" is an item without an entry in `usesOf()`, the source of the ticks, so count and tick cannot disagree. Narrowing is a field of the view and filters `curriculumList()`. Because a planned item leaves the list, `addItem` and the drop work out the neighbour that takes the focus before they send.

### D9: Kinds in full

`kindBadge()` looks up `exam.kinds.<KIND>` and falls back to today's "Kind XYZ". The full name becomes the tag's title and accessible name (`role="img"`); no hidden text is added, since labels of dragged bricks are read from `textContent`. The names of a brick's controls keep the letters, as `planning-bricks` says.

### D10: The curriculum's page

- **Gone pages** are counted on the client from `item.dead`. `PATCH /curriculum-items/:id` also accepts `path`, through `withCurriculumChange` for Undo. It changes this item only. When the new page is graded work of the same type and has no settings in this curriculum yet, it gets a copy of the old page's; `sweepSetups` then removes settings nobody names. The planned settings dialog keeps its "another file" for every place at once (`changePage`).
- **The list's numbers** come from an option of `listCurricula` that only the route sets, so `list_curricula` answers what it did. Whether a page exists is a lookup in memory.
- **Folded blocks** are ids in `localStorage` per curriculum. A folded block keeps its items in the document with `hidden`, so `dropAt` counts positions as before; its head is the drop target. A step by keyboard into a folded block unfolds it, since the page then leads to that item.
- **The empty curriculum** opens the first semester's field through the existing `open` set, once.

### D11: The picker

`pickPages({ courseId, inUse })` takes a map from path to block titles, which only the curriculum's page passes. Ticks stay one set of paths; a folder's state (`checked`, `indeterminate`, `disabled`) is derived from it and refreshed without redrawing the tree, so open folders and the scroll stay. The folder's check box stands before its `details`, not inside `summary`, where a click could also open the folder. `pickHandout` is not touched.

### D12: Checks

- **Unit:** `plan-rows.js` (Christmas, a day off within a week, a course with more lessons a week than the plan, lessons beyond the last); `recorded` for every writer, with Undo, with a whole rewrite and with reused ids; the 30 minutes and the first visit with a set clock; no change of the MCP tools' answers.
- **Browser**, in the two existing groups: fit line, courses line, opening position, dates at 1440 and 390 px, the bar on a phone, panel, folding, picker, marks and narrowing.
- Contrast of the new word and warnings in `exam-brick-contrast.test.js`; the layout is measured once in Firefox.
- During the work only unit checks and the affected groups run; Gerald is asked before a full `npm test`.

## Risks / Trade-offs

- [A new writer bypasses `recorded`] → Its entries have no stamp and are never marked; nothing breaks. A unit check calls every planning route and tool that writes and expects a stamp.
- [Comparing the whole record on each write] → A lesson log has a few hundred rows and Undo already reads them twice; one more read is small.
- [Two entries of the same content are exchanged in a rewrite] → They swap stamps, which nobody can see.
- [Removed entries leave no trace] → Accepted; a history is out of scope, and the line counts only added and changed ones.
- [The date in every lesson costs width or height] → It shares the head's line with the tools, and the 1440 px rule for three lessons a week is measured. Without room the weekday goes first, as the column's head says it.
- [Calendar weeks give more columns than the plan's lessons a week] → The grid already scrolls sideways in its frame when it has to.
- [Two tabs or two devices share one visit] → Accepted; it is one teacher's reading.

## Migration Plan

1. Migration 057 adds nullable columns, one table and three triggers. Existing entries have no time and are never marked.
2. Deploy safeLearn, then merge into secureLectures as usual. Nothing has to be configured.
3. Rollback: the older version ignores the columns and the table. Entries it writes have no stamp; an entry it changes keeps an older one, so a mark may be missing, never wrong in kind.
