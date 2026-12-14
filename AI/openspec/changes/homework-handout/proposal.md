## Why

A homework is only a gradebook column today: a name, a due date, optionally points and, in a bound course, a Classroom 50 assignment whose accept link the student finds on `/exam/my`. The assignment text itself, often written with the `generate-homework` skill as a corpus Markdown file, has no place in the module. The teacher has to free the file by its own directive and paste the accept link into it by hand. Offline tests and projects already have handouts with `REPO_LINK`, `CLASS` and dates filled in by the module. A homework should get the same.

Gerald decided on 2026-12-14:
- **From a date, then kept.** A homework's handout reaches the students from a date the teacher sets (empty means at once). It stays readable after the due date, until the school year is closed.
- **Platform optional.** A homework with a handout appears on `/exam/my` also without a submission platform. The accept link is added only when the homework has an assignment.

## What Changes

- **One handout per homework.** A homework column can name one corpus Markdown file as its handout. It is chosen in the column's dialog with the same picker, search and "already readable by the class" warning as an offline test's or a project's handout. There are no groups.
- **Visible from.** A homework with a handout carries a date "visible from", which defaults to the day the handout was chosen. From that day, every student on the course's roster who has not left is served the handout as a page of the module, rendered as a student, exactly as a project's handout is. This holds until the school year is closed, also after the due date. Before that date nobody but the course's teachers sees it.
- **Variables.** The handout knows the same `%%var NAME%%` variables as the other handouts:
  - The module fills `CLASS` (the course's class), `DATE` (the visible-from date) and `DUE_DATE` (the column's date, following every change).
  - `REPO_LINK` is the accept link while the homework has an assignment, and otherwise a value the teacher can set.
  - Every other name is set by the teacher in the dialog.
  - While a variable has no value, the handout is served to no student, and the dialog names the missing variables in red.
- **Teacher's views.** The dialog offers a preview, a print, and a solution page with its print for a handout with a `#variant-private` or `#optional` block, as the project page does.
- **A file that no longer resolves.** Its path is shown in red, and the handout is served to nobody until it resolves again.
- **Attachments.** An attachment the served handout references in a part the student is shown is served to that student while the handout is.
- **`/exam/my`.**
  - The homework section lists every homework of the student's courses that is visible and not yet due: its course, name and due date, a link to its handout if it has one, and its accept link if it has an assignment.
  - A homework with neither a handout nor an assignment is still never listed. One with only an assignment is listed as today.
  - Homework past its due date whose handout is visible moves to a list of earlier homework below the section, collapsed, newest first.
- **Deleting** a homework removes its handout record and values. The file in the corpus stays.
- **MCP.**
  - `create_column` and `update_column` accept a homework's `handout` (corpus path or none), `visibleFrom` and `variables`.
  - Reading the gradebook returns each homework's handout, visible-from date, variables with missing ones marked, and whether the path resolves.

## Capabilities

### New Capabilities

- `homework-handout`: a homework's handout. Choosing it, visible-from, serving to the course's students, variables, the teacher's preview, print and solution, attachments, and deleting.

### Modified Capabilities

- `exam-navigation`: the homework section of `/exam/my` lists homework with a visible handout also without an assignment, links the handout, and keeps past homework with a handout in a collapsed list.
- `submission-platform`: `REPO_LINK` is also filled in a homework's handout, and the accept link also reaches a student through a homework's served handout.
- `mcp-gradebook-tools`: creating and changing a homework column carries its handout, visible-from date and variables, and reading a column returns them.

## Impact

- **Database**: a migration adds `homework_handout` (`assessment_id` PK → `assessment` ON DELETE CASCADE, `path`, `visible_from`) and `homework_variable` (`assessment_id`, `name`, `value`), both covered by the closed-year triggers.
- **Server**:
  - A new `exam/homework.js`: reading, setting, variables, `servableHomeworkHandout`, `visibleHomeworkOf`.
  - Routes for the dialog, previews, prints and the student's handout page.
  - `exam/handout.js`'s attachment gate learns homework paths.
  - `openHomeworkOf` in `exam/submissions.js` is replaced by a list that also covers homework without an assignment.
- **Client**: the handout section in the homework column's dialog (`exam/client/gradebook.js`, reusing `handout-picker.js`), and the homework section on `/exam/my`.
- **i18n**: keys under `exam.homework.handout.*` in `i18n/de.json` and `i18n/en.json` (BabelEdit format).
- **MCP**: `exam/mcp-tools/gradebook.js` (`create_column`, `update_column`, `get_gradebook`), `docs-mcp.md`, and `/ai`.
- **Tests**: unit and route tests for serving, visible-from, variables, the attachment gate and `/exam/my`, plus a browser check with a demo course.
