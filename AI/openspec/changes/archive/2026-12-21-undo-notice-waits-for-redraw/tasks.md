## 1. The notice waits for the redraw

- [x] 1.1 In `undoNotice` (`exam/client/frame.js`): on Undo, disable the button and clear the timer, POST, then `await onUndone()`, then remove the notice; remove it also when `onUndone` throws; a refused undo unchanged (design D1). Verify with the unit group (`npm run test:unit`) green.
- [x] 1.2 Make every `onUndone` return its redraw's promise: `classes.js` (`redraw` at 416, `draw` at 690, `reload` at 1809, `reread` at 1967) and `seating.js` (`onBenchBack` at 208), checked by reading each function; the others already return `this.reload()` / `this.refresh(...)` (design D2). Verify with `grep -n onUndone exam/client/*.js`: no caller passes a function that drops a promise.

## 2. The checks wait for the notice to go

- [x] 2.1 Add a harness helper `undoAndWait(page, selector)` in `test/harness.js`: it clicks the notice's Undo and waits until that notice element is detached (design D3). Base `undoLast` in `test/exam.test.js` on it, and use it at the direct clicks that continue on the page (`exam.test.js` 736, 10504, 11088, 11145, 11249; `exam-ui.test.js` 261, 297, 311). Leave the refusal check at `exam-ui.test.js` 276-277 as it is.
- [x] 2.2 Add a check for the scenario "The notice goes once the page is restored" in `test/exam-ui.test.js`, next to the other undo checks: delay the undo's redraw (request interception on the page's reload after `/undo/`), and verify that the notice is still there with a disabled Undo while the redraw is held, and gone once it is released.
- [x] 2.3 The check "a planned homework (homework-from-lesson-plan)" in `test/exam.test.js` puts the homework page into the forecast lesson that lands on the first open lesson after today, not fixed into forecast lesson 2: on a day with two open lessons of the course, lesson 2 was today, the hand-out counted as already visible, and the dragged hand-out brick rightly moved no date (`followMovedBricks`, homework-from-lesson-plan D6). Found in 3.2; failed the same without this change.

## 3. Verification

- [x] 3.1 Run the two forecast checks that failed alone (`node --test --test-concurrency=1 --test-name-pattern="forecast" test/exam.test.js`) and verify 4/4 green, three times in a row.
- [x] 3.2 Run the browser group "curricula and lesson plans" and `test/exam-ui.test.js` and verify both are green.
- [ ] 3.3 Ask Gerald for the full run (`npm test`) and name the changes since the last full run from `test-full-run-state`; after a green run, update that memory.
