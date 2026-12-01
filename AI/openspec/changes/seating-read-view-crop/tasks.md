## 1. Grid

- [x] 1.1 In `SeatingGrid.draw` (`exam/client/seating.js`) compute the box: the benches' bounding box when benches do not move (`!movesBenches`), the full `plan.width × plan.height` otherwise (D1, D2); keep it on the grid
- [x] 1.2 Set `--sl-seating-columns`/`--sl-seating-rows` from the box and place empty cells (live grid) and benches (`benchElement`) relative to it; check that the full box gives today's positions
- [x] 1.3 A plan without benches whose benches do not move: show the note `exam.seating.noBenches` in place of grid and wall, keep the side list (D5)
- [x] 1.4 Update the module comment of `seating.js` to describe the cut grid

## 2. Styles and texts

- [x] 2.1 `css/exam.css`: columns of a cut grid keep the full 12-column grid's width, `min-width` scaled by `columns / 12`; rows keep `--sl-seating-cell-h` (D3)
- [x] 2.2 `css/exam.css`: the wall is as wide as the grid, both aligned left in the room (D4)
- [x] 2.3 Add `exam.seating.noBenches` to `i18n/en.json` and `i18n/de.json` (same key in both, BabelEdit format)

## 3. Tests

- [x] 3.1 `test/exam.test.js`: a plan with benches only in part of the room. The bar's popup shows just the box's rows and columns (count the grid tracks), the wall sits directly below the grid at its width, and a seat is as wide as in the editor
- [x] 3.2 `test/exam.test.js`: the editor of an open year still shows 12 × 9 cells, and the live view's plan is cut and still takes a student dragged onto another seat
- [x] 3.3 `test/exam.test.js`: a plan without benches shows the note in the popup
- [x] 3.4 Run the affected seating checks, then the full `npm test` once at the end
