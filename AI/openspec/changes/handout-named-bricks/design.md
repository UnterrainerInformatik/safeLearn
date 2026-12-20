## Context

A homework or project is an `assessment` row with `name` (required text; `columnName` in `exam/gradebook.js` already falls back to the ISO date for an empty name). The handout lives elsewhere: `homework_handout.path` (one per homework), `project_handout` rows by `position` (group 1..10). The lesson log's task bricks (`exam/plan.js`: `tasksOfCourse`, `entryView`, the unplaced list, `studentPlan`) carry `name`, `dueDate`, `handoutDay` (teacher only) and `href`; the client draws them with `taskWords` (`exam/client/held-controls.js`) and the next-lesson lines with `plannedIn` (`exam/client/classes.js`). Page names are parsed by `pageNameOf` (material-names): `(01) CDI 1 (EXE)` → name `CDI 1`, kind `EXE`.

`assessment.name` is read by the gradebook, the students' grade view, the submission platform (`assignmentName`, matched by marker, so a rename already propagates), MCP and the bricks. Keeping it the single stored name avoids touching all of those.

## Goals / Non-Goals

**Goals:**
- An empty name of a homework or project follows the handout and is kept in `assessment.name`, so every reader sees it without change.
- Due brick says when it was handed out; both bricks show a differing handout title; hovering/focusing one highlights the other.

**Non-Goals:**
- No change for tests, short tests, presentations, participation, project `+`/`−` columns.
- No automatic renaming of existing columns.
- No navigation (scrolling) to a counterpart outside the shown weeks.

## Decisions

### D1 Stored name plus a flag

Migration `052-name-from-handout.sql`: `ALTER TABLE assessment ADD COLUMN name_from_handout INTEGER NOT NULL DEFAULT 0`. Existing rows stay 0 (typed). `createColumn`/`updateColumn` for kind `homework`/`project`: an empty or missing name sets the flag to 1 and the name to `handoutTitle(db, row) ?? date` (create: date, no handout yet); a non-empty name sets the flag to 0. `updateColumn` with `name` left out (`undefined`) keeps both. Other kinds never set the flag.

*Alternative:* `name` nullable and computed on read — rejected, every reader of `assessment.name` would have to compute it.

### D2 One helper for the title, one for following

`exam/handout-title.js`:
- `homeworkHandoutTitle(path)` → `pageNameOf(path).name`.
- `projectHandoutTitle(paths)` → names of all paths by `pageNameOf`; with two or more, the longest common prefix of whole words (split on whitespace), with trailing separators (`-`, `–`, `—`, `:`, `/`, `_`, `,`) and whitespace trimmed; empty result or a single path → first path's name. Null for no paths.
- `followHandout(db, assessmentId)`: when the flag is 1 and a title exists, `UPDATE assessment SET name = ?` (cut to 100 characters, the column limit). No title (handout removed): name stays (spec: keeps its last title).

Called at the end of `setHomeworkHandout`, `setProjectHandouts` and every other writer of `project_handout` paths (the page's add/replace/remove of a single handout, `correctHandoutPath`), and by `updateColumn`/`createColumn` after setting the flag. The submission platform's rename follows on its next sync as for a hand rename.

### D3 Copying a project

`copyProject(..., { name })`: a given name different from the source's name counts as typed (flag 0); otherwise the copy takes the source's flag and name.

### D4 Plan carries hand-out day and title

`tasksOfCourse` also reads the handout path(s) and the flag-independent title: `handoutTitle` = D2's title, or null. `entryView`, the unplaced list and the running list add `handoutDay` (already on entries) and `handoutTitle`; the client shows the title only when it differs from `name` (trimmed, case-sensitive). `studentPlan`'s `taskView` and Info tasks add `taskId`, `handoutDay`, and `handoutTitle` only when the brick has an `href` (served), else null.

*Why the student gets `taskId`:* the counterpart highlight needs a key; the assessment id is already in the student's handout links.

### D5 Words on the bricks

`taskWords` gets a third line for the due brick: `t("exam.plan.handedOutOn", { date })` when `handoutDay` is set; a small `sl-exam-plan-task-title` line with the title when it differs. `plannedIn` uses the same parts (extract a shared `taskParts(task)` so both stay alike). i18n keys in `de.json`/`en.json` (BabelEdit format): `exam.plan.handedOutOn` ("ausgegeben {date}" / "handed out {date}").

### D6 Counterpart highlight

Each task brick gets `data-task-id`. One delegated listener on the plan's root (`pointerover`/`pointerout`, `focusin`/`focusout`) toggles `is-partner` on every `[data-task-id="<id>"]` brick other than the event's own. Not during a drag (the drag module's active flag). CSS: an outline plus offset in `--sl-exam-brick-partner` (light/dark values), not only a colour change of the fill. Works on the teacher's and student's plan, Info included; the start page's tiles are not coupled (the counterpart is rarely on the same tile).

### D7 Dialog

`exam/client/gradebook.js` column dialog for homework/project: the name field gets `placeholder = column.name` and empty `value` when `column.nameFromHandout`; a short help line ("Leer: Name aus der Angabe"). The column read (`getColumn`, gradebook rows) adds `nameFromHandout: boolean` for homework/project. Saving the name field sends the trimmed value; empty sends `""` → follows.

## Risks / Trade-offs

- [A following name changes the submission assignment's name and slug base] → the same as a hand rename today; the marker keeps the binding. Mentioned in the dialog's help line.
- [Common-prefix heuristic picks a poor name, e.g. `Projekt` for `Projekt Chat` / `Projekt Kanban`] → the teacher types a name; acceptable because the result is visible right away.
- [Placeholder hides that the name is set] → the gradebook header shows the name; the placeholder is the name itself.

## Migration Plan

Migration 052 adds the column with default 0; no data change. Rollback: the column is ignored by the old code.
