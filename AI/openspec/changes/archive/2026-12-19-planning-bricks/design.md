## Context

See proposal.md for the motivation. What shapes the approach:

- The three pages are two client files: `exam/client/curriculum.js` (list, one curriculum) and `exam/client/plan.js` (`PlanView` for the lesson log, `MyPlanView` for students, `ForecastView` for the lesson plan, which inherits cells, entries, panel and keys from `PlanView`). Their styles are one section of `css/exam.css` (from "Curricula and lesson plans" on, about 850 lines).
- Dragging is `exam/client/grid-drag.js`: Pointer Events, `sourceOf(element)` decides what a press drags, `targetAt` names element and zone, the styles draw `is-drop-before/after/into` as a line or a highlight, and a text ghost follows the pointer. Today `sourceOf` answers only for the grip buttons.
- `test/exam-css.test.js` allows a colour only in a variable's definition and checks layers. Every new colour is a variable with a light and a dark value.
- The kinds' colours arrive with `picker-kind-tags` (not applied yet): `kindBadge` gets `data-kind`, `.sl-exam-kind` gets the navigation tree's colours as variables. This change is applied after it.
- The lesson log's answer already carries `today`, `next` and each lesson's `start` and `end` (clock times of its period), for teachers and students. It carries no clock time.
- A lesson plan (code: forecast) has no dates: `forecast.semesters[].lessons[]` with `number`. A course's dated lessons that take place come from `loadPlan` in `exam/plan.js`.
- Gerald reads in Firefox; the harness is Chromium. There is no macOS.

## Goals / Non-Goals

**Goals:**

- One brick component and one tray look, used by all three pages and the students' page, defined once in CSS.
- The kind's colour on large areas with text contrast that holds in light and dark.
- Dragging that is found without a hint: the brick itself is the handle, the landing place is a slot.
- Time marks from one function, used by the lesson log and by the dated lesson plan.
- Dates in the lesson plan without touching its data.

**Non-Goals:**

- No change to `plan-moves.js`, to what a drop saves, to Undo, to the MCP tools or to the database.
- No new way of dating a lesson plan by what the lesson log reached (coverage): that stays the lesson log's deviation line.
- No restyling of the gradebook, the pool, the pickers or the bar.
- No automatic "held": past stays a display.

## Decisions

### D1: A brick is a class with a kind attribute, coloured by variables

`.sl-exam-brick` with `data-kind="TECH|PRES|EXE|ROUT|…"`, `data-brick="page|text|sitting|ghost|dead"`. Per kind three variables, each defined for light and dark: `--sl-exam-kind-<k>-fill` (translucent, alpha about 0.25 light / 0.30 dark), `--sl-exam-kind-<k>-edge` (opaque, the border) and the tag's own colours from `picker-kind-tags`. The brick sets `--brick-fill` and `--brick-edge` from them; everything else (gloss, radius, shadow, lifted state, slot) reads those two. Neutral and sitting bricks define the same two.

The gloss is a fixed overlay: `background-image: linear-gradient(to bottom, var(--sl-exam-brick-gloss) 0, transparent 45%)` over `background-color: var(--brick-fill)`, plus `box-shadow: inset 0 1px 0 var(--sl-exam-brick-highlight), 0 1px 2px var(--sl-exam-brick-shadow)`. Radius `--sl-exam-radius-m` (6px), border 1px solid `--brick-edge`.

Alternatives: `color-mix()` from one hue per kind (fewer variables, but the css test cannot see the resulting contrast and dark mode needs other mixes anyway); `backdrop-filter` blur for real glass (a year's grid has several hundred bricks, it repaints on scroll in Firefox and gains nothing over an alpha fill on a flat background). Rejected both.

Text on a brick stays `--sl-exam-text`. Contrast is computed, not judged: a unit check composes each fill over each background it can stand on (tray, past, future, each also chosen, a block, the ghost's wash) in both modes and asserts 4.5:1 for `--sl-exam-text` and for links.

A kind's tag on a brick (`.sl-exam-brick .sl-exam-kind`) covers it at `--sl-exam-tag-opacity` (65 %), so the brick shows through; outside bricks (pickers, the navigation's chips) the tag stays opaque. At 65 % white letters on TECH and on the red no longer reach 4.5:1 over light fills, so on bricks those two take darker tones in light mode (`--sl-exam-brick-tag-tech`, `--sl-exam-brick-tag-other`); in dark mode the palette's tones hold, and the dark letters on PRES and EXE stay above 4.5:1. The same unit check covers every tag on every brick and ground.

### D2: Trays are the cell, the block and the week row, not new elements

The grid stays a table (sticky head and week column, the phone layout and the checks depend on it). A lesson's cell becomes a tray by its own styles: `border-spacing` on the grid gives each cell its own rounded border instead of shared hairlines; the week's head cell and Info get the same. A curriculum's block already is a bordered section and gets the tray look and a head line with the counts. Empty trays get `min-height` of one brick.

Alternative: a CSS grid of divs. Rejected: it would redo sticky headers, the phone blocks, keyboard movement by row and column and every check that addresses `td`.

### D3: The brick is the drag source; controls are excluded by the helper

`grid-drag.js` gets one rule for all callers: a press on `input, textarea, select, button, a, label, [contenteditable]` never starts a drag, unless it is a grip (`.sl-exam-drag-handle`). The views' `sourceOf` then answer for `closest(".sl-exam-brick[data-entry], …")` as well as for the grips. The grip stays in each brick as the keyboard's handle (Alt with arrows, its `aria-label`) and is visually reduced to the brick's left edge; for a lesson and a week the grip stays the only source, because their trays are large and are clicked to choose.

A click on a brick still chooses its lesson: the helper already swallows the click that ends a drag, and a press below 6 px of movement is a click as today. Text selection in a brick's name is given up for bricks that can be moved (`user-select: none` on the brick, not on its fields); the name is a link and can be copied from the page it opens. On the students' page and in closed years nothing is draggable and selection stays.

Alternative: keep grips only and enlarge them. Rejected: the request is that the element itself looks and behaves like a thing to move.

### D4: The slot is drawn by the styles, the ghost is a copy of the brick

Zones stay `before`, `after`, `into`. `is-drop-before/after` on a brick draw a slot through a pseudo-element on the brick's edge with a brick's height and a dashed `--brick-edge`-neutral border, pushing nothing in the DOM (margin on the target grows by the slot's height with a 120 ms transition; none with `prefers-reduced-motion`). `is-drop-into` on an empty tray shows the same slot inside it; on a lesson or a week dragged as a whole it stays the tray's highlight.

The ghost becomes a clone of the dragged brick (`cloneNode(true)`, fields disabled, fixed width of the source) with the lifted look (larger shadow, 1.5° tilt, no tilt with reduced motion) instead of a text label; callers that pass only a `label` (the pool's tree uses `tree-drag.js`, not this helper) are not affected. `grid-drag.js` accepts `source.element` as today and clones it when it is a brick.

Alternative: inserting a placeholder element at the target. Rejected: it changes the list while `targetAt` measures it and makes the zone flicker.

### D5: One function tells a lesson's time state; the client keeps it current

`lessonState(lesson, now)` in a small shared client module (`exam/client/lesson-time.js`): `past` when `date < today` or `date === today && end <= time`; `now` when `date === today && start <= time < end` and not cancelled; else `null`. `next` is the first lesson in order after now that takes place, only while no lesson is `now`. Cancelled lessons get no state.

The server adds `now: { date, time }` (school time zone, from `viennaLocal`) to the lesson log's answers, teacher and student. The client keeps the offset between that and its own clock at load, and a single timer to the next boundary (the earliest `start` or `end` after now today, else midnight) re-evaluates the states and toggles classes and mark elements in place: no redraw, no request, so focus and typing are untouched. A redraw after a change evaluates with the same function.

`plan.next` stays in the answer for the course page; the grid uses the client's function so that "running" and "next" cannot disagree.

Alternative: the server marks `past` per lesson and the page reloads on a timer. Rejected: a reload redraws the grid under the teacher's cursor.

Looks: see D9.

### D6: The lesson plan's dates come from one read and are laid by number on the client

New read `GET /api/exam/courses/:id/lesson-dates`: `{ course: { id, subject, className }, curriculumId, year: { closed }, now: { date, time }, semesters: [{ semester, lessons: [{ date, weekday, period, start, end }] }] }`, the course's lessons that take place (not cancelled), in order, per semester, built from `loadPlan`; rights as the lesson log's read. `ForecastView.load` asks it for the bar's course when there is one and keeps it only if `curriculumId` is the lesson plan's curriculum and the year is open; a refusal or 404 means no dates.

The client lays `dates[semester][number - 1]` onto each lesson of the plan at draw time, so every redraw after push, pull, add or remove re-dates by the new numbers without another request. State per lesson from D5's function. "This week" is every lesson whose date lies in the Monday-to-Sunday of `now.date`; the first one is scrolled into view on the first draw (as the lesson log does with its current row). A row's head shows "Week n" and the span of its cells' dates. Lessons past the list get the mark "no lesson left".

Alternatives: dating on the server inside `getForecast` (the lesson plan's read would depend on a course and on the calendar; it is shared with MCP and with every course); dating by the lesson log's coverage via `layForecast` (answers "where is the class", which the lesson log's deviation line already tells, and shifts all dates whenever the log changes). Rejected both: the page answers "when is lesson n by plan".

A cancelled lesson changes every later date. That is the point (the plan shows what the calendar leaves), and the page says that the dates count lessons that take place.

### D9: Three looks by time, one ring for where the class stands

Decided by Gerald on 2026-12-19 after the first screenshots, replacing a wandering dashed frame over what was still ahead in the week, a grey past with the word "Past", a tick on past weeks and a blue current week with "This week": too many signals at once.

`applyTime` gives every dated lesson that takes place one class: `is-past` (its end has passed), `is-now` (running) or else `is-next` (the first lesson after now that takes place; `nextLesson`), and `is-future` for every lesson after that one. Styles: the tray of `is-past` takes `--sl-exam-surface-past` (green) as plain background colour, no wash over its bricks; `is-future` takes `--sl-exam-surface-future` (light grey); `is-now` and `is-next` keep the plain tray and get an orange ring (`--sl-exam-now`: border plus a 2px shadow), with "● Now" or "→ Next lesson" in words, so colour is not the only sign of where the class stands. Past is not written on the page; it is in the cell's `aria-label`. Cancelled lessons keep their hatching and get no class.

Held stays per lesson (per entry is a later change) but has no colour of its own: the green belongs to time, and held is told by "✓ Held" in `--sl-exam-held-text`, readable on green, grey and the plain tray. The chosen lesson's accent outline and tint lie over its time's colour (`background-image`), so a chosen past lesson stays green underneath.

A cancelled lesson gets `is-past` once it has ended (`hasEnded`, which unlike `lessonState` ignores cancellation) and `is-future` before, under its hatching (`background-image`), and never `is-now` or `is-next`: a holiday that is over reads as part of the past.

The date column, after Gerald's second look: `applyWeeks` gives each week's row `is-past`, `is-current` or `is-future` (lesson log: by its Monday against today's; lesson plan: by the weeks its cells are dated in, none for an undated row). The week's head takes green, `--sl-exam-surface-now` (an orange tint) or grey; a whole-week band green or grey. The current week keeps no words; the lesson log's `is-current` row and the lesson plan's `is-this-week` cells are where the page scrolls to on its first draw.

The students' page shows the same looks, compact: tighter tray padding, narrower cells, and a lesson's head without marks takes no room (`:empty`), since there are no grips, menus or note fields to keep room for.

### D7: Notes appear by state, not by script

The note field stays in the DOM of every brick a reader may change, so Tab reaches it and its name stays. While empty and the brick holds no focus it is visually hidden (absolute, 1px, `clip-path`, still focusable) by `.sl-exam-brick:not(:focus-within) .note:placeholder-shown`; with the focus or a note it is in the flow. Showing it on hover was tried and dropped: a field appearing under the pointer grows the brick and shifts the whole row of the grid. The pointer on a brick with an empty note shows a pencil in the brick's `::after` instead, which takes no room. One click listener per page (`openNoteOnClick`) moves the focus into the field when a click on a brick is no drag and hits no control; it serves the mouse and touch alike, and the brick itself needs no `tabindex`, so a press to drag never opens the field.

Alternative: an "Add note" button per brick. Rejected: one more control in each of several hundred bricks.

### D8: The curriculum's counts are computed in the view

`block()` counts `item.materialKind` and texts from the block it draws; every change redraws from the server's answer, so counts follow. No server change.

## Risks / Trade-offs

- [Each tray is its own stacking context (`isolation`), so a menu opened in one lesson would lie behind the next, and the sticky week heads behind the trays they slide over] → the tray holding the focus or an open popover rises (`z-index: 3`), the sticky week head stands at `z-index: 1`; on a phone the week head stays `position: relative`, or its tray would cover the whole grid.

- [Translucent kind fills over the past green and the future grey shift hue and may drop below 4.5:1] → the contrast check of D1 runs over every combination; fills are tuned until it passes, not the threshold.
- [The yellow of EXE/ROUT and the light green of PRES are weak as borders on white] → the edge variable is its own darker value per kind, not the fill at full alpha.
- [Dragging from the surface starts drags by accident, above all on touch while scrolling] → the 300 ms press for touch and 6 px for the mouse stay; checks cover a swipe over bricks and a click on a brick.
- [A grid with rounded, separated cells is taller and wider than hairlines] → gaps of 4px, padding unchanged, the hidden empty notes win more height than the gaps cost; measured before and after at 1440 px with the fixture year.
- [Sticky week column and head with `border-spacing` show the scrolled content in the gaps] → sticky cells get an opaque backing in the scroller's surface colour that covers the gap; checked in both browsers.
- [The client clock is wrong] → states use the server's `now` plus elapsed time, not the client's wall clock.
- [The browser checks address handles and classes that change] → grips keep their `data-*-handle` attributes and the cells their classes; new classes are added, none renamed. Existing checks run unchanged before new ones are written.
- [`picker-kind-tags` is not applied when this starts] → first task checks it; the kind variables are the only thing taken from it.

## Migration Plan

No data migration. One deploy; rollback is reverting the commit. secureLectures takes it with the usual merge.

## Open Questions

- Whether the lesson plan's page should later offer a choice of course when the bar holds none (the courses that chose the plan). Not needed for the dates to work; the bar is the one place a course is chosen today.
