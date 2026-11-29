## Context

- The class's seating plan (`seating-plan`) is stored in `seating_plan`, `seating_bench` and `seating_seat` (migration 027). A bench has its left cell `x` and its row `y`. A seat has `side` 0 or 1, and side 0 is the left-hand cell on screen. The client draws "Vorne" above the grid, and the migration's comment calls `y` 0 the front. Gerald reads the plan the other way round: the **bottom edge is the teacher's wall**, the first row is the bottom row (2026-11-29). The drawing has to turn so that row 0 is at the bottom.
- `exam/seating.js` runs each operation in one transaction and answers the whole plan. Seats of students who left are ignored on read. `exam/client/seating.js` has `SeatingGrid`, which is read-only or editable, with `decorate`, `side` and `onMove`, plus the popup and the editor page.
- An offline sitting's presence and group live in `sitting_participant.present` and `.handout_group`, and are set by `setAttendance` (`exam/tests.js`) through `PUT /api/sittings/:id/participants/:username`. The route calls `notify(sittingId, "attendance", username)`, which reaches the sitting's pages and the student's stream of open tests.
- `exam/client/live.js` draws both teacher pages of a sitting. An online sitting gets the table plus the list/plan switch (`modeSwitch`, `loadPlan`, `decorateSeat`). An offline sitting gets `attendanceView`/`attendanceRow`, with no plan.

## Goals / Non-Goals

**Goals:**
- One arrangement per sitting that costs nothing until it is used, follows the class's plan until then, and never writes to the class's plan.
- The suggestion runs on the server in one transaction, with the same effects as the per-row group change.
- Reuse `SeatingGrid` and the live view's switch for the offline page. No second grid component.

**Non-Goals:**
- No moving, adding or removing benches per sitting. The room's furniture is the class's plan.
- No "copy the sitting's arrangement into the class's plan". The teacher drags in the class's plan if the change should last.
- No groups for online tests. No other suggestion rules: by row, alternating, random.
- No migration of the existing plans. They are placeholders (D0).

## Decisions

### D0 The teacher's wall is below the grid

The stored meaning stays: `y` 0 is the row at the teacher's wall, as `027-seating-plan.sql` and `exam/seating.js` already say. Only the drawing turns:
- `SeatingGrid` places row `y` at CSS grid row `height - y`, for both cells and benches, so row 0 is at the bottom;
- the marker `.sl-exam-seating-front` is drawn after the grid, with its border on top, and its text becomes „Lehrer“/„Teacher“ (`exam.seating.front`);
- `defaultRows` [0, 2, 4, 6] and `firstFree` (from `y` 0 up, left to right) stay, and now start at the teacher's wall on screen as well;
- side 0 stays the left-hand cell. Seen from the wall below, that is the teacher's left.

Gerald confirmed on 2026-11-29 that the existing plans are placeholders. That they now appear mirrored front to back is accepted, and nothing is migrated.

Alternative considered: keep the drawing and redefine `y` 8 as the front, with new defaults. Rejected: it changes the meaning of stored data and every "from the front" in the code, only to protect placeholder plans.

### D1 Storage: copy-on-write seats per sitting, benches shared

Migration `028-sitting-seating.sql` adds two tables:

- `sitting_seating (sitting_id PK → sitting ON DELETE CASCADE, class_id → seating_plan(class_id) ON DELETE CASCADE, created_at)`: a row means the sitting has its own seats.
- `sitting_seat (sitting_id → sitting_seating ON DELETE CASCADE, username → student, bench_id → seating_bench ON DELETE CASCADE, side 0|1, PK (sitting_id, username), UNIQUE (sitting_id, bench_id, side))`, with an index on `username` for the retention purge.

Both tables get the closed-year triggers of 010, with the year taken through `sitting_id` (sitting → test → course → class). The purge exception is the same as in 027.

Why this shape:
- The benches are shared, so a bench moved in the class's plan moves in every sitting with its students.
- A removed bench cascades the sitting's seats on it away, so its students show as unseated.
- Deleting the class's plan cascades `sitting_seating` away. A plan created again later starts every sitting from the class's seats, not from an empty copy.

Alternatives considered:
- A full snapshot with its own benches. Rejected: a bench fixed in the class's plan would stay wrong in a copied sitting.
- Storing only the differences from the class's seats. Rejected: a swap or an unseat makes the differences depend on the class's later changes, and reading becomes guesswork.

### D2 Reading the arrangement

`sittingArrangement(db, sittingId, options)` resolves the sitting's class through its course. It answers `null` when the class has no plan. Otherwise it builds the same shape as `seatingPlan`: benches, seats, `unseated`, `photos`, `yearClosed`. It adds `sittingId` and `own: true|false`. The seats come from `sitting_seat` when there is a `sitting_seating` row, and from `seating_seat` otherwise. The read of `seatingPlan` is split so the seat source is a parameter. The rule "left or off-roster students are ignored, and their seat is free" applies to both sources unchanged.

### D3 Moves in a sitting

The place/swap/unseat logic in `seating.js` is generalised over a seat store with two implementations: the class's `seating_seat`, and a sitting's `sitting_seat`. Each operation in a sitting runs in one transaction:
1. If the sitting has no `sitting_seating` row, insert one and copy every current class seat of attending students into `sitting_seat`.
2. Apply the operation with the same checks as in the class's plan: the bench must belong to the class's plan, and the student must be attending.

Two teachers moving at once are serialised by the database, as in the class's plan. Bench operations have no sitting route at all.

`resetSittingArrangement` deletes the `sitting_seating` row, which cascades the seats away.

### D4 Routes and updates

In `exam/routes-seating.js`, behind `seen(req, "sitting", …)` and `requireTeacher`, so a student or a teacher who does not see the sitting gets a 404:

- `GET /api/sittings/:id/seating` reads the arrangement, or `null`.
- `PUT /api/sittings/:id/seating/seats/:username` with `{ benchId, side }` places a student or swaps two.
- `DELETE /api/sittings/:id/seating/seats/:username` unseats a student.
- `DELETE /api/sittings/:id/seating` goes back to the class's plan.

Each route answers the whole arrangement. Photo versions are added only with `student-images`, as for the class's plan.

After each write, the server emits `sitting:<id>` `{ type: "seating" }` to the sitting's pages only, like `notifyNote`. It does not reach the student's stream. An open live view or attendance page then reloads the arrangement, so two teachers in the room see the same seats.

### D5 The suggestion

`POST /api/sittings/:id/groups/suggest` → `suggestGroups(db, sittingId)` in `exam/tests.js`, in one transaction:

- The sitting must be offline (`onlineNoAttendance` otherwise). The test must have two groups (`noHandoutB` otherwise). The class must have a plan (`seating.noPlan` otherwise).
- Read the arrangement (D2). For every participant with `present = 1` and a seat: side 0 → `A`, side 1 → `B`. Side 0 is the left-hand cell on screen. With the teacher's wall below the grid (D0), that is the teacher's left.
- Update `handout_group` for each participant whose group changes, then call `refreshMakeups` once.
- Answer `{ a, b, kept, participants }`. `a` and `b` count the seated present participants by their resulting group. `kept` counts the absent participants and those without a seat. `participants` is the changed rows, in the shape `setAttendance` answers.

The route calls `notify(sittingId, "attendance", username)` for each changed participant, so the student side switches handouts exactly as with a single change.

Why the server and not N client PUTs: one transaction, one make-up refresh, and no half-applied state if the network drops.


### D6 Client: one grid, a students-only mode

`SeatingGrid` gets the option `benches: false`. In that mode students can be dragged and dropped exactly as in the editor (`onMove` with `seat` and `unseat` operations), but there is no bench grip, no bench drag and no remove button. `press()` ignores a pointer down inside a `button`, `input` or `label`, so the controls on a card never start a drag. This matters for the attendance controls (D7) and costs nothing in the editor.

The live view's `loadPlan` loads `/sittings/:id/seating` instead of `/classes/:id/seating`. It creates the grid with `editable: !yearClosed, benches: false` and sends moves to the sitting routes. Its `decorateSeat` stays as it is. It reloads on the `seating` event.

Above the grid, a quiet line explains moving: "Moving a student here changes the seats for this sitting only." While `own` is true, a marker reads "Own seating for this sitting", with an explanation, next to a `confirmButton` "Back to the class's plan".

### D7 Client: the offline attendance page on the plan

`attendanceView` gets the same `modeSwitch` as the online view, under the same `localStorage` key, so a teacher's choice holds across both kinds of sitting.

`decorateAttendanceSeat(card, person)` fills the card's figures with:
- the presence checkbox;
- when there are two groups, the A/B buttons;
- `data-present` and `data-group` on the card, for the dimming and the group colour.

These are the row's controls, built by one shared helper from `attendanceRow`, with the same `save`. Both the row and the seat redraw from `this.participants`. Cards are sized with the live-mode reserve (`live: true`), so toggling a control never changes a seat's size.

The suggestion button is a `confirmButton` with an `explained` tooltip. It sits in the action line above the table and the plan. It is shown only with two groups and a class plan. Its result goes into the page's message line (`role="status"`).

### D8 Popup

`openSeatingPopup(classId, { sittingId })` loads the sitting's arrangement when it is given a sitting. Both sitting pages pass it. The bar keeps the class's plan. The link to the editable plan always goes to the class's plan.

### D9 Texts

New keys go in `i18n/de.json` and `i18n/en.json`, in BabelEdit format with the same keys in both:

- `exam.seating.sitting.*` for the hint line, the own marker and its explanation, and reset with its armed text.
- `exam.offline.suggestGroups`, `…Armed`, `…Explain` and `…Result` (with `{a}`, `{b}`, `{kept}`).
- `exam.offline.explain.seat` for what the dimming and the colour mean.

German examples:
- Button: „Gruppen nach Sitzplan vorschlagen“.
- Explanation: „Vom Lehrer aus gesehen, also von der Wand unter dem Plan: der linke Platz einer Bank bekommt Gruppe A, der rechte Gruppe B. Abwesende und Schüler ohne Platz behalten ihre Gruppe. Jede Gruppe lässt sich danach einzeln ändern.“

## Risks / Trade-offs

- [Existing plans appear mirrored front to back] → They are placeholders (Gerald, 2026-11-29). Each can be fixed by dragging.
- [The class's plan changes during a test, for example a teacher moves a bench] → It moves with its students in the sitting too (D1), which matches the room. A removed bench unseats its students in the sitting, and they show in the side list.
- [The copy on the first move takes the class's seats at that moment, and a later change in the class's plan does not reach the sitting] → This is intended and specified. "Back to the class's plan" is the way to pick the class's plan up again.
- [Controls inside draggable cards] → `press()` skips interactive elements (D6). A browser check covers a click on A/B and on the checkbox that must not move the student.
- [Closed-year triggers through a four-table join] → They follow the same pattern as the existing `sitting_participant` triggers in 010.

## Migration Plan

Migration 028 only adds tables and triggers. Every existing sitting starts without its own seats, so it follows its class's plan. Rollback: the app ignores the tables, and they can stay in the database.
