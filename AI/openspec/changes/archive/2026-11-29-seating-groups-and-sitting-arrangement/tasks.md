## 0. Teacher's wall below the grid

- [x] 0.1 `exam/client/seating.js`: place row `y` at CSS grid row `height - y` for cells and benches (and in any hit-testing that maps a pointer to a cell), draw the front marker after the grid, and update the header comment (design D0).
- [x] 0.2 `i18n/de.json`/`en.json`: change `exam.seating.front` from „Vorne“/„Front“ to „Lehrer“/„Teacher“.
- [x] 0.3 `css/exam.css`: `.sl-exam-seating-front` gets a top border and a top margin instead of bottom ones. Update the section comment.
- [x] 0.4 Browser checks: row 0 is drawn at the bottom, the marker comes after the grid, and dragging a bench or student onto a cell still lands on that cell.

## 1. Storage

- [x] 1.1 Migration `exam/migrations/028-sitting-seating.sql`:
  - add `sitting_seating` and `sitting_seat` with the foreign keys and cascades of design D1, `UNIQUE (sitting_id, bench_id, side)` and an index on `username`;
  - add the closed-year triggers (year through sitting → test → course → class) with the `purge_in_progress` exception;
  - open the file with a comment explaining the tables.
- [x] 1.2 `exam/retention.js`: delete `sitting_seat` rows by student next to `seating_seat`.

## 2. Server: arrangement

- [x] 2.1 `exam/seating.js`: make the seat source of the plan read a parameter. `seatingPlan` keeps its behaviour. Add `sittingArrangement(db, sittingId, options)`, which answers `null` without a class plan, and otherwise the plan shape plus `sittingId` and `own` (D2).
- [x] 2.2 `exam/seating.js`: generalise place, swap and unseat over a seat store (class / sitting). In a sitting, copy the class's seats on the first move inside the same transaction, check that the bench belongs to the class's plan, and offer no bench operations (D3). Add `resetSittingArrangement`.
- [x] 2.3 `exam/routes-seating.js`: add the four sitting routes of D4 behind `seen(req, "sitting", …)` and `requireTeacher`, with photo versions only with `student-images`, and a closed year refused like the class's plan.
- [x] 2.4 `exam/live.js`: add `notifySeating(sittingId)`, which emits `{ type: "seating" }` to the sitting's pages only (not the student's stream). Call it after every sitting-arrangement write.

## 3. Server: suggestion

- [x] 3.1 `exam/tests.js`: add `suggestGroups(db, sittingId)` as in D5: offline only, two groups, class plan required; side 0 → A, side 1 → B for present seated participants; one transaction; `refreshMakeups` once; answer `{ a, b, kept, participants }`.
- [x] 3.2 `exam/routes-tests.js`: add `POST /api/sittings/:id/groups/suggest` behind `seen`. Notify `attendance` for every changed participant.

## 4. Client: grid and live view

- [x] 4.1 `exam/client/seating.js`: add `SeatingGrid` option `benches: false` (students draggable; no grip, no bench drag, no remove). `press()` ignores pointer downs on `button`/`input`/`label` (D6).
- [x] 4.2 `exam/client/live.js`:
  - `loadPlan` takes the sitting's arrangement; moves go to the sitting routes and the grid redraws from the answer, with an error line on refusal;
  - the grid is editable unless the year is closed;
  - the page reloads the arrangement on the `seating` event;
  - add the quiet hint line, and the "own seating" marker with its explanation and the "Back to the class's plan" `confirmButton` while `own`.
- [x] 4.3 `openSeatingPopup(classId, { sittingId })` shows the sitting's arrangement. Both sitting pages pass their sitting, and the bar stays on the class's plan (D8).

## 5. Client: offline attendance page

- [x] 5.1 `attendanceView` gets `modeSwitch` (same `localStorage` key) and the plan area. For a class without a plan, show the table only, with the button that offers to create one.
- [x] 5.2 Extract the presence checkbox and the A/B buttons from `attendanceRow` into one helper with the shared `save`. Add `decorateAttendanceSeat`, which puts the controls on the card and sets `data-present`/`data-group`. Non-participants are dimmed without controls. The side list shows unseated participants with the controls. Seats are sized with the `live` reserve (D7).
- [x] 5.3 Add the suggestion `confirmButton` with its `explained` tooltip in the action line, only with two groups and a class plan. Apply the answer's participants to rows and seats, and write the result line to the message.
- [x] 5.4 `css/exam.css`: style seat controls, the dimmed absent seat, the group A/B colours on seats as on rows, and the own-arrangement marker, in light and dark.

## 6. Texts

- [x] 6.1 `i18n/de.json` and `i18n/en.json` (same keys, BabelEdit format):
  - `exam.seating.sitting.*` (hint, own, ownExplain, reset, resetArmed);
  - `exam.offline.suggestGroups`, `suggestGroupsArmed`, `suggestGroupsExplain` and `suggestGroupsResult` with `{a}`/`{b}`/`{kept}`;
  - `exam.offline.explain.seat`;
  - new error keys, if any.

## 7. Tests

- [x] 7.1 `test/exam-seating.test.js` (API):
  - a sitting without a move follows the class's plan, including a swap made later in the class's plan;
  - the first move copies the seats and sets `own`; afterwards class changes do not reach the sitting, and sitting changes do not reach the class;
  - a bench moved in the class's plan moves in the sitting; a removed bench unseats in the sitting;
  - reset follows the class's plan again;
  - a make-up keeps its own arrangement;
  - bench routes do not exist for a sitting;
  - a student, and a teacher of another class, get 404;
  - a closed year refuses moves;
  - deleting the class's plan drops the sitting's own seats.
- [x] 7.2 `test/exam-seating.test.js` (API, suggestion):
  - left-hand seat (side 0) → A and right-hand seat (side 1) → B;
  - alone on the right seat → B;
  - absent and unseated participants keep their group and count as `kept`;
  - the sitting's own seats are used, not the class's;
  - refused for a single group, an online sitting or a class without a plan;
  - during the window a moved student is served handout B next;
  - the factor A:B counts the new group.
- [x] 7.3 Browser checks (`test/exam.test.js`):
  - the attendance page switches to the plan;
  - marking absent on a seat dims it and updates the table;
  - B on a seat recolours it and survives a reload;
  - a click on a control does not move the student;
  - the suggestion needs two clicks and shows the result line;
  - dragging a student in a sitting leaves the class's plan unchanged and shows the own marker;
  - the live view of an online sitting shows a student moved for the sitting;
  - the popup from a sitting's page highlights the sitting seat.
- [x] 7.4 Run the affected checks, then update `test/coverage-map.json` and `AI/architecture.md` (component map: sitting arrangement, suggestion route).
