## Why

A new course counts the winter semester 50 % and the summer semester 50 % in the year grade. Most courses should weigh the summer semester more, because it is where the year ends. Today every teacher has to change the share by hand on each new course. The default should be 40 % for the winter semester and 60 % for the summer semester. Each course can still change it.

Source: AI/open-proposals.md — entry "Default-Anteil des Wintersemesters an der Jahresnote: 40 % statt 50 %"

## What Changes

- **Changed:** a newly created course starts with a winter share of 40 %, so the summer semester counts 60 %. This applies to a course created from the bar's "new course" dialog and to one created through the API without a share.
- **Unchanged:** existing courses keep the share they have stored. No stored value is rewritten, because changing it would move year grades that teachers have already seen.
- **Unchanged:** copying a course at the year change (`copyCourse`) still takes the source course's share, including a source still at 50 %. The copy continues the course as its teacher set it up.
- **Unchanged:** the share stays editable per course on the course page (0–100 %, whole percent), and the year-proposal formula is the same.
- **Unchanged:** the database column's own `DEFAULT 50` stays. No code path inserts a course without a share, so a new migration would rebuild the `course` table for a value nothing reads (see design).

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `year-grade`: a new course starts at a winter share of 40 % instead of 50 %.

## Impact

- `exam/classes.js` (`createCourse`): the parameter default `winterShare = 50` becomes 40.
- `test/exam-gradebook.test.js`: the "new course starts at …" check expects 40. The year-grade fixtures that rely on the old default (`twoSemesters`, the override case) set 50 explicitly, so their arithmetic `(a + b) / 2` stays readable.
- `test/exam.test.js`: the year-view check ("combined by the winter share") sets the share to 50 before it asserts 0.82. The course was created without a share and now starts at 40.
- `exam/migrations/`: no new migration. `004-assessment-columns.sql` keeps `DEFAULT 50`. The migration test asserting that a pre-existing course gets 50 stays as it is.
- No API shape, client or i18n change. The course page already shows the stored share.
