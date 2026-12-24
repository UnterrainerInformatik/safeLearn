Source: AI/open-proposals.md ("Stoff-Navigation: Reiter aus dem Lehrplan über dem Dateibaum", Gerald, 2026-12-23, reworded 2026-12-24)

## Why

The sidebar of `reader-lesson-guide` shows a course by its weeks, which is the question the lesson log page already answers (what is when, what is due, when is the test). What a student cannot see anywhere is the material by topic: "there are 21 pages on JPA, we did these two, the other two come next week". The folders do not say it, because a block of the curriculum is no folder (on htl.dev `(01) Web` stands in the first and the sixth block of WMC 4, and the first block holds pages of `POSE 3`), and half the pages under `TOPICS/` are in no curriculum at all.

Each view gets one job: the lesson log page says what is when, the new material view says which pages belong to a topic and in which order, and the tree says what else exists.

## What Changes

- For a reader whose chosen course teaches from a curriculum, the tabs at the sidebar's edge are the blocks of that curriculum, in its order, in place of the numbered folders. Only a block with a page in the course's lesson log or lesson plan has a tab, and the tabs are numbered without gaps.
- A click on a tab opens the material view: the pages of that block that the lesson log or the lesson plan names, numbered 1, 2, 3 in the order of the lesson log and, behind them, of the lesson plan. The view lies over the tree and is tinted in the tab's colour; a second click on the tab closes it.
- Weeks are headings inside the material view (last week, this week, next week, week n), each page shows its date, and today's is marked. Texts, graded work and days off are not shown there; they stand on the lesson log page.
- The tab of the current or next lesson carries a mark. A reader who has never closed the view starts with it open.
- Pages of the lesson log or lesson plan that belong to no block stand in a last tab without a number.
- **BREAKING** The switch "Lesson log / All pages" and the sidebar's week-by-week lesson log view are removed. The stored view preference keeps its meaning: what read "tree" now reads "material view closed".
- The tree stays and shows every page the reader may see. Pages of the lesson log and of the lesson plan are set apart in it, both alike, so that students may read ahead.
- On a page of the material, one line above the tree names its tab, its number there and its date; it opens the tab with the page set apart.
- The course's name and the choice of course move from the removed view to a row of their own above the tree.
- Students learn something new: the titles of the blocks their course has reached or plans, and which of the pages they are shown anyway belong to which block. Everything else of a curriculum stays closed to them.
- Added while applying (Gerald, 2026-12-24): an entry of the Content list scrolls the page to its heading with a slow start and a slow end instead of jumping.
- Unchanged: the line below the top bar, before and after at a page's end by the lesson log, the numbers from the file names (`4.05`) in the tree and on the page, and the tree with the folder tabs for a reader without a course, a course without a curriculum, or an instance without the exam module.

## Capabilities

### New Capabilities

- `reader-topic-tabs`: the tabs from the curriculum's blocks, the material view with its numbering, weeks and marks, the line that leads from a page into it, the pages set apart in the tree, and what is remembered.

### Modified Capabilities

- `reader-lesson-guide`: the week-by-week view is removed; today, over and "never held" apply to the material view; the choice of course and the offer of another course stand above the tree; the fallback and the rule about what a student is told are reworded for the new view.
- `page-navigation`: the requirement about two views and a switch is removed; the thumb index shows the numbered folders only where the material's tabs do not stand; an entry of the Content list scrolls to its heading.
- `lesson-plan`: what the module answers the reader's sidebar with becomes the course's material by blocks, cut from the students' plan.
- `curriculum`: a student of a course is told the titles of the blocks that course's material reaches, and nothing else of the curriculum.
- `reader-lesson-log-entry`: the list of courses refers to the sidebar's choice of course, since the sidebar's lesson log view is gone.

## Impact

- `exam/guide.js`, `exam/routes-plan.js`: the answer of `GET /exam/api/my/guide` changes from a span of weeks to tabs with their pages; the lesson guide hook also says whether a course has a curriculum.
- `exam/client/guide.js`, `exam/client/guide-rows.js`: draw tabs and the material view in place of the weeks; "Earlier weeks" goes.
- `obsidian.js`: the sidebar's frame (place for the tabs, the course row, the line above the tree), no switch; `obsidian-page.js`: opening and closing a tab, setting pages apart in the tree.
- `css/guide.css`, `css/sidebar.css`, `css/theme-tabellenbuch.css`: the tinted view, the marks, the tree's highlight, in both schemes.
- `i18n/en.json`, `i18n/de.json`: new labels; the switch's labels go.
- Tests: `test/exam-guide.test.js`, the guide groups of `test/exam.test.js`, `test/checks/views.js`, the harness baseline of the preferences.
- `docs-exam-module.md`, `AI/architecture.md`, the reader's section of `DESIGN.md`.
- No migration of data; no new dependency.
