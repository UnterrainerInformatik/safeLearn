## Context

See proposal.md for the motivation. This design stands on `curriculum-and-lesson-plan` (referred to as "the plan change" and by its decisions, "plan D2"):

- A plan's entries are stored on a date and a period (`plan_entry`, plan D2); a lesson is what `datedLessons` computes. `planOf` is the one read model, `studentPlan` its whitelisted projection (plan D3). Moves are intents computed by the pure `exam/plan-moves.js` over a sequence of slots (plan D4). Undo restores a set of rows (plan D5). `nextLessonOf` answers a teacher's next lesson (plan D8).
- The forecast file this replaces (`4-WMC-forcast/forcast.md`, read 2026-12-18) is a class's table without a class: rows by week with the dates of one class, the three columns of that class, `TEST 1`/`TEST 2` and buffer rows as text. Several cells hold the same page over consecutive lessons ("… (EXE) - Teil 1", "Teil 2", "Teil 3").
- The parallel classes have the same weekly lessons in different orders and with different teachers (4BHIF: `0WMC`, `1POSEVS`, `1WMC`; 4IHIF: `0WMC`, `1WMC`, `1POSEVS`); 5CHIF has two.
- Decided with Gerald on 2026-12-18: the forecast has no columns, because no course needs content tied to a particular weekly lesson now (a room or lab would be the reason; the split by teachers' strengths was postponed, and theory and practice are not told apart). Deriving a forecast is an LLM's work over MCP — it has to weigh lesson length, presentation length and the pace of earlier years — so the server generates nothing. A lesson with only forecast entries is unprepared.

## Goals / Non-Goals

**Goals:**

- A course never stores the forecast: no copy to keep in step, and switching it off leaves nothing behind.
- The forecast's position is derived from the plan alone, so every way a plan changes — a push, a drag, a cancelled lesson, an entry typed by hand, a write over MCP — moves the forecast along without a second bookkeeping.
- The forecast page is the plan page over other data, not a second editor.

**Non-Goals:**

- An exact reconstruction of "which forecast lesson was meant for which date". The forecast answers "what comes next", in order.
- Matching text entries by their wording.
- Notifications outside the pages.

## Decisions

### D1: A forecast is a row of lessons per semester, hung on the curriculum

| table | columns |
|---|---|
| `forecast_lesson` | `id`, `curriculum_id` (cascade), `semester` (1 or 2), `position` |
| `forecast_entry` | `id`, `lesson_id` (cascade), `position`, `path`, `text`, `item_id` (`ON DELETE SET NULL` to `curriculum_item`) |

`curriculum.forecast_per_week` (1–10, default 3), `course.forecast` (0 or 1, default 0, not copied by `copyCourse`), `plan_entry.forecast_entry_id` (no foreign key - found while applying: `ON DELETE SET NULL` would update `plan_entry` rows of closed years when a forecast is replaced, which the closed-year triggers refuse, so a forecast once taken over in a closed year could never be replaced again; as with `curriculum_id` and `item_id` in 045, a dangling id is harmless, `takeOver` and the coverage only compare it to live forecast entries). No closed-year triggers on the forecast tables: like the curriculum, a forecast has no path to a school year. `course.forecast` and `plan_entry` are covered by the triggers they already have.

One forecast per curriculum: a second one would need a choice per course and a name, for a case nobody has. A curriculum for a slower class can be a second curriculum.

*Alternative considered:* a grid with named columns and an assignment of forecast columns to a course's weekly lessons. It models "theory here, lab there", which Gerald does not need now. A row of lessons maps onto any timetable — two lessons a week or three, in any order — without configuration. If rooms ever matter, a column name per forecast lesson and an assignment per course can be added on top of this row.

### D2: Coverage is counted per page, and "reached" is the last covered lesson

`exam/forecast.js` `layForecast(forecast, plan, today)` is pure and takes one semester at a time:

1. Count the plan's entries per `path`, over the whole plan. Walk the forecast in order; the *k*-th occurrence of a page is covered when the plan holds at least *k* entries of it. A text is covered when a plan entry carries its `forecast_entry_id`.
2. `reached` = the position of the last forecast lesson with a covered entry, 0 without one.
3. The open lessons of the semester (today or later, takes place, not held, no plan entry, no overlapping sitting) in order of date and period take the forecast lessons `reached + 1`, `reached + 2`, … one each, empty ones included.
4. What is left over is counted as "does not fit" when it holds entries.

Counting per page, not "the page appears somewhere", is what makes "First REST Service 1 (EXE)" in three consecutive forecast lessons work: after the class has had it once, the second and third are still to come. Using the last covered lesson, not the first uncovered one, is what keeps a skipped topic from blocking the forecast forever, and guarantees that nothing before a taught page is shown as upcoming.

*Alternative considered:* a stored offset per course ("the class is 2 lessons behind") that push and pull adjust. It reads naturally as the deviation, but it is a second state that every operation must maintain — a drag, a hand-typed entry, a write over MCP, a cancelled lesson all change the truth without passing through push — and a push in the future would shift the forecast before it too. Derived state cannot drift.

*Alternative considered:* showing the forecast only after the last planned lesson. A single entry planned far ahead ("Outlook on the summer semester" in February) would then hide the forecast for every week before it.

Known consequence: an entry planned far ahead with a page from late in the forecast raises `reached` at once, and the lessons between show the forecast from there. Taking the page out, or planning by taking over in order, avoids it; the deviation line makes the jump visible ("12 lessons ahead").

The deviation is `took place before today − reached` for the current semester; lessons that took place come from `datedLessons` (not cancelled, date before today).

### D3: Ghost entries live in the read model only

`planOf` gains, for a course with `forecast = 1` and a curriculum with forecast lessons, `forecast` on each open lesson (`[{ forecastEntryId, path | text, note }]`), and `deviation: { semester, reached, tookPlace, unfit }`. They are a field beside `entries`, never inside it, so that every consumer that counts or moves entries (the moves, the ticks, the references, the warning) stays ignorant of them. `studentPlan` copies `forecast` through its page resolution and drops `deviation`.

The forecast is read once per plan reading (two small tables per curriculum). The same caveat as plan D3 applies to caching; a write to `forecast_*` joins the invalidating writes if a cache is added.

### D4: Taking over and going back are plan writes

- `takeOver(db, courseId, { date, period, upTo })`: recomputes the layout on the server, then inserts the forecast entries of the lesson — or of every open lesson up to it — as `plan_entry` rows with `forecast_entry_id` and `item_id`. Recomputing on the server means a stale page takes over what the lesson shows now, not what it showed when the page loaded; the answer carries the changed lessons.
- Editing a ghost's note sends `takeOver` for the lesson and then the note change for the new entry; the client chains the two.
- `backToForecast(db, courseId, { date, period })`: deletes the plan's entries in lessons from that one on that are not held; week notes and held marks stay. Confirmed on the client with the count the server answers to a dry run (`?count=1`), then run.

Both go through `withPlanChange` (plan D5), so Undo and its refusal come for free.

### D5: The forecast page reuses the grid and the moves

`<exam-plan>` takes its rows and columns from an adapter. For a forecast the adapter presents each semester's lessons in rows of `forecast_per_week` cells, numbered; there are no dates, no cancelled or held cells, no Info column, no sittings. The curriculum panel, the chosen lesson, filling, the entry editor and dragging are the same code.

`plan-moves.js` already works over a sequence of slots; a forecast semester is such a sequence in which every lesson is a slot. Two differences are handled in `exam/forecast.js`, not in the moves: a push appends a lesson at the end instead of merging into the last one, and a pull removes the last lesson. The intents are `PUT /exam/api/curricula/:id/forecast/move` and `…/shift`, mirroring the plan's.

`set_forecast` and the editor write through the same functions; Undo is `withForecastChange` over the curriculum's forecast rows.

### D6: Unprepared is one predicate

`unprepared(lesson)` in `exam/plan.js`: takes place, not held, no overlapping sitting, and (`entries` empty, or an entry is dead). It answers `null` or a reason: `nothing`, `forecast-only` (no entries but `forecast` present), `dead-page`. The seven-day window is applied by the callers. `nextLessonOf` carries `warning` when its lesson starts within seven days; `exam/home.js` gets `lessonsAhead(db, { username, scope, at })`, which calls `planOf` per course in which the teacher has lessons, for the window only (`from`, `to`), and flattens to a list by start time.

The start page thus reads as many plans as the teacher has courses with lessons (six for Gerald), each for one week. If that shows in the page's load time, the section loads after the rest of the page.

### D7: MCP and the skill

`get_forecast` and `set_forecast` in `exam/mcp-tools/planning.js`; `update_course` gains `forecast`; `get_lesson_plan` carries `forecast` per lesson and `deviation`. The server instructions say that a forecast is written only after the teacher has seen it, and that `set_forecast` replaces both semesters.

`skills/generate-forecast/SKILL.md` (core, as it uses what the server serves): read the curriculum (`get_curriculum`); ask which earlier courses show the pace and read their plans (`get_lesson_plan`, held lessons and their entries; closed years are readable); read the length of a period from the course's lessons; estimate what a page takes (a presentation by its slide count from `read_file`, an exercise by the lessons it took before); lay the semester out in lessons with tests and buffers; show the teacher the result as a table; write it with `set_forecast` after agreement. Where the instance states conventions (`get_conventions`), they win.

### D8: References

`exam/references.js`: the place `curriculum` (plan D10) also reads `forecast_entry.path`, so a moved page is listed once per curriculum with the number of items and forecast entries together, and one correction repairs both.

## Risks / Trade-offs

- [The layout surprises: the forecast "jumps" after an entry is planned out of order] → The deviation line says where the class stands against the forecast; D2 names the case; taking over in order never triggers it.
- [Text entries of the forecast (`Test 1`, `Buffer`) are only covered by taking over] → A text before a covered page is passed anyway, because `reached` is the last covered lesson; only a trailing text can linger, and it lingers in a lesson of its own where it harms nothing.
- [A page the class repeats on purpose counts as two occurrences] → It covers one more forecast occurrence of that page only, which exists only if the forecast repeats it too.
- [Students read a forecast that will not hold] → It is marked as forecast with an explaining line; that it is approximate is the point ("roughly what comes").
- [The start page gets slower] → D6: one plan reading per course for one week; load the section after the page if needed.
- [Two changes extend specs that the plan change creates] → This change is applied only after `curriculum-and-lesson-plan` is archived; the deltas are ADDED requirements only, so they do not depend on the wording of the plan change's requirements.

## Migration Plan

1. Precondition: `curriculum-and-lesson-plan` applied, archived and deployed.
2. Migration 046 only adds tables and columns with defaults; every course starts with the forecast off and every curriculum without one.
3. Deploy safeLearn, merge into secureLectures as usual.
4. In secureLectures (not a task of this change): derive the forecasts for `WMC 4` and `WMC 5` with the skill, or transfer `forcast.md` with `set_forecast`; switch the forecast on per course; retire `4-WMC-forcast` and `5-WMC-forcast` and repoint links.
5. Rollback: revert the code; the tables and columns stay and are ignored.

## Open Questions

- How the skill estimates the length of a presentation best (slide count, word count, or last year's lessons for the same page) is left to writing the skill; the server's contract — `set_forecast` — does not depend on it.
