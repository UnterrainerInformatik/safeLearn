## Context

The calendar of `school-calendar` (archived 2026-12-18) stores time off as rows of `time_off`: a level, a range of dates or of periods on one date, a `kind` (`holiday`, `vacation`, `free`), a `code` for filled-in entries (the rule that made it, which also selects the default name) and a `label`.

- `fillYearHolidays` (`exam/classes.js:220`) collects the `code`s the school holds and inserts every computed entry whose code is missing. Clearing splits an entry with `subtract` (`exam/calendar.js`), and every piece keeps its code. So a block cleared in part is never completed.
- `setTimeOff` always pushes `{ kind: "free", code: null }`. `PATCH /time-off/:id` changes only the label. The MCP tool `set_time_off` has no kind.
- `holidaysOf` (`exam/holidays.js`) returns entries that never overlap: a single day inside a break is left out.
- A year carries `startsOn`, `summerStartsOn` and `endsOn`. The client already has the year in `this.year`.
- Undo of a mark (`withTimeOff`, `exam/undo.js`) snapshots the level's rows before and after, and refuses when the level changed in between.

## Goals / Non-Goals

**Goals:**
- "Fill in holidays" completes every computed day the school holds nothing on.
- An admin enters school-level time off of any of the three kinds, on the page and by MCP, and can change the kind of an entry later.
- The semester boundaries are visible in the year view and the week view.

**Non-Goals:**
- A fourth kind for school-autonomous days. They are school holidays by law (§2 (5) SchZG), and a name tells them apart. If a pattern of their own is wanted later, that is a migration-free change of the kind list.
- Kinds on a class or a course: a class's time off is "free" by nature (ski course, excursion).
- Merging touching entries after a rename or a change of kind: renaming does not merge today either. The next mark or clear on that level merges them.
- An Undo for filling in: it only adds, and anything it adds can be cleared again.

## Decisions

### D1: Filling in works by day, not by code

For each computed entry, in order of date, the days on which the school holds no time off, whole or in part, are entered as runs of consecutive days. Each run gets the computed entry's kind and code. Its label is the label of the school's remaining entries with that code, if they all agree; otherwise it gets none. Afterwards `mergeTouching` joins the runs with their remaining pieces, because they agree in kind, code and label. Everything goes into one transaction with `writeLevel`, which keeps the ids of unchanged rows.

"Holds no time off" covers every entry of the school, whatever its kind or code, including period entries: a day with `Sports day` in periods 1–4 is left alone. The admin's entries are never overwritten, and a day the admin marked "free" in place of a holiday stays free.

*Alternative considered:* keep filling in by code and also complete partly present blocks with the same code only. It is rejected because it would not know what to do with a day that another entry has since covered. Working by day answers that without a special case.

Day-wise also covers the old behaviour: a code that is wholly gone has all its days free, so it is entered whole.

### D2: `kind` is one more input of the one write

`setTimeOff(db, resolved, { …, kind })`: `kind` is optional and defaults to `free`. One of the three kinds is accepted on the school's level. On a class or a course, anything but `free` is refused with `exam.errors.calendar.kindBelowSchool`, and an unknown value with `exam.errors.calendar.kind`. A marked entry has `code: null`: it is the admin's own, and its default name is its kind's name, as for free today.

`PATCH /time-off/:id` takes `label` and/or `kind`. The kind follows the same rule as in `setTimeOff` and goes through a `setTimeOffKind` beside `renameTimeOff`, with the same access check. It keeps the code: a Christmas break switched to free still reads "Christmas break" until it is renamed.

MCP `set_time_off` gets `kind: z.enum(["holiday","vacation","free"]).optional()`, described as "only for the school's level". `docs-mcp.md` and the text of the `/ai` page follow.

### D3: The kind is chosen before marking, beside the switch

On the school's calendar, for an admin with marking on, a small segmented choice "Frei · Schulferien · Feiertag" (free / school holidays / public holiday) sits beside the switch. It always starts as free when the page opens; it is not remembered, so that a forgotten "school holidays" cannot leak into next week's work. Every `PUT /calendar` from the page sends it.

*Alternative considered:* choosing the kind in the name's popover after marking. It is rejected because each kind change would then be a second write after the mark. Undo of the mark would refuse ("changed in between"), and entering three autonomous days would mean three popovers. With the choice first, the mark carries its kind, and Undo works as it does today.

`offerName` today looks for the just-marked entry with `kind === "free"`. It looks for the page's chosen kind instead.

In the list below the calendar, each school entry gets a `<select>` of the three kinds for an admin in an open year. It is saved with `saveOnChange` like the name, and after saving the view redraws, which changes the pattern. Elsewhere the list shows the kind as text.

### D4: Semester boundaries are a mark on the day, not a kind of time off

The year view adds the class `is-semester-edge` and a `data-semester` (`start`, `summer`, `end`) to the three days, plus a note in the tooltip and the accessible name ("Beginn des Sommersemesters" and so on). The CSS draws a thick bar on the day's leading edge (for `end`, the trailing edge) in the text colour. The bar sits on top of the day's off-pattern and does not replace it, and it is not a colour alone. The legend gets one item. The week view puts the note under the date in the head of that weekday.

The boundaries come from the year the page already has, with no new field in the API.

## Risks / Trade-offs

- **Filling in after a deliberate clear now restores it.** An admin who cleared Whit Monday on purpose and presses "Fill in holidays" gets it back. Before this change the same happened for wholly cleared blocks, so nothing is new in kind. The button exists to restore. → Accepted; Undo on the cleared entry is still the way to take a single clear back.
- **A partial-day entry blocks a whole computed day.** That is intended (D1), but it means a conference in periods 5–8 on a holiday keeps the holiday from coming back. → The case is in the spec ("Filling in keeps what the admin entered").
- **Labels that disagree** (two pieces of the Christmas break with different names) leave the restored days unnamed, and so as a third entry. → Rare; the list shows it, and naming it merges nothing but is visible.

## Migration Plan

None: `time_off.kind` already allows the three kinds at every level. A class's `vacation` row cannot exist, because no path wrote one.

## Open Questions

None.
