## Context

The lesson log stores entries in `plan_entry` (one row per entry, `course_id`, `date`, `period`, `position`, `path` or `text`, `item_id`, `continued`, `forecast_entry_id`, `task_role` for task bricks) and the held mark of a lesson in `plan_held` (`course_id`, `date`, `period`, `username`, `marked_at`; migration 045, with the closed-year triggers). Everything that moves the plan works on *slots*: `exam/plan.js` defines `isSlot = !cancelled && !held`, `exam/plan-moves.js` rotates, pushes and pulls the contents (lists of entry ids) of a sequence of slots, and `exam/plan.js` writes the answer back in one transaction. The forecast's open lessons, the unprepared warning, the fill choice, "Back to the forecast" and "Not finished" (`continueEntry`, `nextTaughtBy`) each ask `lesson.held`. Undo snapshots `plan_entry` and `plan_held` (`exam/undo.js` `planRows`). The client (`exam/client/plan.js`) has its own `isSlot`, shows "✓ Held" on the cell, offers "Mark as held" in the lesson's menu and "Not finished" in the entry's. The MCP tools (`exam/mcp-tools/planning.js`) read `held` per lesson and write it per lesson.

## Goals / Non-Goals

**Goals:**

- Held is a property of a page or text entry; a lesson has no held state.
- Moves of lessons and weeks, pushes, pulls and "Back to the forecast" leave held entries where they are and move everything else, through every lesson that takes place.
- "Reached up to …" records how far the class got (`up to` on the entry, `from` on the continuation) and holds the entry when its lesson is not in the future.
- Existing held lessons carry over without loss of what was entered.

**Non-Goals:**

- Locking held entries against changes by hand (Gerald: "fixed" means only "does not move along").
- Showing held to students.
- A held mark on task bricks, sittings or forecast entries.
- Keeping a lesson-level held mark for lessons without entries.

## Decisions

### D1 — Held lives on `plan_entry`, `plan_held` goes

Migration `051-held-entries.sql` adds to `plan_entry`: `held_by TEXT` (username, NULL = not held), `held_at TEXT`, `reached_to TEXT` and `continued_from TEXT` (each NULL or 1–100 characters, checked). It sets `held_by`/`held_at` from `plan_held` on every row of the same course, date and period whose `task_role` is NULL, then drops `plan_held` and its triggers. The closed-year triggers of `plan_entry` already guard the new columns. The copy must not trip the closed-year update trigger on rows of closed years: as 049 did for `plan_entry`, the migration drops the three `plan_entry_closed_year_*` triggers, updates, and re-creates them unchanged.

*Alternative:* keep `plan_held` keyed by entry id. Rejected: one more table, two writes per entry move, and the entry row already travels with every move.

*Why columns, not the note:* text entries have no note, and Gerald's "Notiz bis: Kapitel 4" must not overwrite a note the teacher wrote; separate fields also let MCP and the students' page show them structurally.

### D2 — A slot is a lesson that takes place; its content is its non-held entries

`isSlot(lesson) = !lesson.cancelled` on server and client. The content handed to `plan-moves.js` per slot is the ids of its entries that are not held (task bricks included — they are never held). `plan-moves.js` stays pure and unchanged in its arithmetic. When the answer is written back, a lesson's new order is `[...its held entries in their current order, ...its new content]`. A cancelled lesson keeps its special case: pushed from, it gives its non-held entries on.

Pull-back is offered and accepted when the lesson holds no non-held entry. The fill choice and the "first empty lesson" become "takes place and holds no entry". "Back to the forecast" deletes non-held material entries (task bricks stay, as now) from the lesson on, in every lesson that takes place.

*Alternative:* treat a lesson with any held entry as not a slot (today's semantics, per entry). Rejected: the entries that were not reached would stay stuck in the past lesson, which is exactly what Gerald wants to stop.

### D3 — Held entries stand first only when moves write a lesson

Marking an entry as held does not reorder its lesson. Only a move that writes a lesson's content puts its held entries first, followed by what arrives; reordering by hand stays free. A continuation from "Reached up to …" is inserted after the target lesson's held entries and before its others (normally the target lies in the future and has none).

### D4 — "Reached up to …" is one undoable change

`POST /courses/:id/plan/entries/:entry/continue` takes an optional `{ text }` (1–100 characters after trimming, empty = none). Inside `withPlanChange`: insert the continuation (`continued = 1`, `continued_from = text`) into `nextTaughtBy(lesson)` — which no longer skips held lessons —, set the entry's `reached_to = text`, and, when the entry's lesson date ≤ today (Vienna), `held_by`/`held_at`. Undo restores the snapshot. Refused for task bricks and cancelled lessons as today; refused with `noNextLesson` when there is no target. The client shows a small in-page dialog (no browser `prompt`, `exam-ui-conventions`) with the text field, confirm and cancel.

### D5 — Held per entry, and the lesson's "all held"

- `PUT /courses/:id/plan/entries/:entry/held` `{ held }` — refuses task bricks (`exam.errors.plan.heldTask`), cancelled lessons and lessons after today when setting; clearing is always allowed. Saved as made, without Undo (as today's lesson mark).
- `PUT /courses/:id/plan/held` `{ date, period }` stays as the lesson's "Mark all as held": it sets `held_by`/`held_at` on every non-held page or text entry of the lesson, with today's rules. Taking it back is per entry; the lesson's menu offers "Mark all as held" only while a page or text entry of it is not held.
- An entry dragged or moved by keyboard into a lesson dated after today loses `held_by`/`held_at` in the same write (spec: dragged into the future it is no longer held). Moves of lessons never carry held entries, so this only concerns single-entry moves.

### D6 — Editing "up to" / "from" on the brick

The entry update route (`PATCH …/entries/:entry`, today note/text) accepts `reachedTo` and `continuedFrom` (string or null). The brick shows `up to: …` / `from: …` as lines under the note; in the teacher's view, when set, they are fields that save as they change, revealed with the note field when the brick is worked on (`planning-bricks`). There is no way to add them by hand when they were never set — they come from "Reached up to …" or MCP — which keeps the brick as quiet as today.

### D7 — Students and the read model

The read model per entry gains `held` (boolean), `reachedTo`, `continuedFrom`; per lesson `held` goes. The students' view gets `reachedTo` and `continuedFrom` but not `held` (stripped server-side, not just hidden), so the ✓ cannot appear there.

### D8 — MCP

`get_lesson_log`: per lesson no `held`; per page/text entry `held`, `continued`, `reachedTo`, `continuedFrom` (the last two only when set). `set_lesson_log`: per lesson `held` removed from the schema; per entry `held`, `continued`, `reachedTo`, `continuedFrom` optional. Refusals: held entry in a future or cancelled lesson, held/text on a task brick, texts over 100 characters. Held entries written through MCP record the calling teacher and the time. Breaking for clients that send lesson-level `held`: zod rejects the unknown key with a message that names the per-entry field, so an LLM corrects itself. Tool descriptions and `docs-mcp.md` change with it; the "open lesson" sentence of the course tool drops "not held".

### D9 — Smaller places

- `exam/undo.js` `planRows` drops `held`; `withPlanChange` deletes and restores only `plan_entry`.
- `exam/classes.js` year-bounds counting drops the `plan_held` query; held entries are counted as entries already. The `exam-record-maintenance` spec still says "an entry or held mark of a lesson log"; that stays true in substance (a held mark lives on an entry now) and is left as it is.
- i18n (`de`/`en`, BabelEdit format): `markHeld`/`notHeld` move to the entry menu, new `markAllHeld`, `reachedUpTo`, `reachedUpToHint`, `upTo` ("up to: {text}" / „bis: {text}“), `continuedFrom` ("from: {text}" / „weiter ab: {text}“), `heldTask` error; `notFinished` and `continuedNotice` go or are reworded; the back-to-forecast confirmation speaks of entries not held.
- `AI/ui-review/shots/planning.mjs` marks entries instead of lessons.

## Risks / Trade-offs

- **Empty held lessons lose their mark.** A lesson that was marked held without entries keeps nothing. They are rare (held was used to record what happened, which needs entries); for a past lesson nothing observable changes, since the forecast and the warning only look from today on. → Accepted; the migration logs how many such marks it dropped.
- **Moves into a past lesson.** A past lesson with held entries now receives pushed entries after them. That is the point of the change, but a push started far in the past may fill past lessons with planned entries the teacher did not expect. → Undo covers it; the past looks already show the lessons as past.
- **MCP clients with cached schemas** sending lesson-level `held` get a refusal until they reread the tool list. → Clear error message; the instance's own skills read the schema per session.
- **Order rule (D3) surprises.** A teacher who put a held test after a planned lecture sees the test move to the front on the next push. → Acceptable: held entries are what happened, so they come first; noted in the docs.

## Migration Plan

1. Migration 051 runs on start (add columns, copy `plan_held`, drop it). Rollback is a restore of the database backup; there is no down migration, as for every migration of the module.
2. Deploy safeLearn, then merge into secureLectures as usual. The existing held lessons on htl.dev become held entries on the first start.
