Source: AI/open-proposals.md — **Gehalten pro Eintrag statt pro Stunde, „gekommen bis / weiter ab“**

## Why

"Held" is today a mark of a whole **lesson** in the lesson log (`plan_held`): a held lesson is passed over by push, pull and dragging, so whatever stood in it but was not reached stays stuck in the past, and a teacher who only got halfway through an entry has nothing better than "Not finished", which records neither how far the class got nor where to go on. What actually happened is a property of each **entry** — a test was written, a presentation got up to chapter 4 — and that is what should stay fixed while everything else keeps moving.

Gerald asked for this on 2026-12-19 and decided: "fixed" only means the entry does not move along with pushes, pulls and lesson drags (by hand it stays fully changeable, the past included, also to record lessons for colleagues who enter nothing); "Reached up to …" replaces "Not finished"; students see no held mark, but they do see "up to" / "from".

## What Changes

- **Held is a mark of an entry.** Every page or text entry of a lesson that takes place, on a date not after today, can be marked as held and unmarked, from its own menu; the lesson's menu offers to mark all its entries as held at once. A held entry shows a ✓ on its brick. Task bricks are never held.
- **Held entries stay, the rest moves.** Push, pull, dragging a lesson or a week, and "Back to the forecast from here" move or remove only the entries that are not held; held entries keep their lesson and their order, and entries that arrive land after them. Every lesson that takes place takes part in these moves again — there are no held lessons to pass over any more. By hand a held entry stays fully changeable: note, removal, dragging it elsewhere.
- **"Reached up to …" replaces "Not finished".** An entry's menu offers "Reached up to …" with an optional text (e.g. `Chapter 4`). It adds the continuation of the entry to the next lesson its teacher teaches, as today, now carrying "from: Chapter 4"; the entry itself gets "up to: Chapter 4" and, when its lesson is not after today, is marked as held. Both texts are shown on the bricks and can be changed there.
- **Students** see no held mark (everything past counts as having happened, the looks of `planning-bricks`), but they see "up to" and "from" on the bricks.
- **Forecast and warnings follow.** A lesson is open for the forecast and counted as unprepared by its entries alone; "was not held" disappears from those rules because a held entry is an entry.
- **MCP.** `get_lesson_log` answers `held`, `reachedTo` and `continuedFrom` per entry instead of `held` per lesson; `set_lesson_log` takes them per entry. **BREAKING** for MCP clients: the lesson-level `held` of both tools goes.
- **Existing data.** Every entry (not task brick) of a lesson marked as held today becomes held, with who marked it and when; the lesson marks themselves go. A held lesson without entries loses its mark: there is nothing left to carry it.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `lesson-plan`: held moves from the lesson to the entry; moves, shifts, filling and the chosen lesson treat every lesson that takes place alike and leave held entries in place; "Not finished" becomes "Reached up to …" with the "up to" / "from" texts; the cell, the past looks and the students' page show held per entry (students: not at all).
- `lesson-forecast`: open lessons, "Back to the forecast from here" and the unprepared warning no longer ask whether a lesson was held; "Back to the forecast" keeps held entries.
- `lesson-log-tasks`: no held lessons left to place a brick in; a task brick cannot be marked as held and is not offered "Reached up to …".
- `mcp-planning-tools`: reading and writing a plan carry held, "up to" and "from" per entry, no longer held per lesson.

## Impact

- **Database:** a migration adds the held mark (who, when), `reached_to` and `continued_from` to `plan_entry`, carries `plan_held` over and drops it.
- **Server:** `exam/plan.js` (model, slots, `setHeld`, `continueEntry`, `setLessonLog`, back-to-forecast, fill choice, open/unprepared rules), `exam/plan-moves.js` (a slot's content is its entries that are not held), `exam/forecast.js` where it reads held lessons, `exam/undo.js` (no `plan_held` in the snapshot), `exam/classes.js` (year-bounds counting), `exam/routes-plan.js` (held route per entry, lesson's "all held", "Reached up to" with text).
- **Client:** `exam/client/plan.js` (entry and lesson menus, ✓ on the brick, the "Reached up to" dialog, the two texts in the brick's fields, students' view), i18n `de`/`en`.
- **MCP:** `exam/mcp-tools/planning.js` schemas and descriptions; `docs-mcp.md`, `docs-exam-module.md`, `AI/architecture.md`.
- **Tests:** `test/exam-plan.test.js` and the planning checks; the UI-review seed `AI/ui-review/shots/planning.mjs`.
