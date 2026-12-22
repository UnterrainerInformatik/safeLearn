## Context

See proposal.md for the motivation. What exists:

- `handout-named-bricks` (archived 2026-12-20) gave homework and project columns `assessment.name_from_handout` and `followHandout(db, assessmentId)` in `exam/handout-title.js`, called after every write of a handout path. `handoutTitleOf` knows the kinds `homework` and `project`.
- An offline test holds its handouts on `test.handout_a` / `test.handout_b` and always has a column (`test.assessment_id`, kind `test` or `shorttest`), created with it in `insertTest`. `test.name` (at most 80 characters) and `assessment.name` (at most 100) are two stored names: `updateOfflineTest` writes both, the column dialog (`updateColumn`) writes only the column's.
- The form `offlineTestForm` in `exam/client/tests.js` posts `name`, `durationMinutes`, `gradebookKind` to `POST /courses/:id/offline-tests`; `createOfflineTest` already accepts `handoutA`/`handoutB`. `pickHandout(courseId)` answers a corpus path.

## Goals / Non-Goals

**Goals:**
- One rule for all handout-named things: an offline test follows exactly as a project does.
- No new column, no migration.

**Non-Goals:**
- Choosing handout B in the creation form: it stays on the test's page.
- Online tests and tests on paper from the pool: they have no handout and keep a required name.
- Making the column's dialog rename the test, or the reverse, beyond what happens today.

## Decisions

**D1 - The flag is the column's `name_from_handout`.** An offline test always has its column, so the existing flag says whether the test's name follows; `test` gets no column of its own. Alternative: `test.name_from_handout` - a second flag that could disagree with the column's. The test read answers `nameFromHandout` from the column; the column read answers it for a column with a `test_id` that is not on paper, in addition to homework and project.

**D2 - `followHandout` learns the offline test.** `handoutTitleOf` answers, for a column that belongs to an offline test, `projectHandoutTitle([handout_a, handout_b])` - the shared-leading-words rule, which for one handout is the page's name. `followHandout` then writes `assessment.name` as before and, for such a column, `test.name` with the title cut to 80 characters (both names get the same 80-character cut, so they cannot differ). It is called after every write of a test's handout path: `createOfflineTest`, `updateOfflineTest`, and `correctHandout` in `exam/references.js` (its `kind !== "test"` guard goes, with the test's column id).

**D3 - Empty name means "follow", as in `createColumn`/`updateColumn`.**
- `createOfflineTest`: name empty or left out, `handoutA` given, no `questionIds` → insert with the title as the name, set the flag. Name empty and no handout, or with questions → the refusal `exam.errors.tests.nameOrHandout` (new; the paper case keeps `exam.errors.tests.name`).
- `updateOfflineTest`: `name` left out → unchanged; a name → flag 0; empty → flag 1 and follow, refused when the test has no handout after this same call or is on paper.
- `updateColumn` for an offline test's column: a name given clears the flag (it writes only the column's name, as today); an empty name there keeps today's behaviour (named by the date) - following is switched back on in Rename, where the test's name lives.
- `copyTest`: the copy's flag is 1 when the source follows and the copy keeps the name, as `copyProject` does.

**D4 - The form.** Below the name field: a line with "Choose handout…" (`pickHandout(courseId)`), then the chosen path as `code` with "Change" and "Remove", using the existing `exam.offline.changeHandout` / `removeHandout` words. With a path chosen, `name.required` is off and its placeholder is the title; the hint under the field says that an empty name follows the handout. The placeholder's title comes from the client: `parsePageName` of the file's base name - check whether `material-names.js` is already served to the exam client (the picker's kind tags read the same names); if not, the picker's file entry already carries the label to reuse. The server stays the one that decides the stored name. The post sends `handoutA` and leaves `name` out when empty.

**D5 - Rename.** The popover's field loses `required` when the test has a handout and is not on paper; with `nameFromHandout` it opens empty with the name as placeholder (as the column dialog does for homework), and an empty save sends `name: ""`.

**D6 - MCP.** `create_test`: `name` becomes optional in the schema; the description says an offline test with `handoutA` and no name follows the handout. `update_test`: empty `name` follows. `get_test`/`list_tests` answers carry `nameFromHandout` for offline tests.

## Risks / Trade-offs

- [Two tests of a course on the same handout get the same name] → names are not unique today either; the list shows date and handout path beside the name. A make-up is a sitting of the same test, not a second test.
- [A following rename reaches the submission platform's assignment of the column] → it is renamed like a hand rename, matched by its marker, as for homework (`handout-named-bricks`); covered by a unit test on the rename path.
- [`test.name` and the column's name can already differ after a rename in the column's dialog] → unchanged; such a rename clears the flag, so a following name never overwrites it.

## Implementation notes

- **D3, column dialog:** `updateColumn` clears the flag only when the name sent differs from the stored one. The dialog posts its name field with every save, so a weight changed on a following test's column would otherwise stop the test following.
- **D3, the paper case:** an empty name with `questionIds` is refused with `exam.errors.tests.name` (a handout is no way out there); neither a name nor a handout with `exam.errors.tests.nameOrHandout`.
- **D4, the placeholder's title:** `material-names.js` is not served to the exam client. `pickerName` (`exam/handout.js`) answers `title` beside `label`, and `pickHandout(courseId, { detail: true })` resolves to `{ path, title }`. The form's refusal for "neither" is the name field's custom validity (`exam.offline.nameOrHandout`), shown as the field's message; the server refuses the same call.
- **Task 3.3:** the column now carries `nameFromHandout` for an offline test, so the column dialog needed one line to keep showing the stored name there (`emptyName` only for homework and projects).
- **Task 4.1:** the browser checks live in `test/exam.test.js` (group "offline tests and their handouts"); `test/exam-offline.test.js` is the unit file.
- The page's `change` retitles the head whenever the answered name differs, so a handout chosen on the page renames it without a reload.
