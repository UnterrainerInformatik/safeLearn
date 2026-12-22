## 1. The grid's own table rules

- [x] 1.1 Take "before" pictures and measurements of the three planning pages with `AI/ui-review/shots/planning.mjs` and `measure-planning.mjs` (1440 and 390 px, light and dark, Chromium and Firefox) into a directory of their own
- [x] 1.2 `css/exam.css`: reset the reader's table rule for `#markdown-content .sl-exam-plan-grid` and its `th`/`td` (display, width, max-width, overflow, margin, border, background, alignment, `text-transform`, weight, padding) and move the grid's losing rules under that prefix (D1)
- [x] 1.3 `css/exam.css`: `#markdown-content .sl-exam-brick a:is(:link, :visited)` takes the brick's ink, underlined (D1)
- [x] 1.4 `css/exam.css`: lesson and Info columns shrink to 8rem, what holds them wider breaks (names, dates before the year, "Add pages…"), a brick's grip and menu stand in one rail in the grid; check the lesson log at 1440 px with the panel open and three lessons a week shows Info without a sideways bar (D2)
- [x] 1.5 `plan.js`: both grids pass `this.scroller` to `enableGridDrag`; check `grid-drag.js` scrolls the frame on both axes with a course of six lessons a week and that the slot follows while it scrolls (D2)
- [x] 1.6 Extend `measure-planning.mjs` with the head's position after scrolling the frame by 600 px and with the frame's sideways overflow; compare the "after" pictures with 1.1 and note every difference that was not intended
- [x] 1.7 Browser checks: the column head is at the frame's upper edge after scrolling (lesson log teacher, students, lesson plan); a head cell reads `First semester`; a brick's link is not `rgb(0, 0, 238)`

## 2. Notices: refusals, Undo by key, announcements

- [x] 2.1 `frame.js`: `refusalNotice(text)` and `clearRefusals()` in the notice layer (own `role="alert"`, icon and word, close button, Escape, no timer) with its styles in `css/exam.css` for light and dark (D3)
- [x] 2.2 `plan.js`: `tell()` uses `refusalNotice`; a successful change calls `clearRefusals()`; remove the hidden notice at the top of the lesson log and the lesson plan (D3)
- [x] 2.3 `curriculum.js`: the three writes into `this.notice` use `refusalNotice`; remove the notice at the top (D3)
- [x] 2.4 `frame.js`: Ctrl/Cmd+Z triggers the newest Undo notice outside text fields; `aria-keyshortcuts` and the key in the button's title; listener only while a notice stands (D4)
- [x] 2.5 `frame.js`: `announce(text)` with a visually hidden status region in the notice layer (D9)
- [x] 2.6 i18n `de`/`en`: the word and the close label of a refusal, the Undo title with its key
- [x] 2.7 Browser checks: a refused move far down a lesson log is inside the window and stays; it goes with the next stored change; Ctrl+Z after removing a curriculum's block brings it back, and in a note's field leaves the removal alone

## 3. Nothing typed is lost

- [x] 3.1 `frame.js`: `keepUnsent(root, draw)` by `data-focus` key, value and selection (D5); unit test with a small DOM where the module's tests have one, otherwise covered by 3.5
- [x] 3.2 Wrap the redraws: `take()` in `curriculum.js`, the redraw of the lesson log and of the lesson plan in `plan.js`, the clock's redraw included (D5)
- [x] 3.3 `frame.js`: `unsentField(field)` reports a field for something new to the save status while it holds text; use it on a week's new note, a lesson's new text, a block's new text and a semester's new block (D5)
- [x] 3.4 `plan.js`: the week's new note and the lesson's new text (lesson log and lesson plan) store on Enter and on leaving the field through one function, ignore whitespace, and empty on Escape (D6)
- [x] 3.5 Browser checks: a week's note left by Tab is stored and survives a reload; a lesson's text left by a click on another lesson is stored and that lesson is chosen; Escape stores nothing; a typed, unconfirmed text is still in its field after an Undo redraws the grid; the same for a new text on the lesson plan

## 4. Keyboard

- [x] 4.1 `exam/client/brick-keys.js`: the brick as one stop with its controls at `tabindex="-1"`, Left/Right through the controls, Enter and F2 into the first field, Escape back, Alt+Arrow on the brick (D7)
- [x] 4.2 `curriculum.js`: bricks use it; folded note fields are no tab stops; the focus ring on the brick
- [x] 4.3 `plan.js`: bricks, a lesson's grip and menu and a week's grip, menu and note fields are tab stops only for the chosen lesson and its week; `choose()` flips them; Up/Down on a brick move within the lesson and back to the cell (D7)
- [x] 4.4 `plan.js`, lesson log: the opening choice falls back to the next lesson that takes place, then the last; after the opening scroll the focus goes to the chosen cell when it is in the opened week, else to that week's first lesson that takes place, else its head, with `preventScroll`; not on the students' page and not in a closed year (D7)
- [x] 4.5 `plan.js`, lesson plan: `firstEmptyFrom()` falls back to the now-or-next lesson when dated, then to the first lesson; the choice after removing a lesson; the focus after the opening scroll; a panel click always finds a chosen lesson (D7)
- [x] 4.6 `curriculum.js`: after removing an item the focus is on the next item, else the previous, else "Add pages"; after removing a block on the next block, else the previous, else the semester's field for a new block
- [x] 4.7 Keyboard moves call `announce()` with the new place, and when a move is not possible: entry, lesson and week in the lesson log, entry and lesson in the lesson plan, item and block in the curriculum (D9)
- [x] 4.8 `controlName()` for every grip, menu, remove button and field of a brick, a lesson, a week and a block: title, kind, and the lesson or block (D8)
- [x] 4.9 i18n `de`/`en`: the composed names, the announcements of a move and of a move that is not possible; the key lists in the three pages' help
- [x] 4.10 Browser checks: the tab stops inside a seeded lesson log's grid are those of the chosen lesson and its week only; the focus after opening is in view and the choice unchanged; a fully filled lesson plan has a cell with `tabindex="0"`; Enter on a brick opens its note; the focus after "Remove block"; no two controls with different actions share an accessible name on a lesson with two pages of one title; the announcement after Alt+Arrow

## 5. Deleting

- [x] 5.1 `curriculum.js`: the menu's Delete opens `openDanger` with the blocks and items, the lesson plans by name and the courses as losses, the variant without lesson plans and courses, a refusal in the dialog (D10)
- [x] 5.2 `plan.js`: `openDelete()` uses `openDanger` with the lessons' number and the choosers as losses; remove the own dialog and its styles (D10)
- [x] 5.3 i18n `de`/`en`: titles, losses and notes of both dialogs in place of the old questions; remove the unused keys
- [x] 5.4 Browser checks: both dialogs open with the focus on Cancel, name what the spec's scenarios name, and Enter pressed at once deletes nothing; confirming a curriculum's deletion removes its lesson plans and leaves the courses' lesson logs

## 6. Targets, contrast, structure

- [x] 6.1 `css/exam.css`: planning icon buttons get a 32 px target by a pseudo-element, gaps so targets do not overlap; confirm by measurement that no brick or head grows (D11)
- [x] 6.2 `css/exam.css`: dark values for quiet text and links on bricks, placeholders and the field border, the field border in light where it misses 3:1, the grip's rest opacity (D11)
- [x] 6.3 `test/exam-brick-contrast.test.js`: quiet text, link, placeholder (4.5:1) and grip (3:1) on every brick fill over every background, light and dark; the field border (3:1) on the block's and the cell's surface; `test/exam-css.test.js` for new tokens
- [x] 6.4 `plan.js`: one `tbody` per semester with its heading as `h2` in `th scope="rowgroup"` and `aria-labelledby`; the panel's headings in order; adapt the week rule's and the add row's selectors and everything that walks rows (D12)
- [x] 6.5 Browser checks: an icon button's target is at least 32 × 32 px and two neighbours do not overlap; the headings of each planning page have no skipped level; a week's row lies in the group named by its semester

## 7. Docs, pictures and the full run

- [x] 7.1 `docs-exam-module.md`: a week's note and a new text are stored on leaving the field, Escape discards; the keys of a brick; Undo by Ctrl/Cmd+Z; the delete dialogs; where a refusal appears
- [x] 7.2 `AI/architecture.md` where it lists the client's shared helpers: `refusalNotice`, `announce`, `keepUnsent`, `brick-keys.js`
- [x] 7.3 `test/coverage-map.json` for `exam/client/brick-keys.js` and the guarded files touched
- [x] 7.4 "After" pictures and measurements as in 1.1, light and dark, Chromium and Firefox; look at each pair
- [x] 7.5 Run the unit tests and the two browser groups (curricula and lesson plans, lesson log); ask Gerald before the full `npm test`
