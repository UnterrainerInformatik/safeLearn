## 1. Before pictures and selectors

- [x] 1.1 Take "before" pictures and measurements of the three planning pages with `AI/ui-review/shots/planning.mjs` and `measure-planning.mjs` (1440 and 390 px, light and dark) into a directory of their own; record the button count of a seeded lesson log and of a lesson plan of 36 lessons, and the cut-off text entries at 1440 px
- [x] 1.2 `test/exam.test.js`: move every check that selects `.sl-exam-curriculum-name`, `.sl-exam-forecast-name`, `.sl-exam-block-title` or `.sl-exam-plan-text-field` at rest onto a helper that opens the quiet text first, so later failures show behaviour, not selectors

## 2. Text until worked on (D1)

- [x] 2.1 `brick-keys.js`: export `quietText({ value, focusKey, field, commit, onCommit, onCancel })`: a wrapping `span.sl-exam-quiet-text` inside a brick, a `button.sl-exam-quiet-text` outside one; the field takes the span's place, font and width; multi-line as `textarea rows=1` with `field-sizing: content` and a `scrollHeight` fallback; Enter makes no newline
- [x] 2.2 `commit: "change"` keeps `saveOnChange`; Escape and blur turn it back into the last saved text, Escape returns the focus to the brick or button; a refusal (`check` or the server's) keeps the field open with its message. `commit: "leave"` saves once on Enter or blur, Escape restores without saving
- [x] 2.3 `brickKeys` opens a brick's `[data-quiet]` on Enter/F2 before looking for a field; `openNoteOnClick` opens it on a click that is no drag; the brick's `aria-description` says "Enter to change"; F2 bound on the outside button
- [x] 2.4 Views keep a `Set` of open focus keys (`this.open`) and `draw()` draws those as fields, so `keepUnsent` restores value and cursor across a redraw (`PlanView`, `MyPlanView`, `ForecastView`, `CurriculumView`)
- [x] 2.5 `plan.js`: a lesson's text entry (lesson log and lesson plan) uses `quietText`; the students' page and read-only plans stay plain text
- [x] 2.6 `curriculum.js`: a block's title and a text item use `quietText`; an emptied title is refused and the block keeps it
- [x] 2.7 `css/exam.css`: `.sl-exam-quiet-text` wraps within its brick or head, in full; the field keeps its size and place, so nothing else moves on opening
- [x] 2.8 i18n `de`/`en`: the description that a text can be changed

## 3. Tools on demand (D2)

- [x] 3.1 `css/exam.css`: lesson and week tools (`.sl-exam-plan-cell-tools`, `.sl-exam-plan-week-handle`) shown on `.is-chosen`, `tr:has(.is-chosen)`, `:hover`, `:focus-within`; `position: absolute` in the head so the head keeps no row for them; scoped to `.sl-exam-plan:not(.is-student)`
- [x] 3.2 `css/exam.css`: a brick's grip, menu and remove form a vertical chip at its top-right, `position: absolute`, on the brick's own fill, shown only on `.sl-exam-brick:is(:hover, :focus-within)`; hidden with `visibility: hidden; opacity: 0`, never `display: none`
- [x] 3.3 `css/exam.css` and `plan.js`: remove the left rail of the ≥ 701 px grid (`eb6c871`); its template gives way to the held toggle as the only thing at the brick's start
- [x] 3.4 Touch (`@media (hover: none)`): a tap on a lesson chooses it, a tap on a brick focuses it (`tabindex=-1`) and shows its tools; check `brickControls()` still reaches hidden controls
- [x] 3.5 `plan.js` `cell()`: `span.sl-exam-plan-fill-hint` ("Choose to fill this lesson") on an empty lesson that takes place, shown on hover or focus, never in the chosen lesson; i18n `de`/`en`
- [x] 3.6 `css/exam.css`: the same rules for `.sl-exam-block-head` tools and item bricks on the curriculum
- [x] 3.7 Confirm by measurement that showing or hiding tools moves no brick and that no lesson or brick grows

## 4. Held on the brick (D3, D4)

- [x] 4.1 `routes-plan.js`: wrap `PUT …/entries/:entry/held` and `PUT …/plan/held` in `offerUndo(…, withPlanChange(…))` like the move and shift routes; bodies and MCP tools unchanged; unit tests in `test/exam-plan.test.js` for the Undo of a single mark and of a whole lesson
- [x] 4.2 `classes.js`: the start page's toggle shows the Undo notice through its existing `write`; update its tests in `test/exam-home.test.js` / `test/exam-classes.test.js`
- [x] 4.3 `plan.js` `entry()`: draw `heldToggle` as the brick's first child when `heldable`, never on a `ForecastView` brick; name from `entryName(entry, lesson)`; `focusKey` `held-${id}`; it is a control in `brickControls`
- [x] 4.4 `plan.js`: remove the `held` item from the entry's menu and the passive `heldMark` from writable bricks; read-only bricks keep `heldMark`
- [x] 4.5 `plan.js` `cell()`: a quiet "Mark all as held" button in the lesson's head for lessons that take place, `date <= today`, with an unheld page or text entry; CSS shows it only on `.is-past, .is-now`
- [x] 4.6 `plan.js` `applyTime()`: for a past cell that takes place within `CHECK_OFF_DAYS = 14` of the school clock's today, count unheld page and text entries, draw `span.sl-exam-plan-unchecked` ("2 not checked off") beside the time mark and append it to the cell's `aria-label`; skip on the students' page
- [x] 4.7 Unit test asserting the client's `CHECK_OFF_DAYS` equals `checkOffDays` in `exam/plan.js`
- [x] 4.8 `css/exam.css`: the toggle on bricks (3:1 against every fill, light and dark) and the count in the head, not by colour alone, tray stays green; extend `test/exam-brick-contrast.test.js` with the toggle
- [x] 4.9 i18n `de`/`en`: the count with its plural forms; remove the unused menu keys

## 5. The lesson's menu and its tools (D5)

- [x] 5.1 `frame.js` `menu()`: `{ group }` items as `role="group"` with a visible, non-focusable heading via `aria-labelledby`; arrow keys skip headings; a group with all items hidden is left out; existing callers unchanged
- [x] 5.2 `frame.js` `menu()`: `choices` on an item replaces the list with a second `role="menu"` titled by the item; Escape closes, returns focus to the trigger and does nothing
- [x] 5.3 `frame.js` `menu()`: `single: true` returns a text button named with the action and the target when exactly one item is shown; with `choices` it opens the choice step directly
- [x] 5.4 `plan.js` `lessonMenu`: groups Moving (push from here, pull back from here, each with choices this column / all columns), Held (mark all as held), Lesson plan (take over, take over up to here, back to the lesson plan); `single: true` for lessons, weeks and bricks
- [x] 5.5 `plan.js`, lesson plan's menu: push and pull without choices, plus remove lesson; `single: true`
- [x] 5.6 `plan.js` and `css/exam.css`: the lesson's trigger uses `chevron-down` in a bordered 24 px chip at the head's left start, before the marks, never sharing an edge or form with a brick's tools
- [x] 5.7 i18n `de`/`en`: group headings, the choice titles ("Push from here: how far?"), the choices, the one-action button names

## 6. One row of head (D6)

- [x] 6.1 `plan.js` `PlanView.draw`: `div.sl-exam-toolbar` with back link, lesson plan chooser and its link, the short deviation and unfit warning (full sentence as `title` and description), the count of cancelled lessons with content as a button to the first (replacing `cancelledNotice`), the count of entries without a lesson as a disclosure unfolding the orphans list below the row inside `this.root`, the closed-year note, "View as a student", the save status; empty notices not drawn
- [x] 6.2 `plan.js` `ForecastView.draw`: the name into `#markdown-content h1` as `quietText` (`commit: "leave"`), keeping the help button; toolbar with the curriculum link, lessons a week, the dates line, Copy and Delete (danger) as buttons, the save status; the empty-plan notice stays where the grid would be
- [x] 6.3 `curriculum.js` `CurriculumView.draw`: the name into the `h1` as `quietText`; toolbar with "← All curricula", the "used by" line, "New lesson plan…" opening a small name dialog (replacing the inline form), Delete (danger), the save status; the lesson plans list stays below without its form
- [x] 6.4 `span.sl-exam-rename-done` beside the heading: "Renamed." with an Undo button that sends the old name by the same route and announces the result; stays until the next rename or leaving; a refusal told `describedBy` the field (`formField` pattern) with the field kept open
- [x] 6.5 `css/exam.css`: `.sl-exam-toolbar` as one flex row that wraps on a phone without sideways scrolling; `document.title` keeps the generic page name
- [x] 6.6 i18n `de`/`en`: short deviation and unfit forms, the counts, "Renamed.", the new-lesson-plan dialog; remove keys of the replaced notices and form

## 7. Block foot, note offer, panel default (D7, D8, D9)

- [x] 7.1 `curriculum.js`: the block foot as one row: "Add pages" (`kind: "primary"`, small), "Add a text" and "Add a divider" quiet; "Add a text" opens `new-text-field-${id}` via `this.open`, Enter stores and reopens empty, blur stores non-blank text and closes, Escape closes without storing and focuses "Add a text"
- [x] 7.2 `curriculum.js`: the semester foot as one quiet "Add a block" with the same pattern (`new-block-field-${semester}`); the removal focus keys (`add-pages-${id}`, `new-block-${semester}`) stay on the buttons; drop `storeOnLeave`'s always-open field on the curriculum
- [x] 7.3 `plan.js` `entry()`: `span.sl-exam-note-offer` ("Add a note"), `aria-hidden`, absolutely positioned at the brick's bottom-right in the chosen lesson for an empty note; the hover "✎" stays for other bricks; a click on it reaches the note through `openNoteOnClick`
- [x] 7.4 `curriculum.js`: the note field's placeholder becomes "Add a note"; contrast of the offer and placeholder in `test/exam-brick-contrast.test.js`
- [x] 7.5 `plan.js` panel: `folded` reads "1"/"0"/absent; folded at ≤ 700 px whatever is stored; otherwise a stored choice wins; without one `PlanView` folds when `firstEmptyFrom(today)` is null, `ForecastView` keeps starting open; the toggle writes "0" or "1"
- [x] 7.6 i18n `de`/`en`: "Add a note", the block foot's and semester foot's labels

## 8. Browser checks

- [x] 8.1 Lesson log group: a long text entry wraps in full at 1440 px; F2, change, Escape keeps the text after reload with the focus on the brick; the students' page shows text
- [x] 8.2 Lesson log group: at rest only the chosen lesson and its week show tools, no brick shows tools; pointing at a brick of another lesson shows its and its lesson's tools and moves nothing; Right arrow from a brick of a non-chosen lesson shows and focuses its controls; empty lesson hint on hover; a tap at 390 px chooses a lesson
- [x] 8.3 Lesson log group: the toggle marks and takes back, Undo restores; Space on the toggle by keyboard keeps the focus; no toggle in next week's lesson; "Mark all as held" leaves the due brick unmarked and disappears; the count reads "2 not checked off" and goes without a reload; no count outside the window or on the students' page
- [x] 8.4 Lesson log group: the lesson's menu looks unlike the first brick's, lists push once, asks for the reach, Escape changes nothing and returns focus; a one-action lesson shows a button; one toolbar row; the orphans count unfolds the list; the panel's start (planned year folded, empty January open, remembered choice, 390 px folded)
- [x] 8.5 Curricula and lesson plans group: rename the curriculum and the lesson plan in the heading with Undo (still after reload), a taken name refused beside the field; a block title opens without moving the page, an empty one refused; a text item reads in full; a foot at rest has no field and is one row; "Add a text" Enter reopens empty; push on a lesson plan happens without a question; a one-action lesson shows a remove button

## 9. Docs, pictures and the full run

- [x] 9.1 `docs-exam-module.md`: held as a check box on the brick and "Mark all as held" (BREAKING: not in the menu), the count of entries not checked off, the grouped lesson menu and the reach step, text shown as text and changed with click/Enter/F2, the block's foot, renaming in the heading, the panel's default
- [x] 9.2 `AI/architecture.md` where it lists the client's shared helpers: `quietText`, `menu()`'s groups, choices and single form
- [x] 9.3 `test/coverage-map.json` for the guarded files touched
- [x] 9.4 "After" pictures and measurements as in 1.1; compare button counts and cut-off texts with 1.1 and note every difference that was not intended
- [x] 9.5 Run the unit tests and the two browser groups (curricula and lesson plans, lesson log); ask Gerald before the full `npm test`
