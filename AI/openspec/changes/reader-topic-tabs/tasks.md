## 1. The module's side

- [x] 1.1 `lessonGuideCourses`: add `curriculum` per course (design D5); unit tests for a course with and without one
- [x] 1.2 Carry `itemId` through `guideLessons` for entries and for the lesson plan's entries that show through, inside the module only (design D2)
- [x] 1.3 `guideTabs(db, course, plan)`: the block lookup of the course's curriculum (item -> block, path -> first block), the pages once each at their first lesson with all their lessons, entries before expected ones, numbered tabs in the curriculum's order, the tab without a block last, `current` (design D1 to D4)
- [x] 1.4 `GET /exam/api/my/guide`: answer `tabs` and `current` in place of the weeks, drop `from` and `to`, extend `page` by `tab` and `position`; remove `guideSpan`
- [x] 1.5 Unit tests in `test/exam-guide.test.js`: blocks 1 and 3 give tabs 1 and 2; a block of pages from two folders; the same page in two blocks follows its item; a hand-written page falls to the first block holding it, else to the last tab; an item of another curriculum; a page held in two lessons stands once; a page only in the lesson plan; a cancelled lesson; a course without a curriculum answers no tab and a filled `page`
- [x] 1.6 Unit test for what a student is told: no title of a block without a shown page, no further item of a shown block, no note, online test, semester or curriculum name, no held field; every page, link and date of the answer is one of the students' plan; another class's course answers as missing

## 2. The sidebar's frame

- [x] 2.1 `getSideBar`: remove the switch and the guide pane; render the row of the course with its list below the search for a reader with courses (design D9)
- [x] 2.2 For a chosen course with a curriculum: the empty rail of reserved width, the folder index hidden beside it, and the view's frame over the tree when `sv` is not `t`; for every other reader today's folder index (design D5, D6)
- [x] 2.3 The one line's place above the tree for the offer of another course and the line into the material, reserved only for a reader with courses
- [x] 2.4 i18n in `en.json` and `de.json`: the region's name, the tab without a block, the line into the material, the tab's mark for the current lesson; delete the keys of the switch and of "Earlier weeks" (design D11)

## 3. Tabs and material view in the page

- [x] 3.1 `exam/client/guide.js`: draw the tabs from the answer (number, short title, full title as name and tooltip, colour by number, mark of the current lesson) and remove the week view and `guide-rows.js`
- [x] 3.2 The material view: week headings, pages with tab number, name, kind and date, links or plain names, the planned mark, the open page set apart; scrolled to the open page or the current week
- [x] 3.3 Opening, closing and changing tabs, Escape, `aria-expanded` and focus; store `sv` on open and close; choose the tab on load (open page, else current lesson, else first)
- [x] 3.4 Today and over per page by the school's clock with `lesson-time.js`, over only when all lessons of the page are over
- [x] 3.5 The line into the material and the offer of another course in their place; choosing a course redraws tabs, view, highlight, the line on the page and the pager without a reload
- [x] 3.6 Set apart the tree's rows of the material, by a mark and a name for assistive technology (design D8)
- [x] 3.7 Fallback: no tab in the answer or a failed request removes rail and frame and shows the folder index and the tree
- [x] 3.8 Search with the view open: results take the view's place, emptying the field brings it back
- [x] 3.9 An entry of the Content list scrolls to its heading, slow at the start and the end, given up at the reader's own input, at once with reduced motion (`obsidian-page.js`)

## 4. Looks

- [x] 4.1 `css/guide.css`, `css/sidebar.css`, `css/theme-tabellenbuch.css`, `css/tokens.css`: the rail, the open tab, the tint per tab colour as variables for both schemes, the mark in the tree, the planned and today marks; remove the styles of the switch and the week view
- [x] 4.2 Measure the contrast of text and of every kind chip on each of the eight tints and the neutral one, light and dark, at least 4.5:1
- [x] 4.3 The drawer at 1024 px and below, and 390 px; measure the layout headless in Firefox as well as in Chromium

## 5. Checks with the module on

- [x] 5.1 Seed: give the checks' class a curriculum of three blocks with its lesson plan, lesson log entries from the first and the third block, a hand-written page outside every block, a page readable by teachers only, and a second course without a curriculum; the second demo accounts alike
- [x] 5.2 Student: first page shows the tabs and the open view with no folder index and no tree showing first; tabs 1 and 2 for blocks 1 and 3; the last tab without a number
- [x] 5.3 Order, numbers, dates, the planned mark, a page listed once, no text and no homework in the view; a page not readable has no link
- [x] 5.4 Closing is remembered on the next page; the line into the material opens the tab with the page set apart; a page of another tab opens that tab
- [x] 5.5 The tree sets apart taught and planned pages alike and nothing else; changing the course changes it
- [x] 5.6 A lesson ending while the page is open turns its page to over (clock moved in the browser)
- [x] 5.7 The course without a curriculum, the student on no roster, the anonymous reader and the instance without the module: tree and folder index, no rail, no request where there is no course; a failing request leaves tree, folder index and a readable page
- [x] 5.8 A teacher sees the tabs of a course they teach and a link to the teacher-only page
- [x] 5.9 Adapt the existing checks of the lesson log view, the switch and "Earlier weeks" in `test/exam.test.js`, `test/checks/views.js` and `test/coverage-map.json`
- [x] 5.10 Check of the scrolling, the wheel and reduced motion in `test/checks/navigation.js`

## 6. Verification and records

- [x] 6.1 Extend the step file of `AI/ui-review/shots/` with the tabs, an open view per colour, the tree's highlight and the line into the material at 1440, 820 and 390 px, light and dark, in Chromium and Firefox; show them to Gerald for the colour question of design D7
- [x] 6.2 Time the guide request before and after on the 48-course seed of `reader-lesson-guide` task 5.2 (48 courses, one curriculum of 90 pages with a lesson plan: median 10.5 to 10.9 ms before, 11.0 to 11.2 ms after)
- [x] 6.3 Run the unit group and the affected browser groups; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [x] 6.4 Update `docs-exam-module.md`, `AI/architecture.md` and the reader's section of `DESIGN.md`
- [ ] 6.5 At archive: reword the Purpose of `openspec/specs/reader-lesson-guide/spec.md`, which still speaks of the sidebar showing the course's lessons
