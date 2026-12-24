## Context

See proposal.md for the motivation. Builds on `reader-lesson-guide` (the hook, the route `GET /exam/api/my/guide`, `exam/client/guide.js`, the line below the top bar, before and after) and on `reader-theme-foundation` (the thumb index, the folder colours).

What exists and shapes the approach:

- `lessonGuideCourses(db, username, periods)` in `exam/guide.js` tells the reader a user's courses while it renders, synchronously, from SQLite. `guideOf(req)` in `obsidian.js` turns it and the preferences `sv` and `gc` into `{ courses, course, view }`.
- The students' plan (`studentPlanFor` in `exam/routes-plan.js`) is laid out asynchronously and reads permissions per page. It already holds everything a student may see: the entries of every lesson of the year and the lesson plan's entries that show through in open lessons, each with a date. `guideLessons(plan)` flattens it; `placeInPlan` finds a page in it.
- A lesson log entry knows its curriculum item (`plan_entry.item_id`), a lesson plan entry likewise (`forecast_entry.item_id`), and an item its block (`curriculum_item.block_id`). Entries written by hand have a path only. `exam/plan.js` carries `itemId` on its items.
- The thumb index is rendered by the server from the filtered tree (`thumbIndex`), its colours come from `topicOf(position)` in `reader-themes.js` (eight colours, `--sl-topic-1` to `-8`).
- The reader must work without the module (`exam-foundation`).

Gerald's decisions of 2026-12-23/24 are in the source entry. The points listed there as proposals of Claude were not confirmed one by one; this design adopts them and marks them under "Assumptions".

## Goals / Non-Goals

**Goals:**

- One source for what a student is shown: the students' plan, plus block titles.
- The right sidebar on first paint: no folder tabs or tree flashing where block tabs and the view follow.
- The reader keeps depending on the module through optional hooks only.

**Non-Goals:**

- Showing pages of a block that the course neither taught nor plans, or the curriculum as a whole.
- Editing, marking as held, or anything of the teacher's planning pages.
- Changing the numbers from file names, the page's accent colour, the line below the top bar or the lesson log page.
- A material view for a course without a curriculum.

## Decisions

**D1 - The answer of `/exam/api/my/guide` becomes tabs.** `{ course, courses, now, tabs: [{ number, title, pages: [{ href, name, number, pageKind, expected, lessons: [{ date, period, start, end }] }] }], current, page }`. `tabs[].number` is 1..n, null for the tab without a block; `pages[].number` stays the number from the file name (the page's number in the tab is its index). `current` is the index of the tab that carries the mark. `page` keeps `lesson`, `before`, `after` and `other` and gains `tab` and `position`. `weeks`, `earlier`, `from` and the query parameters `from` and `to` go, with `guideSpan` and `exam/client/guide-rows.js`. Alternative: a second route beside the old one. Rejected: the old view is removed, and two answers cut from one plan would have to be kept alike.

**D2 - The material is cut from the students' plan, the block is looked up beside it.** `guideLessons(plan)` already yields, per lesson in order, the page entries and the expected ones. A new function walks them, keeps the first occurrence of each path for the order and collects every lesson that names it. For the block, the walk needs each entry's `itemId`, which `entryView` drops today: it is carried inside the module and never sent. One query reads the course's curriculum as `item id -> block` and `path -> first block in the curriculum's order`; an `itemId` that is not in that map (item of another curriculum, deleted item) falls back to the path. Alternative: read `plan_entry` and `forecast_entry` directly. Rejected: it would bypass what the students' plan hides (cancelled lessons, lesson plan entries with no open lesson left, pages already handed out as homework) and break the rule that the sidebar tells nothing more.

**D3 - A page stands once, at its first lesson.** Order and date come from the first lesson that names it; "today" from any of its lessons; "over" only when all are over. Alternative: one row per lesson. Rejected: a page continued on Thursday would count twice in "we did these two".

**D4 - Expected pages come after taught ones and are marked.** Entries first, in lesson order; then pages that only show through from the lesson plan, in the order of the lessons they show through in. Since the lesson plan shows through only in open lessons from today on, this is also the order by date. They carry the word "planned" (`exam.planned.mark`), which the students' page uses for planned graded work; its mark for the lesson plan's entries ("Lesson plan") would not fit beside a date.

**D5 - The hook says which courses have a curriculum; the server reserves, the page fills.** `lessonGuideCourses` adds `curriculum: true|false` per course. For a chosen course with a curriculum `getSideBar` renders an empty rail for the tabs with a reserved width, the folder index beside it with `hidden`, and, when the view is to be open (D6), the view's frame with a placeholder over the tree. `exam/client/guide.js` fills rail and view. When the answer holds no tab, or the request fails, the script removes rail and frame and shows the folder index. For a course without a curriculum the server renders today's folder index and no rail. Alternative: render the tabs on the server. Rejected as in `reader-lesson-guide` D2: laying out the students' plan is asynchronous and would put the module on the reader's render path.

**D6 - `sv` keeps its key and values.** `t` now reads "view closed", anything else "open"; closing writes `t`, opening writes `l`. No tab is stored: tab numbers shift with the planning, and the tab to show follows from the open page or the current lesson (spec). Alternative: a new key. Rejected: readers who chose the tree would get the view opened over it again.

**D7 - Tab colours reuse the folder palette by tab number.** `topicOf(number)` gives tab n its colour; the tab without a block uses the neutral accent. The view's tint is that colour mixed into the sidebar's ground (`--sl-accent-wash`, whose share is a variable per scheme in `css/tokens.css`, checked for 4.5:1 with text and with each kind chip). The page's own accent and the folder heads in the tree keep the folder's colour. Alternative: derive a tab's colour from the folder most of its pages lie in. Rejected: blocks are no folders, and two tabs could get one colour.

**D8 - The tree's highlight is set by the page script.** After the answer, rows of the tree whose address is among the answer's `href`s get a class and a visible mark (a bar at the row's start, plus a name for assistive technology). Colour arriving a moment after the paint moves nothing. Pages the reader may not read are not in the tree, so nothing leaks.

**D9 - The row of the course and the lines above the tree are server-rendered frames.** The course's name and select move from the removed pane to a row below the search (rendered from the hook as today). Below it one line's place serves both the offer of another course and the line that leads into the material; only one of the two can apply to a page. It is reserved only for a reader with courses and collapses when empty.

**D10 - A course without a curriculum keeps the guide's page part.** The request is still made: `tabs` is empty, `page` is filled, so the line below the top bar and before/after work as today, with the folder index at the edge.

**D11 - Wording.** The tabs' region is named "Material" / "Stoff". The tab without a block: "Further material" / "Weiterer Stoff". The line above the tree: "In the material: 2 JPA · No. 2 · 17.12." / "Im Stoff: 2 JPA · Nr. 2 · 17.12.". Week headings and "today", "over", "planned" reuse the existing keys. The keys of the switch (`app.guide.views`, `app.guide.allPages`, `app.guide.earlier`) are deleted in both languages.

## Assumptions

Adopted from Claude's proposals of 2026-12-24, not confirmed one by one by Gerald:

- The line into the material is built in, not optional.
- Weeks as headings, dates beside pages, today marked; the switch is removed.
- The marked tab, and the view open until the reader closes it.
- Only pages and weeks in the view.
- Plain numbers in the tab, file-name numbers elsewhere.
- A last tab without a number for pages outside every block.
- "Done" means the date has passed.
- Before and after keep following the lesson log.

Decided in this design, beyond the source entry:

- A course without a curriculum gets no tab at all, not one catch-all tab (the entry says tree and tabs stay as today).
- The course row stands above the tree for every reader with a course.
- Pages that only the lesson plan names are marked as planned inside the view; in the tree both look alike, as decided.
- Which tab is open is not remembered.

## Risks / Trade-offs

- [Tab 2 may hold pages of folder `(04)`: the tab's colour and the page's accent differ] → the view's tint belongs to the tab and stays inside the sidebar; the tab always shows its number with the colour. To be judged on the screenshots; the alternative in D7 stays possible without a change of the specs.
- [More than eight tabs repeat colours] → as the folders do today; the number tells them apart.
- [Tab numbers shift when the teacher plans an earlier block] → intended (numbers are per class); the tab's title is always shown with the number, and nothing stores a tab number.
- [Students learn block titles] → only of blocks with a page they are shown anyway; a unit test asserts that a block without such a page, notes, online tests and the curriculum's name are absent from a student's answer.
- [The guide answer now needs the whole year's plan, not a span] → the route already lays out the whole students' plan and cut a span from it; to be confirmed with the timing of task 6.2.
- [Removing the sidebar's weeks takes "what is due" out of the sidebar] → the lesson log button of `reader-lesson-log-entry` is one click away; decided in the source entry.
- [Shared demo accounts carry `sv`] → the checks set it; the harness baseline already holds it.

## Migration Plan

No data migration. `sv` and `gc` keep their keys. Rollback is a revert; the old code reads the same preferences.
