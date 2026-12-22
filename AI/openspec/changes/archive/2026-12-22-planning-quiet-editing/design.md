## Context

See proposal.md for why. The three planning pages are custom elements in `exam/client/plan.js` (`PlanView`, `MyPlanView`, `ForecastView`) and `exam/client/curriculum.js` (`CurriculumView`). They redraw from a fresh answer after every change (`change()` → `refresh()` / `take()`), keep typed text across a redraw by focus key (`keepUnsent`, planning-ui-foundations D5), and share one keyboard model for bricks (`brick-keys.js`: a brick is one Tab stop, its controls are reached with the arrow keys, Enter/F2 goes to its first field).

What stands in the way today:

- Every text entry, text item, block title and record name is an `<input>` wired to `saveOnChange`. It is cut off at 8rem and is a form field at rest.
- In the grid (≥ 701 px) a brick's grip, menu and held mark stand in a left rail that is always laid out (`eb6c871`). The lesson's grip and menu stand in `.sl-exam-plan-cell-head` and look exactly like the first brick's.
- Held is set from the entry's menu (`key: "held"`) and per lesson from the lesson's menu. `PUT …/held` and `PUT /plan/held` answer without an Undo token.
- `heldToggle()` in `held-controls.js` already exists for the start page's tiles: a `button` with `aria-pressed`.
- `menu()` in `frame.js` lists flat items and has one second step, `confirm`, drawn inside the popover.
- The panel's state is one localStorage key per user (`panelKey`), "1" folded. Without a key it starts open.
- The server's check-off window is `checkOffDays = 14` (`exam/plan.js`, `checkOffWindow`).

## Goals / Non-Goals

**Goals:**

- One helper for "text until worked on", used by bricks, block titles and the two page headings.
- Tool visibility decided by CSS from state the DOM already has (`is-chosen`, `:hover`, `:focus-within`), with no redraw and no layout change.
- The head of each page rebuilt as one toolbar row, everything still reachable.

**Non-Goals:**

- No change to the students' page beyond what the shared brick code brings. The students' page has no tools to hide.
- The chosen lesson's "Add pages" and its new-text field stay as they are: they only show in the chosen lesson. Only the curriculum's block foot and semester foot become on-demand.
- No new API, except Undo tokens on the two held routes.
- The lesson plan's panel keeps its default (open). The new default applies beside the lesson log only.

## Decisions

### D1: `quietText` swaps a text for a field and back

A new export in `brick-keys.js`:

```js
quietText({ value, focusKey, field: () => HTMLElement, commit: "change" | "leave", onCommit, onCancel })
```

It returns an element that draws the text as a wrapping `span.sl-exam-quiet-text` while at rest. On demand it replaces that span with the field from `field()`, in the same place. The field gets the span's font and width. For multi-line texts it is a `textarea rows=1` that grows with its content: `field-sizing: content`, with a fallback that sets the height from `scrollHeight` on each input. Enter is prevented from making a newline.

- **In a brick** (text entry, text item) the span is not a stop: the brick stays the one stop. `brickKeys` learns to open a brick's `[data-quiet]` on Enter/F2 before looking for a field. `openNoteOnClick` opens it for a click on the text that is no drag. The brick's `aria-description` says that it can be changed ("Enter to change").
- **Outside a brick** (a block's title, a page's heading) the text is a `button.sl-exam-quiet-text` with the text as its name and the same description. Enter and click open it as a button does, and F2 is bound as well.
- **`commit: "change"`** (texts and block titles) keeps `saveOnChange` exactly as now. Escape or blur turns the field back into text, showing the last saved value. Escape puts the focus back on the brick or the button. A refusal (`check` or the server's) keeps the field open with its message.
- **`commit: "leave"`** (headings, D6) saves once, on Enter or blur. Escape restores the old value without saving.

Open fields survive a redraw: the view keeps a `Set` of open focus keys (`this.open`), and `draw()` draws those as fields. `keepUnsent` then puts back the typed value and the cursor, as it does today.

*Why not an always-present input styled as text:* an `<input>` cannot wrap, which is the 11-of-28 problem. A textarea at rest is still a form field and a Tab stop for assistive technology, and pressing it starts a text selection instead of a drag.

*Why not `contenteditable`:* paste, IME and undo behaviour differ per browser, and `saveOnChange`/`keepUnsent` work on `.value`.

### D2: Tools are shown by CSS, never laid out at rest

The rules live in `css/exam.css`, scoped to `.sl-exam-plan:not(.is-student)` and `.sl-exam-curriculum`:

- **Lesson and week tools** (`.sl-exam-plan-cell-tools`, `.sl-exam-plan-week-handle`) are shown when `.sl-exam-plan-cell.is-chosen`, `tr:has(.is-chosen)` for the week, `:hover` or `:focus-within` applies. In the head they are `position: absolute`, so the head takes no row for them.
- **Brick tools** (grip, menu, remove) are shown on `.sl-exam-brick:is(:hover, :focus-within)` only, in the chosen lesson too (spec amended on 2026-12-21). They form a vertical chip `position: absolute` at the brick's top-right, on a ground of the brick's own fill, so they meet the 3:1 rule (planning-bricks) and cover only while pointed at or focused. (Amended during apply: on the curriculum, whose items are wide rows of one line, the chip lies across, inside the row; a vertical chip of grip and remove reached over the next item's corner and took its clicks. A lesson's tray, pointed at, rises above its neighbours, so a chip reaching below a short brick stays on top.)
- **Hiding** uses `opacity: 0` with `pointer-events: none`, not `display: none` and not `visibility: hidden`. The keyboard model reaches controls through `brickControls()`, which does not filter hidden ones. A control that takes the focus makes its brick `:focus-within`, so it shows at once. (Amended during apply: `visibility: hidden` makes an element unfocusable, so the focus a redraw gives back to a grip by its focus key - after Alt+Arrow, for instance - was lost; opacity keeps it focusable, and `pointer-events: none` keeps a hidden control from taking a click.)
- **Today's left rail** in the ≥ 701 px grid is removed. Its grid template gives way to the held toggle (D3) as the only thing at the brick's start.
- **Touch** (`@media (hover: none)`): a tap on a lesson chooses it (the existing click handler). A tap on a brick focuses it (`tabindex=-1` bricks take the focus on a click), which shows its tools by `:focus-within`.
- **An empty lesson that takes place** gets a `span.sl-exam-plan-fill-hint` ("Choose to fill this lesson"), drawn by `cell()`. It is absolutely positioned and shown on hover or focus, never in the chosen lesson, where the add controls stand.
- **The curriculum** applies the same rules to `.sl-exam-block-head` tools and to item bricks.

*Alternative:* toggling classes from JS on pointerenter and focusin. Rejected: `:hover` and `:focus-within` already carry the state, and a JS path would also have to track the clock's in-place updates.

### D3: Held is the start page's toggle, on the brick

- `entry()` draws `heldToggle(entry, name, …)` from `held-controls.js` as the brick's first child. It is drawn when `heldable` (unchanged rule: page or text, not cancelled, `date <= today`), and never on a `ForecastView` brick. The toggle sits inline before the text, like a checklist, and is the only control shown at rest.
- Its accessible name uses `entryName(entry, lesson)`, which carries the entry and its lesson. `aria-pressed` says whether the entry is held. The `held` item leaves the entry's menu, and the passive `heldMark` leaves writable bricks; read-only bricks keep it.
- The toggle is a control of the brick (`brickControls`), so the arrow keys reach it. After the change `focusKey` is the toggle's own `data-focus` (`held-${id}`), so the focus stays on it.
- **"Mark all as held"** is a quiet text button in the lesson's head, drawn by `cell()` for lessons that take place, with `date <= today` and an unheld page or text entry. CSS shows it only on `.is-past, .is-now`, the classes `applyTime` keeps current, so a lesson that starts later today gets it without a redraw. It also stays as the "held" group of the lesson's menu (D5).
- **Undo:** both held routes are wrapped in `offerUndo(…, withPlanChange(…))` as the move and shift routes are. The start page's toggle (`classes.js`) gets the same notice through its existing `write`. The MCP tools and the request and response bodies are unchanged; only the Undo header is new.

*Alternative:* `role="checkbox"` with `aria-checked`. Rejected: the start page already ships the pressed-button form, and one control should read the same in both places.

### D4: The count of entries not checked off is drawn by the clock

- `applyTime()` already visits every cell and knows its state. For a cell in the state `past` that takes place and has `date >= today − 13`, it counts the page and text entries that are not held. Today comes from the school clock (`this.clock.current().date`), so the window moves at midnight with the page open.
- A non-zero count puts `span.sl-exam-plan-unchecked` ("2 not checked off") in the head, next to the time mark, and appends it to the cell's `aria-label` after the time words.
- Marks and Undo redraw through `change()` → `refresh()`, so the count follows without a reload. The students' view (`this.student`) skips it.
- The window equals the server's `checkOffDays`, but the server does not send it with the plan. The client keeps a constant `CHECK_OFF_DAYS = 14` with a comment pointing to `exam/plan.js`.

*Alternative:* the server sends a count per lesson. Rejected: it would go stale while the page stays open across a lesson's end, and the clock path already exists.

### D5: `menu()` gets groups, a choice step, and a one-action form

`frame.js`'s `menu()` gains three things. Every existing caller is unaffected.

- **`{ group: "Moving" }`** items render as a `role="group"` with `aria-labelledby` pointing to a visible, non-focusable heading. Arrow keys skip the headings, and a group whose items are all hidden is left out.
- **`choices: [{ key, label, action }]`** on an item makes choosing it replace the list with a second `role="menu"`, titled by the item ("Push from here: how far?"), with the choices. Escape there closes the popover, returns the focus to the trigger and does nothing. The pattern is the same as the existing `confirm` step.
- **`single: true`**: when the shown items are exactly one, `menu()` returns a text button named with the action and the target (`label` of the item + the lesson's name) instead of the ellipsis trigger. When that one item has `choices`, the button opens the choice step directly.

**The lesson log's menu** (`lessonMenu`):

- **Moving**: push from here, and pull back from here (both with choices: this column, all columns).
- **Held**: mark all as held.
- **Lesson plan**: take over, take over up to here, back to the lesson plan.

**The lesson plan's menu**: push and pull with no choices, since a lesson plan has no columns, plus remove lesson.

**Telling the lesson's tools from a brick's:** the lesson's menu trigger uses a different icon (`chevron-down`) and a bordered 24 px chip, at the head's left start, before the marks. Bricks' tools stand at the top-right (D2). They never share an edge or a form.

### D6: One toolbar row per page; record names become the page's heading

The module's markdown page already provides `#markdown-content h1` (with the help "?" that `pageHelp` adds). On the curriculum and lesson plan pages the view writes the record's name into that `h1` as a `quietText` (`commit: "leave"`), keeping the help button. The generic page name stays in `document.title`. The rename confirmation is a `span.sl-exam-rename-done` beside the heading: "Renamed." plus an Undo button that sends the old name back with the same route and announces the result. It stays until the next rename or the page is left. A refusal is told in a message `describedBy` the field, using `formField`'s pattern, with the field kept open.

Where each of today's rows goes, in the order of the toolbar `div.sl-exam-toolbar` (flex, wrapping on a phone):

**Lesson log** (`PlanView.draw`, teachers):

1. The back link to the course, as the row's first item ("← 4BHIF WMC").
2. The lesson plan's chooser, the select, with its "open" link.
3. The deviation, reduced to its short form ("2 lessons behind"). The full sentence is the item's `title` and accessible description. The unfit warning becomes "⚠ 3 don't fit" in the same way.
4. The count of cancelled lessons with content: a button that jumps to the first, replacing `cancelledNotice`.
5. The count of entries without a lesson: a disclosure button (`aria-expanded`). It unfolds today's orphans list directly below the row, inside `this.root`, so `enableGridDrag` keeps working on it.
6. The closed-year note, when the year is closed.
7. "View as a student", as a quiet link.
8. The save status, at the row's end.

A notice with nothing to say is not drawn.

**Lesson plan** (`ForecastView.draw`):

- `h1` is the name. Then the toolbar: the curriculum as a link ("Curriculum: WMC 4", replacing the back link, same destination), lessons a week (the number field), the dates line (the course whose dates are shown, or the hint), Copy and Delete as two buttons (Delete in the danger style) instead of a menu of two, and the save status.
- The empty-plan notice stays where the grid would be; it is the page's empty state, not head.

**Curriculum** (`CurriculumView.draw`):

- `h1` is the name. Then the toolbar: "← All curricula", the "used by" line, "New lesson plan…" (opens a small dialog asking for the name, replacing the inline create form), Delete (danger), and the save status.
- The lesson plans list section stays below the toolbar without its form.

*Alternative:* keep the name as a labelled field in the toolbar. Rejected by the specs: the name is the page's heading.

### D7: The block foot and the semester foot open their fields on demand

- **The block foot** is one row: "Add pages" as the emphasised (`kind: "primary"`, small) button; "Add a text" and "Add a divider" as quiet buttons. "Add a text" adds `add-text-${block.id}` to `this.open` and redraws, using the D1 mechanism, so the row shows the field with the focus in it. Enter stores, then reopens it empty (spec scenario). Blur stores non-blank text and closes it, Escape closes it without storing, and the focus goes back to "Add a text".
- **The semester foot** is one quiet button, "Add a block", with the same pattern. The focus keys the removal code uses (`add-pages-${id}`, `new-block-${semester}`) stay on the buttons. The fields get their own keys (`new-text-field-${id}`, `new-block-field-${semester}`).
- This replaces `storeOnLeave`'s always-open field on the curriculum. The lesson's cell keeps its field (Non-Goals).

### D8: The note is offered in words, on its own line in the brick

- The empty note's "✎" on hover is kept for bricks that are not chosen.
- In the chosen lesson (`.is-chosen .sl-exam-brick`) a brick with an empty note shows `span.sl-exam-note-offer` ("Add a note"), drawn by `entry()`. It stands in the flow, on a line of its own below the page's name, where the note's field stands once the brick holds the focus (decided 2026-12-22: laid over the brick's bottom-right corner it covered the page's name in a column of 8rem). The chosen lesson grows by that line per brick with an empty note, as it grows by its fields for adding. A click on it is a click on the brick, and `openNoteOnClick` puts the focus into the field. It is `aria-hidden`: the keyboard reaches the note with Enter/F2 as before.
- On the curriculum, a focused brick already shows its empty field (planning-bricks). The field's placeholder becomes "Add a note", which is the offer in words.

### D9: The panel's default

- `folded` reads the stored value: "1" folded, "0" open, absent means no choice yet.
- At ≤ 700 px it starts folded whatever is stored.
- Otherwise a stored choice wins (for good, decided 2026-12-21).
- Without a choice, `PlanView` folds it when `firstEmptyFrom(today)` is null, and `ForecastView` overrides the getter to keep starting open.
- The toggle writes "0" or "1" as now.

## Risks / Trade-offs

- [The hidden tools are invisible to sighted keyboard users until they arrive] → They are shown as soon as the brick, lesson or week takes the focus (`:focus-within`). Browser checks press the right arrow from a brick of a non-chosen lesson and assert the controls are visible (spec scenario).
- [The tool chip covers the brick's top-right corner while pointed at] → Only while pointed at or focused, never at rest (decided 2026-12-21). The chip is ≤ 24 px wide.
- [`field-sizing: content` is missing in some browsers] → The height fallback on `input` covers it. The picture checks at 1440 and 390 px catch a clipped field.
- [The client's `CHECK_OFF_DAYS` can drift from the server's `checkOffDays`] → A unit check reads both and asserts they are equal.
- [Removing the held item from the menu breaks muscle memory and the docs] → The proposal marks it BREAKING. `docs-exam-module.md` changes in the same change, and the toggle stands where the old ✓ stood.
- [Undo tokens on the held routes change the start page's behaviour] → It now shows an Undo notice too, which the `lesson-plan` spec already asks of held everywhere. Its tests are updated.
- [Many browser checks select `.sl-exam-curriculum-name`, `.sl-exam-forecast-name`, `.sl-exam-block-title` and `.sl-exam-plan-text-field` at rest] → The tasks include updating those checks first, so failures show behaviour, not selectors.

## Migration Plan

No data migration. Deploy is the usual one. Rollback is reverting the commit: the API stays compatible both ways, since the Undo tokens are only an extra header.
