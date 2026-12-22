## 1. The name opens the dialog

- [x] 1.1 Take `openWork` out of `workIcon` and add `nameOpener` per design D1 and D2. Verify that the icon's existing checks stay green.
- [x] 1.2 Give `taskWords`, `runningLines` and `sittingLine` the option of design D3 and use it on the lesson log's task bricks, sittings, running projects and Info. Verify in the browser harness: hand-out brick, due brick, sitting, running project and Info open the dialog; Ctrl click and middle click open the page in a new tab without a dialog; Enter on the name opens the dialog.
- [x] 1.3 Verify that the name is a plain link for a sitting that has opened, a make-up, a homework past its due date, an ended project and a closed year, and that the course page, the start page and the student view are unchanged.
- [x] 1.4 Return the focus per design D4. Verify after Close, after Escape, and after a due date changed in the dialog has moved the brick.

## 2. The homework's way to the gradebook

- [x] 2.1 Add "Open in the gradebook" per design D5, with the label in both BabelEdit files. Verify that it opens the right semester, also after the due date was moved into the other semester in the dialog.

## 3. Wrap-up

- [x] 3.1 Update `docs-exam-module.md`: what a click on a name does, and how to reach the page.
- [x] 3.2 Adjust existing checks that follow a name to its page. Run the unit tests, the browser groups "curricula and lesson plans" and "graded work from planning", and the legibility check of the content suite; ask Gerald before a full `npm test`.
