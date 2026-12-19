## 1. Data

- [x] 1.1 Migration `051-held-entries.sql`: `plan_entry.held_by`, `held_at`, `reached_to`, `continued_from` (texts NULL or 1–100 characters); copy every `plan_held` mark onto the page/text entries (`task_role IS NULL`) of its course, date and period; drop `plan_held` and its triggers; drop and re-create the `plan_entry_closed_year_*` triggers around the copy as 049 did; log the number of held marks without entries that were dropped (D1)
- [x] 1.2 Migration test: a held lesson with two pages and a task brick → two held pages (same user and time), brick not held; an empty held lesson → no mark; a closed year's rows migrate without the trigger firing

## 2. Server model and moves

- [x] 2.1 `exam/plan.js` read model: entry `held`, `reachedTo`, `continuedFrom`; lesson `held` removed; `isSlot = !cancelled` (D2, D7)
- [x] 2.2 Moves (drag lesson/week, push, pull): a slot's content handed to `plan-moves.js` is its non-held entries; writing back puts held entries first in their order, then the new content; cancelled lesson pushed from gives its non-held entries on; pull back refused while the lesson holds a non-held entry; update the header comment of `plan-moves.js` (D2, D3)
- [x] 2.3 Single-entry move (drag, keyboard) into a lesson after today clears `held_by`/`held_at` (D5)
- [x] 2.4 Fill choice, open lessons of the forecast, unprepared warning, `continuableLessons`/`nextTaughtBy`: drop every `held` test of a lesson; held entries count as entries (D2)
- [x] 2.5 "Back to the forecast from here": offered on every lesson that takes place; removes non-held material entries from there on; the count excludes held entries (D2)
- [x] 2.6 `setEntryHeld` (`PUT …/plan/entries/:entry/held`): refuses task bricks, cancelled lessons and lessons after today when setting; clearing always; `PUT …/plan/held` becomes "mark all page/text entries of the lesson as held" with the same date rules (D5)
- [x] 2.7 "Reached up to …": `continueEntry` takes an optional text (trimmed, 1–100, empty = none), inserts the continuation after the target's held entries with `continued_from`, sets `reached_to`, holds the entry when its date ≤ today (Vienna), all inside `withPlanChange` (D4)
- [x] 2.8 Entry PATCH accepts `reachedTo`/`continuedFrom` (string or null, ≤ 100), refused on task bricks (D6)
- [x] 2.9 `exam/undo.js` `planRows`/`withPlanChange` without `plan_held`; `exam/classes.js` year-bounds counting without `plan_held` (D9)
- [x] 2.10 Students' payload: `reachedTo`/`continuedFrom` kept, `held` stripped (D7)
- [x] 2.11 Unit tests in `test/exam-plan.test.js` for the spec scenarios: entry held/refused in future/task brick; mark all; reached up to with and without text, today and planned ahead, before the holidays, Undo; a held lesson stays (drag), the class got only halfway (push), pulling back behind a held entry, pull refused with a non-held entry; dragged into the future loses held; back to forecast keeps held; forecast does not show in today's lesson with a held entry; unprepared rule; students get no `held`; adapt the existing held-lesson tests

## 3. Client

- [x] 3.1 `exam/client/plan.js`: `isSlot` without held; lesson menu "Mark all as held" (only ≤ today with a non-held page/text entry), push/pull/back-to-forecast offered on every lesson that takes place; cell's "✓ Held" and `is-held` removed; accessible name without held (D2, D5)
- [x] 3.2 Entry menu: "Mark as held" / "Not held" (≤ today, not on task bricks); "Reached up to …" replaces "Not finished" with an in-page dialog (optional text, confirm, cancel; no browser dialog), Undo notice (D4, D5)
- [x] 3.3 Brick: ✓ for a held entry with its name for assistive technology; `up to: …` / `from: …` lines, editable like the note when set, read-only in read-only and students' views (D6, D7)
- [x] 3.4 i18n `de`/`en` (BabelEdit format): entry-level held labels, `markAllHeld`, `reachedUpTo` and its dialog texts, `upTo` („bis: {text}“), `continuedFrom` („weiter ab: {text}“), `heldTask` and text-length errors, back-to-forecast confirmation in terms of entries not held; remove the unused lesson-held and "Not finished" keys (D9)
- [x] 3.5 Browser checks of the planning group: mark an entry held and see ✓ after reload, push leaves it and moves the rest, reached up to with `Kapitel 4` shows both texts, students' page shows the texts and no ✓; adapt checks that used the lesson's held mark

## 4. MCP

- [x] 4.1 `exam/mcp-tools/planning.js`: `get_lesson_log` per entry `held`, `continued`, `reachedTo`, `continuedFrom`, no lesson `held`; `set_lesson_log` schema per entry `held`/`continued`/`reachedTo`/`continuedFrom`, lesson `held` removed with a message pointing to the entry field; refusals for held in future/cancelled lessons and on task bricks, text lengths; course tool's open-lesson sentence without "not held" (D8)
- [x] 4.2 MCP tests: write held entries before today, refuse a held entry next week (all or nothing, named), read back held/texts, refuse lesson-level `held`

## 5. Docs and seed

- [x] 5.1 `docs-mcp.md`, `docs-exam-module.md`, `AI/architecture.md`: held per entry, "Reached up to …", the order rule for held entries
- [x] 5.2 `AI/ui-review/shots/planning.mjs`: mark entries instead of lessons as held, one "Reached up to" pair
- [x] 5.3 Run the unit tests and the planning browser group; ask Gerald before the full `npm test`
