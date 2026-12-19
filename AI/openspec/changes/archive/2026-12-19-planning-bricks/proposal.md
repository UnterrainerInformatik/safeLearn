## Why

The three planning pages (a curriculum, its lesson plans, a course's lesson log) are worked by moving things: items between blocks, entries between lessons, lessons and weeks onto each other. They do not look like it. Every entry is a line of text with a small grip in front, a permanently open note field behind it and a grey kind tag; a cell of the grid is a white box among white boxes. What can be picked up, where it will land and what kind of material a week consists of has to be read, not seen. Time is shown thinly as well: the current week is tinted and the next lesson has a stripe, but a lesson that is over looks exactly like one to come (on a Saturday the week's Monday lessons are as blue as the rest) unless the teacher marks it as held by hand. The lesson plan, finally, counts in "Week 1, Lesson 1" only: a teacher cannot see which date a planned lesson falls on this year or where in the plan the current week is.

Gerald asked for this on 2026-12-19: an overhaul of the three pages by common UI/UX criteria, the kinds' colours used on large areas, elements that look like building bricks, the current week and the current lesson easy to find, past lessons marked, and the lesson plan carried over to this year's dates.

## What Changes

- **Bricks.** Every item of a curriculum, every entry of a lesson plan and of a lesson log, and every item in the panel beside the grids becomes a brick: a tile with a border, slightly rounded corners, a translucent fill and a gloss, that reads as one thing to pick up. A curriculum's block, a lesson and a week become trays that hold bricks, with their own border.
- **The kind's colour on the whole brick.** A page's brick is filled in the colour of its kind (TECH, PRES, EXE, ROUT, any other), the same colours as the kind tags of `picker-kind-tags`. The tag with the kind's letters stays, so colour is never the only signal. A text is a neutral brick, a test's sitting a brick in a colour of its own, a lesson plan's entry showing through in a lesson log a brick of its kind with a dashed border and the words that mark it.
- **A brick is grabbed anywhere.** A brick is dragged by its whole surface, not only by its grip; its fields, links and buttons keep working. While dragging, the brick lifts, a slot of its size opens where it will land, and places that cannot take it stay closed. The keyboard moves and the menus stay as they are.
- **Less in each brick.** A page's note field is shown when the note is filled or the brick is being worked on; an empty note no longer takes a line in every brick. The three add controls at the foot of a curriculum's block stand in one line. A block's head counts its bricks per kind.
- **Time in the lesson log.** Every lesson takes one of three looks by the clock, without anybody marking it: over is green, the running lesson (or else the next) keeps the plain tray with an orange outline and says "Now" or "Next lesson", everything after it is light grey. The mark "held" stays the teacher's own, in words only, and keeps its meaning for moving. The current week has no look of its own; the page opens at it. The looks follow the clock while the page is open. The students' page shows the same, compact and read-only.
- **This year's dates in the lesson plan.** With a course in the bar that uses the lesson plan's curriculum in an open school year, the lesson plan's page shows for every lesson the date and period it falls on in that course this year (the n-th lesson of the semester on the n-th lesson of the course that takes place), names the course, brings the current week into view when the page opens, and shows its lessons in the lesson log's three looks. A lesson plan with more lessons than the course has left in the semester says so on those lessons. Without such a course the page counts as today.
- Light and dark mode, a phone's width and reduced motion are covered; contrast of text on every brick colour is checked.

Not part of this change: what moving does (`plan-moves`), the data model, the MCP tools, the pickers (`picker-kind-tags`), the bar.

## Capabilities

### New Capabilities

- `planning-bricks`: the look and handling the planning pages share: bricks and trays, a brick's colour by kind, grabbing a brick anywhere, the slot that shows where it lands, notes that appear on demand, and the constraints of dark mode, contrast, phone width and reduced motion.

### Modified Capabilities

- `lesson-plan`: the lesson log marks past lessons and past weeks and the lesson running now, for teachers and students, and follows the clock.
- `lesson-forecast`: the lesson plan's page shows a course's dates of this year on its lessons, with the current week and past lessons marked.
- `curriculum`: a block's head counts its items per kind, and its add controls stand in one line.

## Impact

- Builds on `picker-kind-tags` (the kinds' colours and `data-kind` on the kind tag); that change is applied first.
- `css/exam.css`: brick and tray styles, kind fills, drop slot, past/now/next marks, light and dark; the planning section is reworked, the rest of the module is untouched.
- `exam/client/curriculum.js`, `exam/client/plan.js` (all three views), `exam/client/grid-drag.js` (drag from the brick's surface, slot instead of line, lifted ghost).
- `exam/plan.js`: the plan's answer carries the clock time and each lesson's start and end are already there; a new read answers a course's lessons that take place per semester, for the lesson plan's dates. `exam/routes-plan.js`: that read.
- `i18n/*.json`: the new marks and hints (past, now, dates of course, no lesson left, add note).
- Checks: unit checks for the time state of a lesson and for the dating of a lesson plan; browser checks in the curricula and lesson plans group and the lesson log group (grab by surface, slot, past/now marks with a fixed clock, dates in the lesson plan); `test/coverage-map.json` where a guarded file is touched. Layout measured in Chromium and headless Firefox at 1440 and 390 px, light and dark.
- Docs: `docs-exam-module.md` (planning pages), `AI/architecture.md` if the component map changes.
- No migration, no MCP change, no change for secureLectures beyond the merge.
