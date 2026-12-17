Source: AI/open-proposals.md ("6 · Fragenpool und Frageneditor")

## Why

The pool is where tests are put together, but at 1440×900 its list shows four questions:
- Each entry takes up to five lines: the name, a wrapped excerpt, the category path with the type, and notes for "not online" and "the class had it".
- The path repeats the category the tree has just chosen.
- At widths between 1000 and 1440 px the preview still takes a third column and squeezes the list.
- While choosing for a test, "Show retired" and "Only the chosen ones" are the same kind of checkbox, although one filters and the other changes what the list is about.

The editor has the same kind of noise. Every formatted field carries its own toolbar of seven buttons, so a question with four answers shows ten toolbars. The category select shows only the indented leaf name, so a closed select does not say where a question lives.

This is the last of the six proposals of the UI review. Proposals 1 to 5 gave the module its styles, help pattern, menus and popovers, which this one reuses.

Three points of the backlog entry were already done by proposal 1 (`exam-ui-foundation-and-delete-tiers`) and are not part of this change:
- The editor's "null" under "Add answer": `drawReach()` now filters the empty entries. This change only adds the missing regression check.
- The tree's menu button already shows in full only on hover and focus (dimmed otherwise, full on touch screens).
- The tree's keys are already behind the "?" at the panel's title.

## What Changes

- **Pool list, two lines per question:**
  - Line 1: the name, a short **type mark** (full type in its tooltip), and the marks for not reviewed, retired, "class had it" (class and date) and "paper only" (a free-text question while an online test is assembled). Each mark explains itself in its tooltip.
  - Line 2: the excerpt on one line, cut with an ellipsis.
  - The **category path** precedes the excerpt only while no category is chosen (all categories, the chosen view, or a search across the pool).
  - The columns "Used" and "Last used" stay.
- **Preview as an overlay below 1200 px:** below that width the pool has two columns (tree and list). A chosen question's preview slides in over the list from the right, with a close button. Escape and the close button return the focus to the row. Up to 1000 px it covers the full width. With a course chosen, a click on the row there only chooses the question, and the name opens the preview.
- **"All | Chosen (n)"** becomes a two-part switch at the list's head instead of the checkbox "Only the chosen ones". "Show retired" stays a filter beside the search. "Add all displayed" stays beside the switch.
- **Assembly panel more compact:** with a course chosen, the panel's fields stand in one row above the list at ≥ 1200 px, so the list keeps its height.
- **Editor, one toolbar:** a formatted field shows its toolbar only while the cursor or focus is in it. The toolbar floats above the field, so nothing below moves. A question with four answers shows one toolbar at a time instead of ten.
- **Editor, category with its path:** each option of the category select reads as the full German path ("Web / HTTP und REST / Caching"), in tree order, with the English path in its tooltip.
- **Regression check** for the "null" text: an editor of a question held only by written tests, and every other state of the editor, shows no text "null" or "undefined". The module's other `replaceChildren`/`append` calls with conditional children are checked once.

No **BREAKING** change: no API or data changes, and every function stays where it was. Only the "Only the chosen ones" checkbox becomes a switch.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `question-pool`:
  - "Teachers browse the pool by category with a preview": each listed question takes two lines with its type mark, the path shows only without a chosen category, and below 1200 px the preview lies over the list.
  - "The chosen questions can be shown on their own": offered as a switch "All | Chosen (n)" at the list, apart from the filters.
- `question-editor`:
  - "Teachers edit both languages of a question side by side": the formatting tools show only at the field being edited, and the category is chosen by its full path.
  - "An edit reaches every test not yet begun and no begun test": a question held only by begun tests shows the note about written tests alone.

## Impact

- `exam/client/pool.js`:
  - `drawList` (row markup, marks, path rule);
  - `choiceTools` and `leaveChosenView` (switch instead of checkbox);
  - `render` (tools line, overlay host);
  - `drawPreview` and `showQuestion` (close button, focus return);
  - `assemblyPanel` (one-row layout).
- `exam/client/question-editor.js`: `flatCategories` (full paths, English as `title`) and the category select. `drawReach` is unchanged.
- `exam/client/rich-text.js`: the toolbar's visibility follows `:focus-within`. Its buttons and commands are unchanged.
- `css/exam.css`:
  - `.sl-exam-pool` grid breakpoints (1200 px, 1000 px) and the overlay;
  - the two-line rows and marks;
  - the switch;
  - the compact assembly panel;
  - the floating `.sl-rich-text-toolbar`.
- `i18n/en.json`, `i18n/de.json` (BabelEdit format, same keys): short type labels, the marks' texts and tooltips, "All", "Chosen (n)", "Close preview".
- Browser checks in `test/` that read `.sl-exam-pool-kind`, `.sl-exam-pool-not-online`, `.sl-exam-pool-used-in-class`, `.sl-exam-pool-only-chosen` or `.sl-rich-text-toolbar`, or pick a category option by its text.
- `AI/ui-review/shots/shots.mjs` and `probe.mjs`: pool and editor shots, and a measurement of visible questions.
- No server or API change.
