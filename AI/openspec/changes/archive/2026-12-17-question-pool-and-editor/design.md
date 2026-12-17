## Context

Motivation: proposal.md. What shapes the approach:

- **Pool layout** (`css/exam.css`, `.sl-exam-pool`):
  - A three-column grid: tree, list and preview. Tree and preview are sticky below `--sl-exam-bar-bottom`.
  - The middle column (`.sl-exam-pool-main`) stacks the assembly panel (with a course), the tools line, the choice tools and the list. Only the list scrolls in its own frame (`.sl-exam-pool-scroll`, sticky `thead`).
  - Up to 1000 px everything is one column, and the preview stands below the list.
- **Pool rows** (`PoolView.drawList` in `exam/client/pool.js`):
  - One `td` holds the name button and the unreviewed badge, then `div`s for the excerpt (`excerptDe`, up to 160 characters, wraps), the kind line (`category.de` path · type · retired), the "not online" note and the "class had it" note.
  - A click anywhere on the row previews and, with a course, toggles the choice. `markRows` and the sticky `tr.is-marked` keep the last question in view. Ctrl+X on a row cuts it for the tree, and rows are dragged onto categories (`tree-drag.js`).
- **Choice tools:** `choiceTools()` draws the "Add all displayed" button and a checkbox `.sl-exam-pool-only-chosen`. `leaveChosenView()` unticks it when a category, search or filter changes.
- **Already done, by proposal 1** (`e0ab2be`):
  - `drawReach()` filters `null` before `replaceChildren`;
  - the tree's menu button is dimmed until hover or focus (`opacity: 0.35`, full on `hover: none`);
  - the keys are behind `helpSection({ id: "pool-keys" })`.

  No check covers the first point.
- **Editor:**
  - `flatCategories(tree)` gives `{ id, label }` with the label `"  ".repeat(depth) + nameDe / nameEn`. The option's leading spaces collapse, so a closed select shows only "Caching / Caching".
  - Each `sl-rich-text` (`exam/client/rich-text.js`) draws its toolbar in `connectedCallback`, above its `contenteditable` area. The toolbar's buttons keep the selection by `preventDefault` on `mousedown`.
- **Shared parts:** `popover()`, `menu()` and `helpToggle()` in `frame.js`, the `aria-pressed` style of `.sl-exam-action`, and the live view's filter chips (`.sl-exam-live-filter`, proposal 5).
- **Shots:** `pool`, `pool-select-for-test`, `question-edit-*`, `d-pool-*` and `m-*` in `AI/ui-review/shots/shots.mjs`. No sketch beyond the captions in `sketches.html` ("two-line entries, preview slides over the list, toolbar only at the field with the cursor").

## Goals / Non-Goals

**Goals:**
- Pool at 1440×900 without a course: at least ten questions visible. With a course: at least eight, measured and recorded.
- At 1000–1199 px the list keeps the width of two columns, and the preview does not squeeze it.
- Editor: one toolbar at a time, no layout shift.
- No server or API change, no change to choosing, dragging, cutting or reviewing.

**Non-Goals:**
- The import page, the category maintenance in the tree, and the tree's look beyond what is there.
- The preview's content (languages, answers, usage, review banner).
- A different excerpt length on the server: the client cuts it to one line.
- The editor's two-column layout, its answer rows and its save/delete flow.

## Decisions

**D1 - Row in two lines, marks in line 1.** The question cell holds two block children:
- `.sl-exam-pool-line1` (`display: flex; gap; white-space: nowrap`): the name button (ellipsis on overflow, `min-width: 0`), then `.sl-exam-pool-mark` spans:
  - type: always, short label, full label in `title`;
  - unreviewed: the badge as today, now a mark;
  - retired;
  - `class-had`: "4BHIF 9.11.", `title` with the full sentence;
  - `paper-only`: for free-text while online, `title` = today's `freetextNotOnline` text.
- `.sl-exam-pool-line2` (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`): the path, but only while `categoryId === null` (also in the chosen view and in a search without a category), followed by " · " and the excerpt.

The class names `sl-exam-pool-kind`, `sl-exam-pool-not-online` and `sl-exam-pool-used-in-class` move onto the marks, so the checks that read them change little. Each mark gets `tabindex="0"` only if it carries a `title` that adds information; the type mark shares its text with the full label via `aria-label`.

Short type labels: `SC`/`EW` (single), `MC`/`MW` (multiple), `T/F`/`R/F`, `Text`/`Text`. They are new i18n keys `exam.pool.typeShort.*`.

Alternative: dropping the columns "Used" and "Last used" into line 1. Rejected: they sort the eye down the right edge, and two short cells cost no height.

**D2 - Breakpoints and the overlay.**
- **≥ 1200 px:** the three columns as today.
- **1000–1199 px:** `grid-template-columns: minmax(8em, 13em) minmax(0, 1fr)`. The preview becomes `position: fixed`, right-aligned, top `--sl-exam-pool-top`, width `min(36em, 60vw)`, height to the bottom of the window. It has a shadow and is `hidden` while no question is shown.
- **< 1000 px:** one column as today. The overlay takes the full width.

`PoolView` gets `this.overlay = matchMedia("(max-width: 1199.98px)")` and listens to its change:
- `showQuestion` opens the preview (`data-open`) and remembers the row that opened it;
- a close button `.sl-exam-pool-preview-close` (Lucide `x`, ≥ 24 × 24) and Escape inside the preview close it and focus that row;
- at ≥ 1200 px the close button is hidden and nothing changes.

With a course chosen and the overlay active, a click on the row toggles the choice without opening the preview, and only the name button opens it. Otherwise every click would cover the list the teacher is choosing from. At ≥ 1200 px the row keeps previewing and toggling.

Alternative: `popover()` from `frame.js`. Rejected: it is anchored at a cell and sized to its content, and the preview is a page-high panel with scrolling.

**D3 - Switch "All | Chosen (n)".** `choiceTools()` draws a `div.sl-exam-pool-view[role=group]` with two `button.sl-exam-action`s carrying `aria-pressed`: `data-view="all"` and `data-view="chosen"`. The second's label counts the choice. It uses the live view's chip look (`.sl-exam-live-filter`), lifted to a shared `.sl-exam-switch` class. `this.onlyChosenBox` goes, and `leaveChosenView()` sets the switch back. `updateCount()` refreshes the count. "Add all displayed" stays left of the switch. "Show retired" stays a checkbox in the tools line, now labelled as a filter.

**D4 - Compact assembly panel.** At ≥ 1200 px `.sl-exam-pool-create` lays its fields out in one row (`display: flex; flex-wrap: wrap; align-items: end`). The `h2` and the count stand on one line, and the "add to" form follows in the same row when it fits. Below 1200 px it wraps as today. The markup is unchanged apart from a wrapper for heading and count.

Measured during the apply, the labels above the fields still left six questions in view with a course. So each field's label stands beside it, the mode select's label "Kind of test" is there for a screen reader only (its options "online" and "on paper" say what they choose), the count beside the heading is set smaller, and "n questions" moves into the line of "Add all displayed" and the switch. With these, eight questions are in view.

**D5 - The editor's toolbar floats.** In CSS only:
- `sl-rich-text { position: relative }`;
- the toolbar is `position: absolute; bottom: 100%; right: 0` with the field's background and border, `z-index` above the row, and is `visibility: hidden` unless `sl-rich-text:focus-within`. `visibility` (not `display`) keeps its size for the measurement.

Tab order: the toolbar's buttons stand before the area in the DOM. A hidden toolbar is skipped by Tab, so Tab lands in the area, and Shift+Tab from there reaches the visible toolbar. Clicking a button keeps the focus in the component (`mousedown` is prevented), so the toolbar stays. While the file input's dialog is open the focus leaves, and `insertImageFile` today does not take it back. It gets an `this.area.focus()` before inserting, so the image lands at the cursor and the toolbar comes back. With `hover: none` the same rule applies, since touch gives focus.

The first row's toolbar must not hide the language headers. It overlaps the row above, which at the first rich field is the title row, and the title is a plain input. This is accepted.

Alternative: one shared toolbar at the top of the form, acting on the focused field. Rejected: far from the cursor, and it needs a focus tracker across components.

**D6 - Category by its path.** `flatCategories(tree, path = [])` returns `{ id, label, title }`:
- `label` = the German path joined by " / ";
- `title` = the English path.

The order stays the tree's (depth first). The select gets `title` from the chosen option on change, so the English path is readable while it is closed.

**D7 - "null" regression.** One browser check opens the editor of a question held only by a written test and asserts the reach shows `[data-reach=written]` alone. A second check walks the editor's states and asserts that no text node of `.sl-exam-editor` reads "null" or "undefined":
- new;
- choice;
- true/false;
- free text;
- with pending tests;
- a refused save.

A grep over `exam/client/*.js` for `replaceChildren(`/`append(` with a ternary `: null` argument confirms the remaining call sites (today `live.js:815`, already filtered). `h()` itself skips `null`, so only direct DOM calls are at risk.

## Risks / Trade-offs

- [The excerpt on one line hides most of a question's text] → The preview is one click away, and the name stays in full in `title`.
- [The overlay covers the list while open at 1000–1199 px] → It closes by Escape and its button, and with a course the row click no longer opens it (D2).
- [The floating toolbar overlaps the row above the focused field] → It overlaps only while the field is focused, never the field itself. Images and code blocks are still inserted at the cursor.
- [Short type labels are cryptic at first] → The full label is in the tooltip and in the type selector beside the search, and the preview names the type in full.
- [Ten questions at 1440×900 depend on the bar's height] → Measured with the sidebar folded, as the gradebook and live view were. With a course, the target is eight, recorded in the comparison.

## Migration Plan

Client only, deployed with the next push. No data, no migration, and rollback by reverting the commit.
