## Context

`workIcon` (`exam/client/plan.js`) draws the icon and holds the call of `openPlannedWork`. The server adds `graded` and `readiness` to one brick per task, the hand-out brick, and to each sitting that can be configured; their absence is the rule for "no dialog". `workNow(kind, id)` already finds that brick from anywhere on the page. `taskWords` and `runningLines` are shared with the course page and the start page.

## Goals / Non-Goals

**Goals:** one way to open the dialog, for icon and name; the server stays the only place that decides whether there is a dialog.

**Non-Goals:** a second icon on the due brick; dialogs outside the lesson log.

## Decisions

### D1 The name stays a link and its plain click is taken

The `a[href]` stays. Its click handler acts only on a primary click without Ctrl, Cmd, Shift or Alt: it prevents the navigation and opens the dialog. The middle button, the link menu and copying the address work untouched. Enter on the link is such a click. The link gets `aria-haspopup="dialog"`.

*Alternative:* a button for the dialog and a small link beside it. Rejected: more controls on a narrow brick, and new-tab habits would break.

### D2 One opener

`openWork(brick, focusKey)` is taken out of `workIcon`. `nameOpener(brick, focusKey)` answers the click handler, or null when the work has no dialog. It looks the work up with `workNow` by kind and id, so the due brick, the running line and Info use what the hand-out brick carries. The lookup runs at drawing, so the name says beforehand what it does, and again at the click, for the current state.

*Alternative:* `graded` and `readiness` on the due brick from the server. Rejected: the one icon per task depends on their absence, and running lines would need them too.

### D3 Shared words take an option

`taskWords(task, { open })`, `runningLines(lesson, { open })` and `sittingLine(..., { open })` take the handler. Without it they draw as today, which keeps the course page, the start page and the students' pages unchanged.

### D4 Focus

Each name gets a `data-focus` of its own from the place it stands in: work, role and lesson. The dialog's `onClose` returns to it by `focusIcon`, also after a redraw. When a date changed in the dialog moved the brick to another lesson, the focus goes to the same work's name there, else to its icon.

### D5 The homework's page

`openPlannedWork` gets the gradebook address for a homework and draws it as its page button, "Open in the gradebook" (`exam.planned.openGradebook`). The semester follows from the due date the dialog shows now, not from the address the brick had when the dialog opened.

### D6 A brick's single action shows its arrow

Pointing at a task brick shows its tools over its right edge. With a single action these were a button with words ("Down in the lesson"), which covered a short name in a lesson's column: the click moved the brick instead of opening the dialog. On task bricks the button now shows an arrow; the words stay its accessible name and its tooltip, so it still names what it does (`lesson-plan`). `menu` takes it as an item's `icon`.

## Risks / Trade-offs

- [A teacher used to reaching the test's page by its name needs one more click] → the dialog has the button, and Ctrl click goes there directly.
- [The same name acts differently before and after a test] → intended: before it there is something to configure, afterwards the results matter; `aria-haspopup` tells the two apart for assistive technology.
- [A click at the end of a drag opens the dialog] → a press on a link never starts a drag today; a check covers dragging the brick by its other parts.
