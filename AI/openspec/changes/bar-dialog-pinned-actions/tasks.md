## 1. Dialog structure

- [x] 1.1 In `exam/client/bar.js` `openCreator`, build the dialog as heading + `div.sl-exam-dialog-body` (with `is-scrolling` when the creator entry says `scrolls: true`, set for `class` only) + `div.sl-exam-dialog-actions` holding Cancel; add the class `sl-exam-creator` to the dialog (D1, D2). Verify: opening each of the three dialogs in the browser shows heading, body and action row, and Cancel closes them.
- [x] 1.2 Add the helper `intoDialogActions(element, ...nodes)` to `exam/client/classes.js`. It moves the nodes in front of the nearest `.sl-exam-dialog-actions`'s Cancel and leaves them in place when there is no such row (D3). Verify: a creator mounted without a dialog still shows its button.

## 2. Creators

- [x] 2.1 `YearNew` and `CourseNew`: give the form an `id`, set `form` on the submit button, and move button and message line into the action row. Verify: Enter in a field and a click on the button both create the record.
- [x] 2.2 `ClassNew`: move the create button and message line into the action row. Verify: creating a class with a ticked student and teacher still works, and a duplicate shows its refusal in the action row.

## 3. Styles

- [x] 3.1 In `css/exam.css`, add `.sl-exam-dialog.sl-exam-creator` (flex column, `max-height` with the `100vh` fallback and `100dvh`), body (`flex: 1 1 auto; min-height: 0`; `overflow-y: auto` only with `is-scrolling`), the action row (flex, wrap, gap, top border) with its dark-mode border, and the 35 % list limit inside the creator (D4, D5). Update the comments on `.sl-exam-dialog` and `.sl-exam-checklist-long`. Verify visually in light and dark mode.

## 4. Verification

- [x] 4.1 Add a browser check to `test/exam.test.js`: as admin at 1280×600, open the new class dialog, show the members of a class with 30 or more students, assert that Create and Cancel lie inside the viewport, that the body scrolls to its last teacher, and that Cancel closes the dialog. Verify: the check passes.
- [x] 4.2 Add a browser check that the new school year dialog's last date field opens its calendar fully, not clipped by the dialog: the popup's rect is inside the viewport and `elementFromPoint` at its centre lies within the popup. Verify: the check passes.
- [x] 4.3 Rerun the existing checks that use the creation dialogs (class-teachers filter around `test/exam.test.js:9149`, and the year/class/course creation flows), adjust selectors if needed, then run the full `npm test` once at the end.
