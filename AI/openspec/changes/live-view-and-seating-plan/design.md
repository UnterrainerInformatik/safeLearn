## Context

The live view is computed entirely on the client (`exam/client/live.js`) from the snapshot and the stream. Per participant it already holds what the change needs:

- the focus log: `focusCount`, `focusMs`, `away` and `at`;
- the heartbeat categories: `hiddenCount/Ms`, `outCount/Ms` and `slowCount/Ms`;
- `startedAt` and `submittedAt`.

`recordBeat` (`exam/attempts.js`) puts each heartbeat span into exactly one category, in this order: away, hidden, out, slow, normal. So the four times never overlap, and their sum is at most the elapsed time, up to rounding at the edges.

Today:
- `focusFigures` computes `share = 1 − awayMs / elapsed`;
- `orderKey` sums the four times;
- `sort` orders by status rank, then by `orderKey` descending, then by the server's name order;
- `flagRow` sets `data-flag="warn"` and puts the signs into `tr.title`;
- the only tooltips are the focus cell's "Net in focus" and the full browser string.

## Goals / Non-Goals

**Goals:**
- The bar and percentage show the clean share across all four categories.
- The order within a status follows that share, lowest first.
- Every header, legend entry and figure explains itself on mouse-over, in both languages.

**Non-Goals:**
- Any database change. The only server change is the grade in the snapshot (D5).
- A grade the teacher later overrides in the gradebook: the live view shows the attempt's own grade.
- Tooltips on touch devices beyond what `title` gives. The full browser string keeps its **i** button for tablets.
- Printing the seating plan, and A/B groups of offline sittings following the plan: both stay possible later, but are not in this change.
- Benches turned sideways or other bench sizes: a bench is always 2 × 1.

## Decisions

### D1 — Clean share on the client, from figures already sent

`cleanFigures(participant)` replaces `focusFigures`:
- `awayMs` is computed as before, including the running absence since `at`;
- `suspectMs = awayMs + hiddenMs + outMs + slowMs`;
- `share = clamp(1 − suspectMs / elapsed, 0, 1)`, with `elapsed` from `startedAt` to `submittedAt` or the server's now.

The clamp absorbs the rounding of the heartbeat spans. The running absence keeps the bar falling while a student is away, as today. The three heartbeat categories move only with each beat, which is fine: that is as fast as they are known. An attempt with `fullscreen_unavailable` has no `outMs` by the server's rule, so it loses no share for that. It keeps its finding.

Rejected alternative: compute the share on the server and send it. That would mean a snapshot and stream change for a value the client already derives, and the running absence would still need the client.

### D2 — Order by share, lowest first

`orderKey` returns the clean share, or `Infinity` for not started. Not-started participants all have the same key, so the server's name order decides among them. `sort` compares `a.rank − b.rank || a.key − b.key || name order`. This is ascending, where today's time order is descending. Equal shares, typically 100 % for everyone clean, fall back to name order. The 10 s resort interval and the hold while the mouse is on a button or a note is focused stay as they are.

### D3 — Tooltips via `title`, keys per figure

Mouse-over uses the native `title` attribute, as the bound browser already does. It works without any library and is read by screen readers as the accessible description. Each explanation is its own i18n key under `exam.live.explain.*`:

- headers: `student`, `status`, `timeLeft`, `clean`, `suspicious`, `tickRate`, `boundBrowser`, `otherBrowsers`, `note`;
- figures: `share`, `focusLog`, `tampered`, `hidden`, `out`, `unavailable`, `silent`, `tickShare`, `tickDown`;
- legend: `legendSubmitted`, `legendSuspicious`.

The keys go into `de.json` and `en.json` with the same keys (BabelEdit). A figure's tooltip gets the general explanation. Where useful it is followed by the concrete figure, e.g. the clean cell: "Clean 70.6 %: 6 min 12 s of 8 min 47 s without a sign. …". The sign spans in the suspicious cell each get their own `title`.

The header label "In focus" becomes "Clean" / "Unauffällig" (`columnClean`). The old key `columnInFocus` is removed. `inFocusShare` (the meter's `aria-label`) becomes `cleanShare`, and `netInFocus` becomes `cleanOf`.

An element with an explanation gets the class `sl-exam-explained`: `cursor: help` and a dotted underline on headers and legend entries. The figures get only `cursor: help`, so the cells do not get noisy.

### D4 — The row loses its tooltip

`flagRow` keeps `data-flag="warn"` and drops `tr.title`. A row tooltip would show wherever a cell has none, and repeats what the sign tooltips now say per sign. The legend's amber entry explains the stripe.

### D5 — The grade comes from the server, for teachers only

The points are fixed on submission (`finalize` stores `score`), and the grade follows from them and the grading scale exactly as `resultView` computes it for the student. `participantFrom` therefore adds `score`, `questionCount` and `grade` for a submitted participant, and `null` for the others. It reads the scale once per snapshot and passes it in. The stream's `change` event already sends the participant through `liveParticipant`, so a submission brings its grade without a new event. The view for the class strips the three keys, as `withoutNoteOnScreen` already strips the note: the keys are removed, not left empty.

The client shows the grade in its own column "Grade" ("Note") after "Status", with `score / questionCount` (one decimal at most, `format`) in the tooltip. Rejected alternative: computing the grade on the client from the scale. That would mean sending the scale and duplicating `gradeFor`, and the client would have to know the points anyway.

### D6 — "Right now" from the last beat's category, sent with the 5-second beats

`recordBeat` already stores the category of the latest span as `beat_hidden`, `beat_out` and `beat_slow`, at most one of them 1. It emits `suspicious` only when a new stretch begins, never when one ends. So the current state has to travel with something regular. `liveSilence`, which the stream sends every 5 seconds as `beats` for writing attempts, adds `now: { username: { hidden, out, slow } }`. `participantFrom` adds `nowHidden`, `nowOut` and `nowSlow` (false unless writing), so snapshots and polling carry them too. Away needs nothing new: `participant.away` already follows the `away`/`back` events at once.

The client sets `tr.dataset.now = "1"` while `away || nowHidden || nowOut || nowSlow` and the status is writing, and removes it otherwise. It recomputes this on every participant change and every `beats` message. The CSS gives `tr[data-now="1"]` the module's `bad` tint (`--sl-exam-tone-bad-bg`, the stripe stays as it is) and no animation. A writing row has no tone of its own, so nothing collides. The legend gets a red entry. The screen view renders no participant table, so it has no rows to tint.

Rejected alternative: emitting an event when a stretch ends. That adds a stream event type for what the existing 5-second message already covers within the beat's own resolution.

### D7 — Seating plan storage

Migration `027-seating-plan.sql`:
- `seating_plan (class_id PRIMARY KEY REFERENCES class ON DELETE CASCADE, created_at)`. A row means the class has a plan.
- `seating_bench (id INTEGER PRIMARY KEY, class_id REFERENCES seating_plan ON DELETE CASCADE, x INTEGER CHECK (x BETWEEN 0 AND 10), y INTEGER CHECK (y BETWEEN 0 AND 8))`. `x` is the bench's left cell, so a bench covers `x` and `x + 1`.
- `seating_seat (class_id, username, bench_id REFERENCES seating_bench ON DELETE CASCADE, side INTEGER CHECK (side IN (0, 1)), PRIMARY KEY (class_id, username), UNIQUE (bench_id, side))`.

The tables get closed-year triggers on insert, update and delete, in the pattern of `016-result-notes.sql`. The plan is part of the year's record of a class, unlike `class_teacher`. Overlap (`|x₁ − x₂| < 2` on the same `y`) cannot be expressed as a constraint and is checked in `exam/seating.js` inside the transaction. A seat row of a student whose roster entry has `left_at` set is ignored on read, and deleted when another student takes that seat.

### D8 — One operation per move, the server answers the whole plan

The API lives under `/classes/:id/seating` and goes through `seen(req, "class", …)` (`visibleRecord` with `classScope`), the class scope of `class-bound-teachers`:
- `GET`: the plan or `null`;
- `POST`: create with the default layout;
- `DELETE`;
- `POST …/benches {x, y}` to add, `PUT …/benches/:id {x, y}` to move, `DELETE …/benches/:id`;
- `PUT …/seats/:username {benchId, side}` to place or swap, `DELETE …/seats/:username` to unseat.

Each operation runs in one transaction and answers the whole plan: benches, seats, and the roster students without a seat, with names and (with `student-images`) photo versions. The client redraws from that answer, so two teachers editing at once never see a torn state. Their moves are serialised by the database, and the later one wins. Rejected alternative: a single "save the whole plan" PUT. It would lose a colleague's concurrent move, and Gerald asked for every move to be saved on its own.

The default layout puts rows at `y = 0, 2, 4, 6` and benches at `x = 1, 3, 5, 7, 9`, which centres the 10 cells in 12. The front of the room is drawn above row 0 ("Front" / "Vorne").

### D9 — Drag and drop with pointer events

`exam/client/seating.js` uses pointer events, not the HTML5 drag API, so it works the same with mouse, pen and touch (tablet in the classroom). The `tree-drag.js` helper is for trees and does not fit a grid. A drag shows the bench or person card under the pointer and the target cell or seat highlighted. On drop the client sends the one operation. If the server refuses or fails, it redraws the plan as the server holds it and shows the reason. The person card is `personLabel`. In photo mode it is the card with photo 134 × 200, scaled to the seat.

The photo switch and the live view's list/plan switch are kept in `localStorage` (`sl-exam-seating-photos`, `sl-exam-live-mode`).

### D10 — Popup and live seats reuse the live view's figures

The popup is a `<dialog>` element (`showModal`, Esc and backdrop click close it), so it needs no new framework. It renders the plan read-only with the same component as the editor. The search splits at whitespace and matches with `matchesPerson` (`exam/client/classes.js`), which `teacher-search-and-class-switch` introduced for teachers. It is reused, not copied. The bar's button appears whenever the bar's context has a class (`exam/bar.js`). The live view's button uses the sitting's course class.

In the live view, the plan mode renders the same seat component with a per-participant decoration fed by the functions the list uses: `cleanFigures`, the level colours, `flagNow`, the amber flag and the grade. The list rows and the seats are updated from the same participant change and the same `beats` message. Participants not on the plan go into the side list.

## Risks / Trade-offs

- [Teachers who learned "In focus" read a lower bar for the same student] → The header tooltip and the renamed column say what changed. The docs paragraph is updated.
- [A writing student's share jumps when a beat brings a new out/hidden/slow span] → Accepted. The span is real time already elapsed, and the jump is at most one beat interval.
- [`title` tooltips appear only after a delay and not on touch] → Accepted for a teacher's desktop view. Tablets keep the **i** for the browser string.
- [Red lags up to one heartbeat plus 5 s for hidden/out/slow] → Accepted by Gerald ("so fast as it is possible now"). Away is immediate.
- [The change is large for one apply] → Gerald chose one apply. The tasks are ordered so that the live-view part stands on its own before the seating plan begins.
- [Two teachers drag at the same moment] → Serialised per operation. The later move wins, and both see the server's state after their own move.
- [German "Note" (grade) next to "Lehrer-Notiz" (note)] → The headers differ clearly, and the tooltip explains the grade column.
- [The existing browser checks assert `tr.title` and the old order] → They are rewritten in this change (tasks 4.x). The order scenarios use attempts of equal elapsed time so that share order and time order agree where the spec says so.
