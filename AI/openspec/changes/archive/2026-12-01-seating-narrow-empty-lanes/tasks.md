## 1. Grid

- [x] 1.1 In `SeatingGrid.draw` (`exam/client/seating.js`) work out the empty columns and rows inside the box when benches do not move (D1); verify by hand on a plan with an aisle that the right column is found empty and edge lanes never are
- [x] 1.2 Write `grid-template-columns` (`3fr`/`1fr`) and `grid-template-rows` (full / a third of `--sl-seating-cell-h`) inline on the grid, and set `--sl-seating-share` on the frame (D2, D3); verify the editor of an open year still gets 12 equal columns and 9 full rows
- [x] 1.3 Leave out dashed cells in narrow lanes of the live grid (D4); verify the live plan of a plan with a free row draws no cells in that row
- [x] 1.4 Update the module comment of `seating.js` to describe narrow lanes and the live scale

## 2. Styles

- [x] 2.1 `css/exam.css`: frame width and min-width from `--sl-seating-share` and `--sl-seating-scale` (D3, D5); verify a full-size seat in a cut popup plan is as wide as in a full one
- [x] 2.2 `css/exam.css`: the live plan at `font-size: 0.8em`, cell heights 5.12rem / 8.32rem, live photo height scaled, `--sl-seating-scale: 0.8` (D5, D6); verify in the live view that a submitted student's name, bar, percentage and grade are inside the seat
- [x] 2.3 Update the section comment of the seating plan in `css/exam.css`

## 3. Tests

- [x] 3.1 `test/exam.test.js`, cut-plan check: add an aisle column and keep the free row; assert the narrow column and row are about a third of a full one (±2px), the wall still as wide as the grid, and a full-size seat as large as in the full grid
- [x] 3.2 `test/exam.test.js`: live view assertion changes from 6.4/10.4rem to the scaled heights, the free row narrow, a student still moves onto another seat, and the figures of a submitted seat are not clipped (`scrollHeight <= clientHeight` on the card)
- [x] 3.3 `test/exam.test.js`: the editor of an open year still shows 12 × 9 cells of equal size with the same plan
- [x] 3.4 Run the affected seating checks, then the full `npm test` once at the end
