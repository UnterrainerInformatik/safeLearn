## Context

`SeatingGrid` (`exam/client/seating.js`) draws every seating plan. `draw(plan)` sets `--sl-seating-columns`/`--sl-seating-rows` to `plan.width`/`plan.height` (12 × 9), places each bench at `grid-column: x + 1 / span 2` and `grid-row: height - y` (row `y` 0 is at the teacher's wall, D0), and draws the dashed empty cells only when `editable` is set.

There are three call sites:

- `SeatingEditor` (`seating`, `/exam/classes/:id/seating`): `editable: !closed`, benches move. For a closed year it is read-only.
- `openSeatingPopup` (D10): read-only, for the class's plan or a sitting's arrangement.
- `live.js`: one grid for the live view, the attendance page's plan (offline) and the place where a sitting's arrangement is changed. It is created with `editable` and `benches: false`, so students move but benches never do. Without a closed year it also draws the empty cells.

Sizing today: `.sl-exam-seating-grid` has `grid-template-columns: repeat(var(--sl-seating-columns), minmax(0, 1fr))` with `min-width: 48rem`, so columns share the room's width. The row height is fixed by `--sl-seating-cell-h`: 3.4rem, 5.9rem with photos, and 6.4rem/10.4rem in the live view (96462d4). The wall `.sl-exam-seating-front` is a block below the grid inside `.sl-exam-seating-room`, so it spans the room.

## Goals / Non-Goals

**Goals:**
- Cut the grid to the benches' bounding box in every view where benches cannot move.
- Keep seat sizes as they are today in every view.
- Keep the wall below the drawn rows, as wide as the grid.

**Non-Goals:**
- No change to the editor of an open year, the plan's data, the API or the drag logic for students.
- No change to the list beside the grid.

## Decisions

**D1 — The criterion is "benches do not move" (`!movesBenches`), not "not editable".** The entry in the open proposals names the popup, the live view, the attendance plan and a sitting's arrangement as read views. In code, the last three are the editable live grid with `benches: false`. Students are dropped onto `.sl-exam-seat` elements found with `elementFromPoint`, and onto the side list, never onto cell coordinates. So cutting the grid does not affect them. Only the bench drag (`aim`) works from the grid's geometry and `plan.width`/`plan.height`, and it runs only when benches move. A closed year's editor is read-only and is cut too.

**D2 — The box.** From `plan.benches`: `minX = min(x)`, `maxX = max(x) + 1` (a bench spans two cells), `minY = min(y)`, `maxY = max(y)`. That gives `columns = maxX - minX + 1` and `rows = maxY - minY + 1`. A bench is drawn at `grid-column: x - minX + 1 / span 2` and `grid-row: maxY - y + 1`. With the full box (`0, width-1, 0, height-1`) this is exactly today's `height - y`, so the editor goes through the same code with the full box. Empty cells in the live grid are drawn only inside the box. The box is kept on the grid (`this.box`) and computed in `draw`, which every redraw goes through.

**D3 — No stretching: columns keep the width of the full grid.** If a cut grid kept `1fr` columns, a plan with six columns would get seats twice as wide as in the full grid, while the height stays fixed by `--sl-seating-cell-h`. Benches would look different from one class to the next. Instead the grid takes the share of the full grid's width that its columns cover: `--sl-seating-full-columns` (12) is set next to `--sl-seating-columns`, and the grid's width and `min-width` become `columns / 12` of the full grid's (`48rem` → `48rem * columns / 12`). The rows keep `--sl-seating-cell-h`, so the live view's fixed seat height (96462d4) holds unchanged. To make the full-width share work, the room keeps the width it has today and the cut grid takes its share. Because the grid's gaps also count, the column width is computed so that 12 columns with 11 gaps fill 100%. One column is then `(100% - 11 * gap) / 12` of the room, and the grid is `columns` such columns plus `columns - 1` gaps.

**D4 — The wall takes the grid's width.** The grid and the wall are wrapped so that the wall is exactly as wide as the cut grid (an inline-grid/fit-content wrapper inside the room). Both start at the room's left edge, as the plan's left is the teacher's left.

**D5 — No benches: a note.** With `plan.benches` empty and benches not moving, `draw` puts a quiet paragraph `exam.seating.noBenches` ("This plan has no benches." / "Dieser Plan hat keine Bänke.") in place of the grid and the wall. The side list stays, and with it every student without a seat. The editor of an open year keeps its empty full grid, where a bench can be added.

## Risks / Trade-offs

- [The live view's plan changes shape when a bench is added or removed in the class's plan] → It redraws on a `seating` change anyway. A changed box is a full redraw, like today.
- [A narrow window] → The cut grid is narrower than 48rem and scrolls sideways later than the full one. The behaviour of the room's `overflow-x: auto` is kept.
- [Equal seat size across views relies on the room's width] → In the popup the room is as wide as the popup body, as before. A cut plan leaves the rest of the row empty instead of filling it, which is intended (D3).
