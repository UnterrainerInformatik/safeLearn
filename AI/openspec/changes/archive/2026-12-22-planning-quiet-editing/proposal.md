## Why

The planning pages are read far more often than they are changed: in the lesson a teacher looks up and checks off, and a curriculum or lesson plan written over MCP is opened to be checked. The pages show the opposite. Every text entry and every block title is a permanently open input, every week, lesson and brick carries a grip and a menu at all times (539 buttons on a seeded lesson log, 187 on a lesson plan of 36 lessons), and the one frequent action in a lesson, marking an entry as held, lies in a menu. The design critique of 2026-12-21 rated this the main distance between the pages and the module's north star, the class register.

Gerald decided on 2026-12-21: text entries as readable text and tools on demand, on all three pages; held as a one-click toggle with unheld past lessons marked. This change follows `planning-ui-foundations`.

## What Changes

- **Text is text until it is worked on.** A text entry of a lesson, a text item of a curriculum and a block's title are shown as wrapping text and become a field on a click, on Enter or F2. Today 11 of 28 text entries of a seeded lesson log are cut off at 1440 px ("Exercise in pa"); none will be.
- **Tools appear where work is done.** The grip and the menu of a week, a lesson and a brick are shown in the chosen lesson, on hover and on keyboard focus, and stay reachable by keyboard everywhere. A lesson no longer reserves a row for its tools. An empty lesson that takes place shows that it can be chosen.
- **Held is a toggle on the brick.** Each entry that can be held carries a check box in place of today's passive ✓; one click marks it, another takes it back. A past or running lesson with unheld entries offers "Mark all as held" in its head. **BREAKING** for the documented behaviour: held is no longer set from the entry's menu.
- **An unchecked past lesson says so.** A past lesson stays green by the clock; its head counts the entries not yet checked off, in words. Students see neither the toggle nor the count, as today.
- **A lesson's tools are not a brick's tools.** The lesson's menu and the first entry's menu are identical marks 30 px apart. The lesson's tools get a place and form of their own. The lesson's menu is grouped (move, held, lesson plan), and "push" and "pull" each appear once, with their reach chosen as a second step. A menu that would hold one item becomes that action.
- **One row of head.** The lesson log puts five rows before its grid, the lesson plan five, the curriculum a name field and a lesson-plan form. Each page gets one toolbar row. On the curriculum and the lesson plan the record's name is the page's heading, changed in place; a rename confirms itself beside the name and offers Undo.
- **A block's foot is one quiet row.** "Add pages" is the block's one emphasised action; text and divider are quiet beside it and open their field on demand. A page's empty note stays folded but is offered in words on the chosen brick, not only by a pencil on hover.
- **The curriculum's panel opens when it is needed.** Beside the lesson log it starts open only while lessons from today on are empty, and folded on a phone; the teacher's choice is still remembered.

Not part of this change: new information on the pages (`planning-page-insights`); the students' page beyond what the shared brick changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planning-bricks`: a text is shown as text and edited on demand; a brick's and a tray's tools appear in the chosen lesson, on hover and on focus; an empty note is offered in words.
- `lesson-plan`: held is toggled on the brick and for a whole lesson in its head; a past lesson counts its unchecked entries; the lesson's menu is grouped and its tools stand apart from a brick's; the page's head is one row; the panel's default.
- `lesson-forecast`: the lesson plan's name is the page's heading, renamed in place with Undo; menus of one item become direct actions.
- `curriculum`: the curriculum's name is the page's heading; a block's title and a text item are text until worked on; a block's add controls are one row with one emphasised action.

## Impact

- `exam/client/plan.js` (all three views): text entries, tool visibility, the held toggle and the lesson's count, the lesson's tools and menu, the page heads, the panel's default. `exam/client/held-controls.js`: the toggle the start page already uses, on bricks. `exam/client/curriculum.js`: titles and text items, the block's foot, the head. `exam/client/frame.js`: a text that becomes a field, if it is shared.
- `css/exam.css`: text in bricks, tools at rest and when shown, the toggle, the lesson head's count, the toolbar row, the block's foot.
- `i18n/*.json`: the count of unchecked entries, the grouped menu, the offered note.
- Checks: browser checks in the lesson log group (toggle and its Undo, "Mark all as held", the count, tools by keyboard in a lesson that is not chosen) and the curricula and lesson plans group (text to field and back, rename with Undo). Before and after pictures with `AI/ui-review/shots/planning.mjs` at 1440 and 390 px, light and dark.
- Docs: `docs-exam-module.md` (Held, the lesson's menu, the curriculum's block).
- No migration. The MCP tools and the API of held stay as they are.

## Open questions for the design

Settled provisionally in the specs; confirm or change in `design.md`:

1. **The curriculum's panel at the start.** The specs open it when a lesson from today on that takes place holds no entry, fold it otherwise, and always fold it on a phone. Once the teacher folds or opens it, that choice wins on wider screens. Is a remembered choice meant to override the default for good, or only for a while?
2. **The count of entries not checked off has no time limit.** In a course whose teacher never marks held, nearly every past lesson of the year would carry a count. Limit it to the last 14 days, the window of "The lesson log opens at the lesson still to check off"?
3. **What each page's one row of head holds.** The specs require one row and that everything shown before the grid stays reachable, but do not list the contents. The design lists today's rows of the lesson log, the lesson plan and the curriculum, and where each element goes (the row, the heading, a count that opens a list, or the page's foot).
