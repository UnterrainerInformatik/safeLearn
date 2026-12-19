## 1. Ground

- [x] 1.1 Confirm `picker-kind-tags` is applied (kind colour variables in `css/exam.css`, `data-kind` on `kindBadge`); if not, stop and tell Gerald
- [x] 1.2 Pull, run the unit checks and the existing browser groups for curricula, lesson plans and lesson log once, and keep the result as the baseline
- [x] 1.3 Take "before" screenshots and measurements of the three pages and the students' page (fixture year, 1440 and 390 px, light and dark, Chromium and headless Firefox): row heights, grid width, cell width

## 2. Bricks and trays (styles)

- [x] 2.1 Define the variables in `css/exam.css`, light and dark: per kind `-fill`, `-fill-past`, `-edge`; neutral and sitting bricks; `--sl-exam-brick-gloss`, `-highlight`, `-shadow`; `--sl-exam-surface-past`, `--sl-exam-now` (design D1, D5)
- [x] 2.2 Write `.sl-exam-brick` with its variants `data-brick="page|text|sitting|ghost|dead"`, lifted state and hover cue; `user-select: none` only where a brick can be moved (D1, D3)
- [x] 2.3 Turn the grid's cells, week heads and Info into trays (`border-spacing`, rounded borders, opaque backing for sticky cells, empty tray height) and keep the phone layout (D2)
- [x] 2.4 Give a curriculum's block and the panel beside the grids the tray look; panel items become bricks with tick and count
- [x] 2.5 Add the unit check that composes every brick fill over every background it can stand on, in both modes, and asserts 4.5:1 for text and links; tune the values until it passes
- [x] 2.6 Keep `test/exam-css.test.js` green (colours only in variables, layers)

## 3. Bricks in the views

- [x] 3.1 `curriculum.js`: `item()` draws a brick with `data-kind`; dividers stay lines that move; `pageLine` unchanged in content
- [x] 3.2 `plan.js`: `entry()`, `ghosts()`, the sittings in a cell, the orphans' list and the panel's items draw bricks, for the writable and the read-only page
- [x] 3.3 Notes appear by state (D7): field collapsed while empty and unfocused, brick focusable by tap, names for assistive technology kept; read-only pages show a note as text only when there is one
- [x] 3.4 Curriculum: counts per kind and texts in each block's head, "empty" for an empty block; add controls of a block and of a semester in one line, wrapping at 390 px (D8)

## 4. Dragging

- [x] 4.1 `grid-drag.js`: never start a drag from a field, link, button or label that is not a grip; clone a brick as the ghost with the lifted look; no animation with reduced motion (D3, D4)
- [x] 4.2 `sourceOf` in the curriculum, the lesson log and the lesson plan answer for a press on a brick as for its grip; lessons, weeks and blocks stay on their grips
- [x] 4.3 Styles for the slot on `is-drop-before`, `is-drop-after` and `is-drop-into` of an empty tray; whole-tray highlight for a dragged lesson, week and block (D4)
- [x] 4.4 Check by hand and in the browser checks: click on a brick still chooses the lesson, a link still opens, text is selected in a note, a touch swipe over bricks scrolls, Escape cancels

## 5. Time in the lesson log

- [x] 5.1 Server: add `now: { date, time }` to the lesson log's answers for teachers and students (`exam/plan.js`), with a unit check
- [x] 5.2 `exam/client/lesson-time.js`: `lessonState`, the next lesson, the next boundary; unit checks for Saturday, a running lesson, a lesson's end, a cancelled lesson, midnight (D5)
- [x] 5.3 `PlanView`: cells carry `is-past`, `is-now`, `is-next` and their marks in words; past weeks' heads; current week kept; held and past together
- [x] 5.4 The timer to the next boundary that toggles marks in place without a redraw; stopped when the element leaves the page
- [x] 5.5 Styles for past, now, next and chosen that differ from each other by more than colour; i18n keys in every language file

## 6. Dates in the lesson plan

- [x] 6.1 Server: `GET /api/exam/courses/:id/lesson-dates` from `loadPlan` (lessons that take place per semester, `curriculumId`, year, `now`), rights as the lesson log's read; unit checks incl. a cancelled lesson and a course without lessons (D6)
- [x] 6.2 `ForecastView.load`: ask it for the bar's course, keep it only for the plan's curriculum in an open year
- [x] 6.3 Lay dates by number at draw time: date, weekday and period in each lesson's head, the span in the row's head, "no lesson left" past the list; redated after push, pull, add, remove without a request
- [x] 6.4 Marks from `lesson-time.js`: this week, past, now, next; first lesson of this week into view on the first draw; the same timer as the lesson log
- [x] 6.5 The line that names the course of the dates and says how they count; the hint without a course; help text of the page; i18n keys in every language file

## 7. Checks

- [x] 7.1 Browser checks, curricula and lesson plans group: bricks carry their kind, drag by the brick's surface with a slot, counts in a block's head follow a drag, a note appears on focus
- [x] 7.2 Browser checks, lesson log group, with a fixed clock: Saturday (past lessons, this week, next), a running lesson, a lesson ending while a field has the focus; the students' page
- [x] 7.3 Browser checks, lesson plan: dates of the bar's course, a cancelled lesson not counted, this week in view, no dates without a course or with another curriculum
- [x] 7.4 Update `test/coverage-map.json` for the files touched and added
- [x] 7.5 Measure the "after" state as in 1.3 in Chromium and headless Firefox, light and dark, 1440 and 390 px; compare sizes between the browsers and against the baseline; no sideways scroll at 390 px
- [x] 7.6 Run the unit checks and the affected browser groups; ask Gerald before a full `npm test`, with the number of changes since the last full run

## 9. Gerald's review of the look (2026-12-19), before committing

Decided after the first screenshots. In the working tree, not committed: the tags at 84 %/80 % opacity, and a wandering orange frame (`applyAhead`, `is-ahead*`, `--sl-exam-ahead`, D9) with its spec text, docs and browser checks. That frame is replaced by the simpler scheme below.

- [x] 9.1 Tags on bricks clearly more translucent (about 65 %): for the tags inside bricks only, take darker base tones for TECH and the red "other" in light mode, and in dark mode light lettering where dark lettering on PRES and EXE would drop below 4.5:1; the nav chips in `css/sidebar.css` stay; `test/exam-brick-contrast.test.js` keeps passing
- [x] 9.2 Cells by time, lesson log and dated lesson plan alike: **past** = green background (always, held or not; no overlay, plain background), **current lesson, or else the next with teaching in this plan** = normal background with an orange outline, **future** = light grey
- [x] 9.3 Remove the wandering frame (`applyAhead`, `aheadCells`, `is-ahead*` styles, D9, its spec lines and checks), the word "Past" with its mark, the past weeks' ✓, the blue current-week row tint and "This week" (also the lesson plan's `is-this-week` tint); keep the words "Now" / "Next lesson" beside the orange outline, so colour is not the only sign
- [x] 9.4 Held stays per lesson for now (per entry is the next change), but its green no longer differs from the past's: show held only by its "✓ Held" words
- [x] 9.5 Students' page: the same tints (green past, orange current/next, grey future), read-only and as compact as possible: no empty space reserved for controls, grips or note fields
- [x] 9.6 Update the delta specs (lesson-plan, lesson-forecast, planning-bricks), design (D5, D9) and `docs-exam-module.md` to the scheme; adapt the browser checks (fixed clock: past green, running/next outlined, future grey, no frame, no "This week"); keep the scroll to the current week on first draw
- [x] 9.7 New screenshots (light, dark, 1440, 390, students' page) for Gerald
- [x] 9.8 Date column by time (Gerald, 2026-12-19, second look): a week's head cell green when the week is over, orange tint for the current week, grey for weeks to come; a whole-week band (holidays) green when over, grey when to come; the dated lesson plan's rows alike
- [x] 9.9 A cancelled lesson (holiday, day off) that is over is green too, under its hatching; one to come grey; it is never "Now" or "Next lesson"
- [x] 9.10 Screenshot seed: entries in the lesson log's lessons of the next weeks (at least one full week) so the future is visible; new screenshots, the dark lesson log above all

## 8. Docs and hand-over

- [x] 8.1 `docs-exam-module.md`: the planning pages (bricks, grabbing, time marks, dates in the lesson plan, the new read); `AI/architecture.md` for `lesson-time.js` and the read
- [x] 8.2 Show Gerald screenshots of the three pages (light and dark) before committing, since the look is a matter of taste
- [ ] 8.3 Commit, push, merge into secureLectures and push; check that a deploy run starts for HEAD
