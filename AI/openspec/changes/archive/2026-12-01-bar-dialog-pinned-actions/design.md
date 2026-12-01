## Context

`openCreator` in `exam/client/bar.js` builds a `<dialog class="sl-exam-dialog sl-exam">` from a heading, the creator element (`year-new`, `class-new` or `course-new` from `exam/client/classes.js`) and a separate paragraph with Cancel. Each creator renders its own create button and message line at the end of its content.

`.sl-exam-dialog { overflow: visible }` (commit 083d56d) switched off the browser's own scrolling of modal dialogs, so that the `sl-date-input` calendar (`position: absolute` inside the field) can stand out over the dialog's edge. Its comment says "Its few fields always fit". That held for year and course, but not for the class dialog since `class-teachers` added a second long list. Content taller than the window now runs past its bottom edge, and a modal dialog's backdrop page cannot be scrolled to reach it.

## Goals / Non-Goals

**Goals:**
- Create and Cancel of all three creation dialogs are always visible and usable.
- The year dialog's calendar keeps standing out over the dialog's edge.

**Non-Goals:**
- The module's other dialogs (evaluation, handout picker, seating popup, gradebook): they keep `overflow: visible` and their current layout.
- Rearranging the class dialog's fields or merging its two lists.

## Decisions

### D1: Flex column, height limited to the window, only the body scrolls

The creation dialog gets a modifier class `sl-exam-creator`. It is a flex column with `max-height: calc(100dvh - 2em)` (the browser's default margin of a modal). Its children are the heading, a body `div.sl-exam-dialog-body` holding the creator element, and an action row `div.sl-exam-dialog-actions`. Heading and action row are `flex: none`. The body is `flex: 1 1 auto; min-height: 0`.

*Alternative:* `position: sticky; bottom: 0` for the buttons inside a scrolling dialog. This was rejected because the whole dialog, heading included, would scroll, and sticky positioning inside a `dialog` with a custom backdrop and dark mode needs its own background handling. The flex split is simpler and keeps the heading in view too.

### D2: The body scrolls only for the class dialog

`overflow-y: auto` on the body would clip the year dialog's calendar. So only the class dialog's body scrolls (`.sl-exam-dialog-body.is-scrolling`, set by `openCreator` from the creator's table entry `scrolls: true`). Year and course keep `overflow: visible`: they have four and two fields and fit any window the module supports.

*Alternative:* make the calendar `position: fixed`, so that every body could scroll. This was rejected because it touches `sl-date-input`, which is used on many pages, for a dialog that does not need to scroll.

### D3: The creator puts its button into the dialog's action row

Each creator still builds its own create button and message line, so it keeps its own logic. After rendering, it moves both into the nearest `.sl-exam-dialog-actions`, in front of Cancel, when there is one. Without a surrounding creation dialog (for example in a test that mounts the element directly), they stay where they are. A helper `intoDialogActions(element, ...nodes)` in `classes.js` does this for all three. The submit buttons of `year-new` and `course-new` get an `id` on their form and a `form` attribute, so they keep submitting it, including on Enter, while they stand outside it. `class-new` has a plain button with `onclick`, which works anywhere.

*Alternative:* `openCreator` renders Create itself and calls a method on the element. This was rejected because it splits the create logic between `bar.js` and `classes.js`.

### D4: The inner list limits stay, but lower

Both lists in the class dialog keep `sl-exam-checklist-long`. Inside the creation dialog their limit drops from 50 % to 35 % of the window's height, so that both lists, the name field and the teacher filter mostly fit at once on a common screen, and the body scrolls only on low windows. Nested scrolling is softened by the existing `overscroll-behavior: contain`.

### D5: The action row's look

The row is `display: flex; flex-wrap: wrap; gap: 8px; align-items: center`, with a top border in the dialog's border colour (dark mode included). The order is Create (primary), Cancel, and then the message line, which takes the rest of the row and wraps below on a narrow window.

## Risks / Trade-offs

- [The action row's background on scroll]: the body scrolls under nothing, because the row is its own flex item outside the scrolling area. → Nothing to mitigate. Only the border needs a dark-mode colour.
- [Existing browser checks that look for the create button inside the creator element] → They select `dialog[open]` and the button's label or class. The apply step reruns the affected checks (`test/exam.test.js` around the class-teachers filter and the bar's creation flow) and adjusts selectors if needed.
- [`100dvh` on old browsers] → A fallback line `max-height: calc(100vh - 2em)` comes first.
