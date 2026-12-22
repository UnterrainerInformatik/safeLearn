## Context

See `proposal.md` for the findings and their source (`.impeccable/critique/`, three snapshots of 2026-12-21). What shapes the approach:

- The three planning pages are two client files. `exam/client/plan.js` holds the lesson log (teacher and students) and the lesson plan as two elements that share the grid, the bricks and `tell()`; `exam/client/curriculum.js` holds the curriculum. Both draw themselves anew from the server's answer after every change (`take()`), keeping scroll and focus by `data-focus` keys.
- The pages render inside `#markdown-content`, so the reader's rules apply with an id's weight: `#markdown-content table` (`css/markdown.css:27`) and `#markdown-content a:link` (`css/movement.css:75`). `css/exam.css` already answers this for `.sl-exam-table` (line 282) and for the week rules (line 7420), not for the planning grid.
- `.sl-exam-plan-scroll` already is a frame of `max-height: calc(100vh - 6rem)` with `overflow: auto`, and `thead th` is already `position: sticky`. The head does not hold only because the table inside is `display: block; overflow-x: auto` by the reader's rule and so scrolls on its own.
- `frame.js` has the notice layer (`undoNotice`, a list at the lower edge inside `#markdown-content`), `openDanger` (losses, "cannot be undone", focus on Cancel, refusal in the dialog) and `saveOnChange`.
- `grid-drag.js` scrolls a `scroller` when one is passed; both grids pass `null`.
- Two later changes rebuild what these pages show (`planning-quiet-editing`: text instead of fields, tools on demand, page heads; `planning-page-insights`). This change must not build what they replace.

## Goals / Non-Goals

**Goals:**

- Every fix lands in shared code once: the grid's CSS block, one notice function, one helper for unsent text, one keyboard model for bricks, one announcer.
- Each defect that was measured gets a check that measures it again (head position, tab stops, contrast, target size).
- The two later changes can build on the keyboard model and the notice layer without touching them again.

**Non-Goals:**

- No change to what a brick shows at rest, to which tools are visible, to the page heads or to the held mark (`planning-quiet-editing`).
- No change to the reader's stylesheets, to any API, to the MCP tools or to the database.
- The refusal notice replaces the top-of-page notice on the planning pages only. Other pages of the module keep their messages at their action.
- The P3 findings, except where a P1 or P2 fix settles them on the way (the capitalised heads, the folded note fields as tab stops, the browser-blue links).

## Decisions

### D1: The grid restates its table rules under `#markdown-content`

One block in `css/exam.css`, `#markdown-content .sl-exam-plan-grid` and its `th`/`td`, resets what the reader's rule sets: `display: table`, `width: 100%`, `max-width: none`, `overflow: visible`, `margin: 0`, `border: 0`, and for the cells border, background, `text-align`, `text-transform: none`, `font-weight`, padding, each from the module's tokens. The existing rules of the grid that lose today move under the same prefix. `.sl-exam-plan-scroll` stays the one scroll container, so the sticky head and the sticky first column work as written.

`#markdown-content .sl-exam-brick a:is(:link, :visited)` gets the same prefix, which revives the brick's own rule (`color: inherit`, underlined).

Alternatives: scoping the reader's rules to prose (`:not(.sl-exam *)`) touches `markdown.css` and `movement.css`, which every rendered page depends on, for a gain only the module has. Rendering the planning pages outside `#markdown-content` would lose dark mode and the wide layout the frame hangs on it.

### D2: Columns shrink, the frame scrolls

Lesson columns get `min-width: 8rem` (padding included) in place of today's wider minimum, the week column keeps its 6.5rem (about 112 px for the current week's bold date), Info takes 8rem as well. With three lessons the grid then needs about 625 px. Beside the open panel at 1440 px the frame is 680 px wide, but only 656 px inside where its vertical scrollbar takes width (Firefox, Chrome on Linux and Windows): the first plan of 9rem added up to exactly 680 px and did not fit there.

A column only reaches its minimum when nothing in it is wider. In the grid a long name or link breaks anywhere, a date breaks before its year (`breakableDates` in `held-controls.js` puts a `<wbr>` there, "01.12." over "2026"), "Add pages…" breaks between its words, and a brick's kind ("Homework") stays whole. A brick's grip and menu took 81 px of a lesson side by side with the cell's padding; in the grid they stand in one rail at the brick's left, the menu 8 px below the grip so their 32 px targets do not overlap (D11), the held mark below them, and the text takes the rest. A brick gets taller by up to a line; on a phone (the grid is a list there) it keeps its row. Measured on the lesson log with three lessons at 1440 px: 680 of 680 px in Chrome, 656 of 656 px in Firefox, no sideways bar. More columns scroll in `.sl-exam-plan-scroll`, whose bar is in view because the frame is not higher than the window. Info is not pinned to the right edge: a second sticky column over translucent bricks needs an opaque backing on every look of a lesson, and the case it would help (six lessons a week on a laptop) is better served by folding the panel, which `planning-quiet-editing` makes the default there.

Both grids pass `this.scroller` to `enableGridDrag`. `grid-drag.js` already steps the scroller on both axes when the pointer nears its edge and falls back to the page; the sideways step is checked with a course of six lessons a week.

### D3: One notice layer, two kinds of notice

`frame.js` gets `refusalNotice(text)` beside `undoNotice`. Both append to `.sl-exam-undo-notices`. Because the list is a polite live region and a refusal must be announced at once, the refusal's element carries `role="alert"` itself. It has an icon from the module's set and a visible word that marks it as refused (not colour alone), and a close button named for assistive technology. It has no timer. It is removed by its button, by Escape while it holds the focus, and by `clearRefusals()`, which the pages call when a change of theirs succeeds.

`plan.js` `tell()` and the three places in `curriculum.js` that write into `this.notice` call `refusalNotice` instead; the hidden `p.sl-exam-message` at the top of the three pages goes. Refusals of `saveOnChange` fields and of dialogs are untouched.

Alternative: a popover at the cell that was acted on. It is nearer to the cause, but a drag's source and target are two places, a redraw removes the cell, and the notice layer is already where the teacher looks for the outcome of a move.

### D4: Undo by Ctrl/Cmd+Z, bound to the newest notice

`undoNotice` registers one `keydown` listener on the document while at least one Undo notice stands. On Ctrl+Z or Cmd+Z without Shift, when `event.target` is not an `input`, `textarea`, `select` or `contenteditable`, it prevents the default and clicks the newest notice's Undo. The button gets `aria-keyshortcuts="Control+Z Meta+Z"` and the key in its title. The eight seconds stay as they are; keeping the last undoable change reachable for longer (critique F48, P3) is not part of this change.

This holds for every page of the module, since `undoNotice` is shared; the spec says so (`An action that can be taken back offers Undo`).

Alternative: moving the focus into the notice. It would take the focus away from the list the teacher is working in, which the same critique counts as a defect after "Remove block".

### D5: Unsent text is carried across a redraw by its focus key

`frame.js` gets `keepUnsent(root, draw)`: before `draw()` it collects, from every `input` and `textarea` under `root` that has a `data-focus` key and whose value differs from the value it was drawn with (`defaultValue`), the value and, for the focused one, the selection; after `draw()` it writes them into the fields with the same keys. Both pages wrap their redraw in it (`take()` in `curriculum.js`, the redraw of both elements in `plan.js`, including the redraw by the clock). A field whose key is gone after the redraw (its entry was removed) drops its text.

The fields for new things (a week's note, a lesson's text, a block's text, a new block) count as unsaved for the save status while they hold text: a small `unsentField(field)` in `frame.js` reports them to `saveStatus()` with the same counter `saveOnChange` uses for a refused field, and clears on store, on Escape and when emptied.

### D6: New texts store on blur

The two forms in `plan.js` (`sl-exam-plan-week-note-add`, `sl-exam-plan-add-text`, the latter drawn by both elements) store on `submit` and on `focusout` of the field, through one function that ignores whitespace and a store already running. Enter keeps the focus key of the field, so the focus is in it again after the redraw. A blur passes the focus key of the element the focus went to (`event.relatedTarget`), and the store waits for the click that caused the blur to be handled first (`focusout` comes before `click`), so that a click on another lesson chooses it before the redraw. Escape empties the field.

The curriculum's fields for a new text and a new block have a button beside them and are not Enter-only; they stay as they are and gain only D5.

### D7: One keyboard model for bricks, the tab order follows the choice

The brick is already focusable. `plan.js` and `curriculum.js` share a small module `exam/client/brick-keys.js`:

- every control inside a brick is drawn with `tabindex="-1"`;
- on the brick: ArrowRight and ArrowLeft move the focus through `brick, ...controls` in DOM order; Enter and F2 focus the first field (the note; for a text entry its text field); Escape in a control returns to the brick. Inside a text field ArrowLeft and ArrowRight keep moving the cursor; leaving a field is Escape or Tab;
- the key for moving (Alt+Arrow) is handled on the brick as on its grip, by the handler each page has today.

In a grid the brick's own `tabindex` is `0` in the chosen lesson and `-1` elsewhere, as the cell's already is; the lesson's grip and menu and the week's grip, menu and note fields follow the same rule (the week of the chosen lesson). `choose()` already redraws the cell tools; it also flips these. On the curriculum every brick has `tabindex="0"`, and a block's title, grip, menu and add controls stay stops.

In a grid the arrow keys on a cell keep moving between cells (`gridArrowKeys`). ArrowLeft and ArrowRight on a brick do not reach `gridArrowKeys`: the brick's handler stops them. ArrowUp and ArrowDown on a brick move between the bricks of the lesson and from the first brick back to the cell.

Chosen lesson, never none: the lesson log's opening choice falls back from "first empty from today" to the next lesson that takes place, then to the last one. The lesson plan's `firstEmptyFrom()` falls back to the now-or-next lesson when dated, then to the first lesson; after removing a lesson the choice goes to its successor or predecessor.

Focus on opening: after the opening scroll both grids call `focus({ preventScroll: true })` on the chosen cell when it lies in the opened week (lesson log) or inside the frame (lesson plan), otherwise on the first lesson cell of the opened week. A cell with `tabindex="-1"` takes a scripted focus, so the choice need not change. The students' page and a closed year are not focused.

`planning-quiet-editing` shows tools on hover, focus and in the chosen lesson; with this model those are exactly the tools that are tab stops, so that change needs CSS only.

Alternative: `role="grid"` with full grid navigation into the cells. The cell holds a list of bricks with controls of their own, which the grid pattern handles poorly, and the existing arrow keys and accessible names of the cells already work.

### D8: Names from one function

`brick-keys.js` (or `plan.js` beside `label`) gets `controlName(action, { title, kind, where })`, used for every grip, menu, remove button and field of a brick, a lesson, a week and a block. `where` is the lesson's short date and period in the lesson log, "semester n, lesson m" in the lesson plan and the block's title in the curriculum. The i18n keys take `{label}` today; they keep it and get a composed label ("Queries (PRES), Mon 14.12., period 1"), so no key is added per control, only the pattern for the composition.

### D9: Announcements through one polite region

`frame.js` gets `announce(text)`: a visually hidden `role="status"` element in the notice layer, whose text is replaced. Keyboard moves call it after the server's answer with the new place, and at once when the move is not possible. Pointer drags do not announce; their outcome is the Undo notice.

### D10: Deleting through `openDanger`

`curriculum.js`: the menu item's `confirm` becomes `danger` (the menu already supports it) with `describe()` built from `data.blocks`, `data.forecasts` (names) and `data.usedBy` with `data.courses`. The page's data names only the courses of the current year the reader sees; `usedBy` counts all open years. The dialog names what it has and gives the number for the rest, as the lesson plan's dialog does. No API change.

`plan.js` `openDelete()` is replaced by `openDanger` with the lessons' number and the choosers as losses; `sl-exam-forecast-delete-dialog` and its two buttons go. The i18n questions are split into title, losses and note, since `openDanger` adds "cannot be undone" itself.

Both deletions join the third tier in `exam-ui-conventions`, whose heading widens from student data to records shared among teachers. Alternative: the second tier (a second click on the same button). It cannot list losses, and losing a colleague's lesson plan is the damage the critique found hidden.

### D11: Targets by a pseudo-element, tokens for contrast

Planning icon buttons keep their 24 px box and glyph and get `position: relative` with a `::before` of `inset: -4px`, so the target is 32 px. Where two stand side by side (grip and menu in a brick's or a lesson's head), their gap grows to 8 px so the targets meet and do not overlap; the height of a brick's first line is already above 32 px with its padding, to be confirmed by the measurement.

Contrast is settled in the dark values of existing tokens where one exists and in new tokens only where none does: a quiet ink for text on bricks (`--sl-exam-brick-quiet`), the placeholder colour, `--sl-exam-border-field`. The grip's rest opacity rises from 0.55 to a value that gives 3:1 on every fill, computed in `test/exam-brick-contrast.test.js`, which already composes fills over backgrounds and gains these pairs.

### D12: A `tbody` per semester

Both grids emit one `tbody` per semester whose first row holds `th scope="rowgroup"` with an `h2` inside, referenced by the `tbody`'s `aria-labelledby` (`role="rowgroup"` is implicit). The panel gets an `h2`, its semesters `h3`, its blocks `h4`. Selectors that rely on one `tbody` change with it: the week rule's `:has(+ .sl-exam-plan-semester)` becomes `:last-child` within the semester's `tbody`, and the lesson plan's add row is the last row of its semester's group. `gridArrowKeys` and `targetAt` query rows through the table, not through `tbody`, to be verified.

## Risks / Trade-offs

- [The table reset changes the grid's look by a pixel here and there, on a page with a tuned look] → Before and after pictures and `measure-planning.mjs` at 1440 and 390 px, light and dark, Chromium and Firefox, compared before anything else is built on it. It is the first task group.
- [Storing on blur stores a text the teacher wanted to abandon] → Escape empties the field, the store is an entry like any other with Remove and Undo, and the help of the page says it. Losing typed text silently is the worse failure.
- [Fewer tab stops make tools of other lessons slower to reach by keyboard] → Arrow keys move the choice from lesson to lesson, one key each; the tools of the lesson reached are then one Tab away. The help's key list is updated.
- [Ctrl+Z outside a field is taken by the module while a notice stands] → Only for eight seconds after an undoable action, and the browser has no own meaning for it outside a field.
- [`keepUnsent` restores text into a field whose meaning changed (the chosen lesson moved on after a panel click)] → The key of "Add a text" holds the lesson's key, so the text belongs to that lesson only; when the lesson is no longer chosen, the field is gone and D6 has stored the text on the blur before.
- [The `tbody` split breaks a selector or a check that counts rows] → The browser checks of both groups run after that task alone.
- [Two later changes touch the same files] → This change is applied and archived first; its helpers (`refusalNotice`, `announce`, `keepUnsent`, `brick-keys.js`) are what the later ones call.

## Migration Plan

No data changes. Deploy as any client change. Rollback is the revert of the commit.

## Open Questions

- Whether the refusal notice should replace the message at the action on other long pages of the module (the gradebook sheet). Not needed for this change.
