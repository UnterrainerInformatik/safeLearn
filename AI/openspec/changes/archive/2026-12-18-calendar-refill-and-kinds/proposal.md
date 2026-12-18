## Why

Two gaps in the school calendar showed up in its first use. First, filling in the holidays again only restores a holiday block whose every piece is gone. A block that was cleared in part, for example one day or one week of it, keeps its remaining pieces. The block then counts as present, and its cleared days never come back unless every filled-in entry of the year is deleted first. Second, marking always makes time off of the kind free. So an admin cannot enter a school-autonomous day as school holidays, the kind it is. The year view also does not show where the winter semester ends and the summer semester begins, although teachers plan by semester.

## What Changes

- Filling in the holidays restores every day of a computed holiday block that the school is not off on, wholly or in part. This now includes the cleared days of a block that is still partly present. A restored day takes the kind and the name of its block's remaining pieces, so it joins them as one entry. Days the school holds any other entry on are left as they are.
- Marking time off on the school's level takes a kind: free, which stays the default, school holidays or public holiday. On the school's calendar, a choice beside the marking switch sets the kind every click marks with; it starts as free. In the list below the calendar, each entry of the school has a kind field that saves as it changes. `PUT /calendar`, `PATCH /time-off/:id` and the MCP tool `set_time_off` accept `kind`. A kind other than free is refused on a class or a course.
- The year view marks the semester boundaries: the first day of the school year, the first day of the summer semester and the last day of the school year. Each carries a mark that does not rely on colour alone, and its tooltip and accessible name. The legend names the mark, and the week view names the semester start in the head of its day.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `school-calendar`: filling in again restores days of partly cleared blocks; marking takes a kind on the school's level, and an entry's kind can be changed; the year view and the week view mark the semester boundaries.

## Impact

- `exam/classes.js` (`fillYearHolidays`): fills in by day instead of by code.
- `exam/calendar.js` (`setTimeOff`, `renameTimeOff` or a sibling for the kind): takes `kind`, refused below the school.
- `exam/routes-calendar.js`: `kind` on `PUT /calendar` and `PATCH /time-off/:id`.
- `exam/client/calendar.js`: the kind choice after marking and in the list, the semester marks, the legend; CSS for the marks.
- `exam/mcp-tools/school-year.js` (`set_time_off`), `docs-mcp.md`, MCP page text.
- i18n (`de`, `en`): the kind field and the semester marks.
- Tests: `test/exam-calendar.test.js`, `test/mcp-tools.test.js`, the calendar group of `test/exam.test.js`.
- No migration: `time_off.kind` already holds the three kinds.
