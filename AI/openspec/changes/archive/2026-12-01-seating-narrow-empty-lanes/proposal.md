## Why

Since `seating-read-view-crop`, the views in which benches cannot move draw only the benches' bounding box. Rows and columns *between* benches (aisles, free rows) still take a full cell each, so a room with a wide aisle or a free row stays large and pushes students out of view, above all in the live view during a test, where the teacher wants to see the whole class at once. The live view's seats are also larger than needed to read them.

Source: AI/open-proposals.md — entry "Sitzplan: durchgehend leere Reihen und Spalten schmal zeichnen, kleinere Kacheln in der Live-View"

## What Changes

- **Changed:** wherever benches cannot be moved, a row inside the drawn rectangle that holds no bench across its whole width is drawn at about a third of a row's height, and a column that no bench covers is drawn at about a third of a column's width. Aisles and free rows stay visible as a narrow strip, the benches move closer together, and their order and relation to each other stay the same.
- **Where:** every view the crop applies to: the bar's popup (class plan or a sitting's arrangement), the plan of a closed year, and the live view's plan (also the attendance page's plan and the place where a sitting's arrangement is changed).
- **Changed:** in the live view's plan, seats are drawn smaller than today, at about 80 % of today's width and height. Name, bar, percentage and grade still fit, and a seat still never grows or shrinks during a sitting. The cards in the list beside the live plan shrink with them.
- **Changed:** "a cut plan is not stretched" now means: a seat in a full-size row and column has the same size as in the full grid of the same view; only the empty strips shrink.
- **Unchanged:** the editor of an open year keeps the full 12 × 9 grid with full-size cells. Dragging students works as before: a narrow strip holds no seat and is no drop target. The plan's data and the API stay the same.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `seating-plan`: the requirement "Where benches cannot be moved, the plan shows only the part of the room with benches" gets narrow empty rows and columns; the requirement "The live view can show the sitting on the seating plan" gets smaller seats.

## Impact

- `exam/client/seating.js` (`SeatingGrid.draw`, `boxOf`): works out which rows and columns of the box hold no bench and sets the grid's row and column tracks from that; the box itself is unchanged.
- `css/exam.css`: the frame's width counts a narrow column as a third; narrow row height; the live view's smaller seat size.
- `test/exam.test.js`: the cut-plan check gets an aisle and a free row and measures them as narrow; the live view's seat-size assertion changes.
- No server, API, data or i18n changes.
