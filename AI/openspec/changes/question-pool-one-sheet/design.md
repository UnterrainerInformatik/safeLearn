## Context

See proposal.md for the motivation. The browser is one custom element (`exam/client/pool.js`) with the tree as its own class (`pool-tree.js`); its layout is a three-column grid in `css/exam.css` whose middle column stacks the assembly form, two lines of tools, the choice tools and the list. Measured on 2026-12-23 at 1440 × 900 with a course: assembly 147 px, tools 87 px, choice tools 36 px, table head 44 px, eight rows in view.

A static preview with the real stylesheet was built before this change (not checked in). Its measurements: tree 270 px, list 696 px, preview 432 px, the test's line 53 px, the same in Chromium and Firefox, no horizontal overflow.

Constraints: `DESIGN.md` (tokens only, a second sign beside colour, controls of 32 px, no shadow for decoration), Gerald reads the page in Firefox, and the pool's browser checks read rows through `test/exam-pool.js`.

## Goals / Non-Goals

**Goals:**

- The list is what the page shows first, with and without a course, and starts at the same place in both.
- Every existing way of working keeps working: row click, checkbox, the row's own preview button, keys, dragging, the overlay below 1200 px.

**Non-Goals:**

- No change of the API or of what a list request answers; `uses` and `lastUsedOn` are still delivered.
- No reordering of the chosen questions, no new filter, no change of the editor or the import page.
- No new colour token.

## Decisions

### D1 One sheet as high as the window leaves

The pool is a grid of three rows: tools, body, the test's line. The body is a grid of tree, list and preview; each scrolls on its own. The sheet's height is the window's height less the sheet's own top, measured when it is drawn and when the window or the module bar changes size, so the test's line is in view without scrolling the page. Below a height of 28em the sheet keeps that height and the page scrolls.

Alternative: the sticky columns of today with a `max-height`. Rejected: at scroll position 0 the columns end below the window, which is harmless for a list and wrong for a line that has to be seen.

### D2 The test's line at the foot

Left: the course ("A test for 4BHIF WMC", or the group's sentence when choosing for a test on paper), the switch All | Chosen (n), and the status sentence (nothing chosen; n of them not reviewed). Right: name, online or on paper with the paper fields, Create test, a rule, "or to" with the unwritten tests and Add. The right part is hidden while nothing is chosen, except the choice between online and on paper where the course has both: a free-text question can be chosen only for a test on paper, so hiding that choice would leave no way to a test of free-text questions alone (found while applying). The line stays one line at 1440 px and its empty state leads to the next step. For a group of a test on paper the right part is Save group and Cancel and is always shown, since saving an empty group is allowed. A refusal is shown in the line.

Alternative: the form above the list in one line. Rejected: it saves about 100 px instead of 180 and keeps the last step first.

### D3 A head per category, always

The table gets one `tbody` per category, in the order of the tree, each starting with a head row: the category's path, the number of its questions shown, and "Add all (n)" - n being those not yet chosen - which becomes "Remove all (n)" once all are chosen. The head sticks to the top of the list while its questions scroll. The table's own head row is kept for assistive technology and hidden from view; column widths come from a `colgroup`, which Firefox follows where it ignored the first row's cells.

The head is shown for a single category too. That costs one row of the ten in view, and buys one rule for "add all" instead of a second button somewhere else for the case of one category.

"Add all displayed" over the whole list goes. Alternative: keep it in the tools' line. Rejected: two offers for one thing, and the one over several categories is the rare one.

### D4 Use in the row only when there is one

The two columns go. A row whose question was used ends its first line with "n×", whose tooltip names the last day. "The class had it" stays a mark of its own. The preview lists the uses as today.

### D5 The type as a switch

`.sl-exam-switch` with five buttons, `aria-pressed`, the short marks as text and the full type as tooltip and accessible name. The switch teaches the marks the rows carry.

### D6 The tree's row

Fold, name, number, menu button. The name is cut to one line with an ellipsis and carries its full text as tooltip; the number is right-aligned in tabular figures. The menu button is shown while the row is pointed at, holds the focus or has its menu open, and always on a device without hover. It can no longer be pushed out of the panel, because the name gives way. This replaces decision D4 of `exam-ui-consistency` (button before the name).

### D7 The preview

No frame of its own; the name in `--sl-exam-heading-small`; category and type in one quiet line; the review notice as a tinted box with a full border; the uses under a rule as a small section, course left, date right.

### D8 The clicked row does not stick

Today the row clicked last sticks below the table head. With category heads sticking, two layers would cover up to 80 px of the list. The row keeps its marked edge and colour and scrolls with the list.

### D9 Narrow windows

Below 1200 px the body has two columns and the preview lies over the list inside the sheet, opened and closed as today. Below 1000 px tree and list stack as today; the sheet is then as high as its content and the test's line sticks to the lower edge of the window.

## Risks / Trade-offs

- [Most of the pool's browser checks read markup that changes] → `test/exam-pool.js` is the one place that reads rows and the switch; it gets readers for the head, the type switch and the test's line first, and the checks follow.
- [A layout accepted in Chromium breaks in Firefox, as on 2026-12-17] → the list's width and the sheet's height are measured in Firefox headless as part of the tasks.
- [A long test name or German labels wrap the test's line] → the line wraps by design; the list gives the height.
- [A teacher misses the date of the last use in the list] → it is in the tooltip of "n×" and in the preview; the class's own use is still a mark.
- [The docs' screenshot goes stale] → retaken in the wrap-up.
