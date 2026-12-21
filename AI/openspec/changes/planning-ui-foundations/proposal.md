## Why

A design critique of the three planning pages on 2026-12-21 (curriculum 24/40, lesson plan 23/40, lesson log 23/40; snapshots in `.impeccable/critique/`) found a set of defects that are the same fault on two or three pages: the reader's stylesheet overrides the planning grid, refusals appear where nobody looks, the keyboard cannot reach what the page shows, two deletions understate or invite their damage, and several colours miss their contrast in the dark theme. They are fixed once, in shared code, before the pages themselves are reworked (`planning-quiet-editing`, `planning-page-insights`).

Gerald chose this cut on 2026-12-21: three changes, the P1 and P2 findings, this one first.

## What Changes

- **The reader's stylesheet stops at the planning pages.** The reader's table rule (`css/markdown.css`) makes the grid its own scroll container, so the column head does not stay in place although the lesson log and the lesson plan promise it (measured: the head is 596 px above the grid's edge after scrolling 600 px). The same rule colours the heads, draws the cell borders and capitalises "First semester". The reader's link rule (`css/movement.css`) makes every link on a brick browser blue, against the brick's own rule. The grid and the bricks take the module's values; the head stays in place.
- **The grid fits its page.** With the curriculum's panel open the lesson log's Info column and part of the last lesson column lie off-screen at 1440 px, and the grid's sideways scrollbar sits below the last week of the year. Columns shrink further, and what still does not fit scrolls in the frame the teacher sees. A drag scrolls the grid, so an entry can be carried to a week that is not in view.
- **A refusal appears where the teacher is.** On all three pages a refused action writes into a notice at the top of the page, up to thousands of pixels away. Refusals appear in the fixed notice layer that Undo already uses.
- **Nothing typed is lost.** "Note for the week" and "Add a text" in a lesson are stored on Enter only; left by Tab or click, the text stays under "Everything is saved" and is gone at the next redraw. Both store on leaving the field as well, and a field's unsent text survives a redraw.
- **The keyboard reaches the page.** The lesson log has 744 tab stops and starts at the top; a fully filled lesson plan has no chosen lesson and so no way into its grid; every folded note field is a tab stop of 2 px. The page puts the focus where it scrolls to, exactly one lesson is always the grid's tab stop, and a brick's grip, menu and note are reached from the brick instead of each standing in the page's tab order. Undo is reachable from the keyboard; after removing a block the focus stays in the list; a move by Alt+Arrow is announced.
- **Two deletions say what they do.** Deleting a curriculum deletes all its lesson plans, which the question does not mention, and it does not say that this is final. Deleting a lesson plan opens with the focus on the red button. Both use the module's danger dialog: the losses by name, the focus on Cancel.
- **Controls are large enough and told apart.** The icon buttons of the planning pages are 24 px against the module's 32 px; the entry grip rests at 2.1 to 2.5:1; in the dark theme quiet text and links on bricks, placeholders and field borders miss their contrast. Controls of entries that share a title carry the same accessible name ("Move Queries" for the presentation and the exercise); the name takes the kind and, in a grid, the lesson.
- **Structure for a screen reader.** The planning pages skip from h1 to h3; a semester is a table cell, not a heading. Each semester becomes a row group with a heading.

Not part of this change: how entries and titles are shown and edited, the held mark, the page heads (`planning-quiet-editing`); new information on the pages (`planning-page-insights`); the P3 findings, which stay in the critique snapshots for a later polish pass.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planning-bricks`: the planning grid keeps its head and week column in place and takes the module's colours, not the reader's; links on a brick take the brick's ink; a brick's controls are reached from the brick, named with kind and lesson, large enough, and legible in both themes.
- `exam-ui-conventions`: a refusal is shown in the fixed notice layer; Undo is reachable from the keyboard; a field's unsent text survives a redraw; deleting a curriculum or a lesson plan joins the tier that asks in the danger dialog.
- `lesson-plan`: the lesson log puts the focus on the lesson it opens at; a week's note and a lesson's new text are stored on leaving the field; a drag scrolls the grid; Info stays in view.
- `lesson-forecast`: a lesson plan always has a lesson that takes the keyboard; deleting one asks in the danger dialog.
- `curriculum`: deleting a curriculum names the lesson plans that go with it and that it is final; removing a block keeps the focus in the list; a keyboard move is announced.

## Impact

- `css/exam.css`: the grid's own table, head and cell rules above the reader's; link ink on bricks; hit areas of icon buttons; grip opacity; dark values of quiet text on bricks, link ink, placeholder and field border. `css/markdown.css` and `css/movement.css` stay as they are for the reader.
- `exam/client/plan.js` (all three views): the notice's place, focus after the opening scroll, the chosen lesson's fallback, storing on leaving the field, values kept across a redraw, the grid's scroller for a drag, accessible names, row groups. `exam/client/curriculum.js`: the delete dialog, focus after removal, announcements, names. `exam/client/frame.js`: refusals in the notice layer, the keyboard's way to Undo. `exam/client/grid-drag.js`: scrolling the grid while dragging.
- `i18n/*.json`: the curriculum's delete question with its lesson plans, the announcements of a move, the longer accessible names.
- Checks: browser checks in the curricula and lesson plans group and the lesson log group (the head stays in place after scrolling, a refusal is in view, a note left by Tab is stored, focus after opening, the delete dialogs); `test/exam-css.test.js` for the new tokens. Layout and contrast measured in Chromium and headless Firefox at 1440 and 390 px, light and dark, with `AI/ui-review/shots/`.
- Docs: `docs-exam-module.md` where behaviour is described (Enter no longer needed for a week's note, the delete question).
- No migration, no MCP change.
