## Why

Wherever a seating plan is only looked at, it is drawn as the full room of 12 × 9 cells, even when the benches fill only part of it. A class of twelve in the back half of the room shows as a plan whose lower half is empty, and in the bar's popup and the live view that empty space pushes the students out of view. Showing only the part of the room where benches stand makes the plan smaller and the students easier to find.

Source: AI/open-proposals.md — entry "Sitzplan: Leseansicht auf die Tische zuschneiden"

## What Changes

- **Changed:** wherever benches cannot be moved, the grid is cut to the smallest rectangle that holds every bench. All four sides move in, including the one at the teacher's wall: rows and columns at the edge without a bench are not drawn. Rows and columns *between* benches stay, so aisles and free rows still show the room's layout.
- **Changed:** the teacher's wall stays below the cut grid and is exactly as wide as the grid.
- **Changed:** a cut grid is not stretched. Every column keeps the width it has in the full 12-column grid, and every row its height, so a seat looks the same size as in the editor. The live view keeps its fixed seat height (see commit 96462d4).
- **Changed:** a plan without a bench shows a short note ("This plan has no benches.") in place of the grid and the wall.
- **Where:** the bar's popup (class plan or a sitting's arrangement), the plan of a closed year, and the plan in a sitting's live view, which is also the attendance page's plan and the place where a sitting's arrangement is changed. In the live view students can still be dragged between seats. Only benches never move there, so the cut grid works the same way.
- **Unchanged:** the editable plan of an open year (`/exam/classes/:id/seating`) keeps the full 12 × 9 grid with its empty cells, because benches are placed there, also at the edge.
- **Unchanged:** the list of students without a seat beside the grid, the photos, the search in the popup, and how seats, benches and the wall are stored. The plan's data and the API stay the same.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `seating-plan`: a new requirement that every view where benches cannot be moved shows only the bounding box of the benches, and a note for a plan without benches.

## Impact

- `exam/client/seating.js` (`SeatingGrid.draw`, `benchElement`): works out the box of the benches when benches do not move, and places cells and benches relative to it. Nothing changes when benches move.
- `css/exam.css` (`.sl-exam-seating-room`, `.sl-exam-seating-grid`): a cut grid gets columns of the full grid's width, and the wall takes the grid's width.
- `i18n/en.json`, `i18n/de.json`: the note for a plan without benches.
- `test/exam.test.js`: a browser check that the popup of a plan whose benches stand in part of the room shows only those rows and columns, and the wall below them.
- No server, API or data changes.
