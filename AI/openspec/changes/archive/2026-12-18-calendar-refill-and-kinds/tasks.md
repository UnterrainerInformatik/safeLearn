## 1. Filling in by day

- [x] 1.1 `exam/classes.js` `fillYearHolidays`: for each computed entry, the runs of days on which the school holds no time off (whole or in part, any kind) become entries with the computed kind and code, and with the label of the school's remaining entries of that code when they agree (D1). Then `mergeTouching` and `writeLevel` run in one transaction, so `createYear` and `fillHolidays` share it unchanged
- [x] 1.2 Unit checks in `test/exam-calendar.test.js`: the scenarios "Filling in a block cleared in part", "Filling in keeps what the admin entered" and "Filling in a complete year"; the existing "Filling in again" still holds; a day the admin marked free inside a break stays free; restored days with disagreeing labels stay unnamed

## 2. Kind on marking and on the entry

- [x] 2.1 `exam/calendar.js` `setTimeOff`: optional `kind`, default `free`; all three on the school's level, only `free` below (`exam.errors.calendar.kindBelowSchool`), unknown values refused (`exam.errors.calendar.kind`); `code: null` for a marked entry (D2)
- [x] 2.2 `exam/calendar.js`: `setTimeOffKind(db, id, kind)` beside `renameTimeOff`, under the same rule and closed-year check; it keeps the code
- [x] 2.3 `exam/routes-calendar.js`: `PUT /calendar` passes `kind`; `PATCH /time-off/:id` takes `label` and/or `kind` (at least one), answers the entry
- [x] 2.4 i18n `de`/`en`: the two error keys, the label of the kind choice
- [x] 2.5 Checks: the scenarios "A school-autonomous day as school holidays", "Changing the kind afterwards" and "Kind below the school", for marking and for `PATCH`; Undo after marking with a kind brings back what was there before, kinds included; a teacher who is not an admin is refused on the school's level as before

## 3. MCP

- [x] 3.1 `exam/mcp-tools/school-year.js` `set_time_off`: `kind` (`holiday`, `vacation`, `free`), optional, described as for the school's level only
- [x] 3.2 `docs-mcp.md` and the text of the `/ai` page (`middlewares/mcp/ai-page.js`) name the new argument
- [x] 3.3 `test/mcp-tools.test.js`: a school day marked as `vacation` by an admin; `vacation` on a class refused

## 4. Calendar page

- [x] 4.1 `exam/client/calendar.js`: on the school's calendar, for an admin with marking on, a segmented choice of the three kinds beside the switch, always free on opening; every `PUT` sends it; `offerName` finds the just-marked entry by the chosen kind (D3)
- [x] 4.2 The entry list: for an admin on the school's calendar of an open year, a kind `<select>` per entry saved with `saveOnChange`, with the view redrawn after saving; elsewhere the kind shown as text
- [x] 4.3 Semester marks (D4): `is-semester-edge` and `data-semester` on the first day, the first day of the summer semester and the last day; the note in tooltip and accessible name; CSS bar on the day's edge above the off pattern; one legend item; the note in the week view's head of that day
- [x] 4.4 i18n `de`/`en`: the three boundary names, the legend item, the kind choice's label
- [x] 4.5 Browser checks in the calendar group of `test/exam.test.js`: "Marking with a kind" with Undo, "The kind starts as free", "No kind below the school", "Changing the kind in the list", "Semester boundaries", "A boundary on a day off" and "Semester boundary in the week view"
- [x] 4.6 Layout: the year view still fits 1440 × 900 with the choice beside the switch; measure it headless in Firefox too

## 5. Wrap-up

- [x] 5.1 `AI/architecture.md`: filling in by day, the kind on the school's level, the semester marks
- [x] 5.2 Run the unit checks and the calendar group; ask Gerald before the full `npm test`
