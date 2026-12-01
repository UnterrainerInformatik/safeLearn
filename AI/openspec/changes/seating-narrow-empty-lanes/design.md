## Context

See proposal.md — Why. The current drawing (from `seating-read-view-crop`):

- `SeatingGrid.draw(plan)` (`exam/client/seating.js`) computes `this.box` via `boxOf(plan)`: the full room where benches move (`movesBenches`), otherwise the benches' bounding box (a bench covers `x` and `x + 1`). It sets `--sl-seating-columns`/`--sl-seating-full-columns` on the frame and `--sl-seating-rows` on the grid, and places benches at `grid-column: x - minX + 1 / span 2`, `grid-row: maxY - y + 1`. The live grid (editable, `benches: false`) also draws dashed cells inside the box.
- `css/exam.css`: the grid uses `repeat(columns, minmax(0, 1fr))` and `repeat(rows, var(--sl-seating-cell-h))`. The frame's width is the share of the full 12-column grid its columns cover, so a cut grid keeps the full grid's column width (crop D3); the wall takes the frame's width (crop D4).
- Seat height: `--sl-seating-cell-h` 3.4rem / 5.9rem with photos; in the live view 6.4rem / 10.4rem (commit 96462d4), sized for two lines of name plus the figures block (`height: 3.8em`: bar, percentage, grade). The cards beside the live plan take `cell-h - 8px`.
- Students are dropped onto `.sl-exam-seat` elements found by `elementFromPoint` and onto the side list, never onto cell coordinates. Only the bench drag (`aim`) maps pointer positions to cells via `plan.width`/`plan.height`, and it runs only where benches move.

## Goals / Non-Goals

**Goals:**
- Empty lanes inside the box drawn at a third of their size, in every view that is cut today.
- Full-size lanes keep the seat size they have today in the same view.
- Live-view seats at about 80 % of today's size, content still fitting.

**Non-Goals:**
- No change to the editor of an open year (full grid, full-size cells, the bench drag's geometry).
- No change to the box itself, the wall, the no-benches note, data or API.

## Decisions

**D1 — Which lanes are narrow.** Only where benches do not move (same criterion as crop D1, `!movesBenches`). Within the box, column `x` is empty when no bench has `bench.x === x` or `bench.x + 1 === x`; row `y` is empty when no bench has `bench.y === y`. Edge lanes are never empty (they bound the box), so only inner lanes can be narrow. Benches count, not students: an empty bench keeps its lane full-size, so the plan does not change shape while students move during a sitting.

**D2 — Tracks set from JS, as weights.** `draw` writes `grid-template-columns` and `grid-template-rows` inline on the grid instead of the `repeat(...)` from CSS:
- columns: `3fr` for a full column, `1fr` for a narrow one (so a narrow column is exactly a third of a full one, gaps excluded);
- rows: `var(--sl-seating-cell-h)` for a full row, `calc(var(--sl-seating-cell-h) / 3)` for a narrow one.

Alternative considered: CSS classes per lane — not possible, grid tracks cannot be styled per track from outside. Keeping `repeat()` with per-cell `transform` — would not move the benches together.

The editor path (full box) writes the same `repeat`-equivalent (all `3fr`, all full rows), so it keeps today's geometry and the bench drag's `aim` maths stays valid.

**D3 — The frame's width counts weights.** Today the frame takes `share = columns` of the full grid's column width plus gaps. With narrow columns the share becomes `wide + narrow / 3`. `draw` sets `--sl-seating-share` (a number, e.g. `7.333`) next to `--sl-seating-columns` (still the track count, for the gap count `columns - 1`). The width/min-width formulas in `.sl-exam-seating-frame` use `--sl-seating-share` for the column part and `--sl-seating-columns - 1` for the gaps. With fr weights inside the frame, a full column then comes out exactly as wide as in the full grid (crop D3 holds). The wall stays as wide as the frame (crop D4).

**D4 — Narrow strips draw no dashed cells in the live grid.** The live grid draws dashed cells inside the box (it is `editable`). Cells in a narrow row or column are left out: a third-size dashed box reads as noise, and no student can be dropped there anyway (no seat). Full-size empty cells (beside a bench in a full lane) stay as today.

**D5 — Smaller live seats by scaling, not by redesign.** The live view's seat content is sized in `em` (figures `height: 3.8em`, name lines) while the cell height is in `rem`. The live plan gets `font-size: 0.8em` on `.sl-exam-seating[data-live="1"]` and its cell heights become `0.8 × 6.4rem = 5.12rem` and `0.8 × 10.4rem = 8.32rem`; the photo height in the live view scales by the same factor. The column width shrinks to 80 % through the frame: a live grid multiplies its share by `--sl-seating-scale: 0.8` (D3's formula gets the factor, 1 elsewhere). The cards beside the live plan follow `cell-h` already. Alternative considered: `transform: scale(0.8)` on the whole plan — rejected: the scaled plan keeps its unscaled size in the layout, leaving empty space beside it, and text can blur.

**D6 — Factors as custom properties.** The narrow ratio (`1/3`) and the live scale (`0.8`) are plain numbers in CSS/JS constants with one comment each, so they can be tuned after a look in class without touching the logic.

## Risks / Trade-offs

- [Text in 80 % live seats is small on a projector] → `0.8em` of the page font stays above the popup's smallest text; the factor is one custom property (D6) if it needs to go back up.
- [A long name wraps to a third line in the narrower seat] → names are clamped to two lines today; the check (tasks) asserts no clipping of the figures for a long name.
- [Inline `grid-template-*` overrides CSS] → it is the only source of tracks after this change; the `repeat()` defaults in CSS remain as fallback before the first `draw`.
- [The plan changes shape when a bench is added in the class's plan during a sitting] → it redraws on a `seating` change already, as with the crop.

## Open Questions

- The exact factors (1/3, 0.8) are a first guess from the proposal; they are tuned after Gerald looks at a real class plan, without changing specs or tasks.
