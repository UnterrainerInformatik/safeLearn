## Context

Names: in code a lesson plan (Stoffplanung) is a `forecast` (`exam/forecast.js`), a course's lesson log (Lehrstoff) is its `plan` (`exam/plan.js`, `plan_entry`). MCP uses the user-facing names (`set_lesson_plan` writes a forecast, `set_lesson_log` writes a plan via `setLessonPlan` in `plan.js`).

How it works today:
- `forecastLayout` (`plan.js`) collects every material plan row as `{ path, forecastEntryId }` and asks `layForecast` (`forecast.js`). `coveredEntries` covers a page's *k*-th occurrence in the lesson plan when the plan holds ≥ *k* entries of that path, and a text when a plan row carries its lineage key. `reached` per semester is the last lesson plan lesson with a covered entry. The lessons after it are laid onto the open lessons.
- `takeOver` inserts the shown entries as plan rows with `forecast_entry_id = lineageOf(entry)`. Task bricks of an open lesson follow them.
- Task bricks are `plan_entry` rows with `task_id`, `task_role` (`handout`/`due`) and `task_anchor` (the date they were placed for). `reconcileTasks` removes a brick whose anchor differs from its task's date and places missing ones as the last entry of the computed lesson. Moving a brick changes its `date`/`period` only, so the anchor keeps it where it was dragged.
- A homework's hand-out day is `homework_handout.visible_from` while it has a path, its due date is `assessment.held_on`.
- Plan Undo (`withPlanChange`, `exam/undo.js`) snapshots and restores only `plan_entry` of the course.

The 4BHIF observation: `set_lesson_log` wrote an open lesson with the SSE page of lesson plan lesson 39 but without the HW page. The SSE page became covered by count and lifted `reached` from 36 to 39, and the HW page stayed shown. `set_lesson_log` cannot carry a `forecast_entry_id`.

## Goals / Non-Goals

**Goals:**
- A HW page planned in a lesson plan becomes a homework of the course when its lesson is taken over, with bricks and dates, once.
- A homework's due date follows its hand-out day (+7) until somebody sets it. Moving the hand-out brick moves the hand-out day.
- MCP can take over a lesson faithfully, see which pages are handouts, and edit single lesson plan entries.

**Non-Goals:**
- No due element in the lesson plan (a later lesson as due day). That stays in the backlog.
- No automatic creation without a takeover (no daily job).
- No change for projects. Their bricks keep today's rules.
- No gradebook read without students, and no hint for homework columns without a handout.

## Decisions

### D1 Which lesson plan entry is a planned homework

A lesson plan entry is a *planned homework* when it is a page whose kind (`pageNameOf`, material-names) is `HW` and it is the first occurrence of that path in the lesson plan's order (first semester, then second). The function `plannedHomework(forecast)` returns the set of those entry ids, computed on read. Nothing is stored and no field is added to the lesson plan. Later occurrences are pages as today.

*Alternatives:* an explicit "HÜ" flag per entry (would need to be set in every existing lesson plan), or the note "HÜ ausgeben" (fragile). Both rejected by Gerald.

### D2 Coverage: by id first, then by count, and handed-out homework

`coveredEntries(forecast, planEntries, { handouts })`:
1. **By lineage.** Every plan row with a `forecastEntryId` covers the lesson plan entry with that lineage key, for pages, texts and task bricks alike. Such rows are not counted in step 2.
2. **By count**, as today, for plan pages *without* lineage: the *k*-th occurrence among lesson plan pages not yet covered in step 1.
3. **Planned homework.** A planned homework entry is covered only by lineage, i.e. by the hand-out brick its takeover created (D4). It is never covered by count.

Separately, `suppressed` = planned homework entries whose path is in `handouts` (the handout paths of every homework of the course, `homework_handout.path`). A suppressed entry is not shown in an open lesson, cannot be taken over and does not count for `reached`. A lesson plan lesson whose entries are all suppressed is shown as an empty lesson. It still takes its open lesson, as an empty lesson plan lesson does today.

`layForecast` uses `covered` for `reached` as before and drops suppressed entries from `shown`.

*Why lineage first:* it makes a written or shortened takeover precise. The SSE page taken over from lesson 39 by id covers that entry. A page in the plan from elsewhere still covers by count as before, so existing plans read the same.

*Why handed-out homework does not lift `reached`:* a homework created by hand for a later lesson would otherwise jump the reached lesson ahead, the 4BHIF effect.

### D3 Planned bricks in the view

For a shown planned homework, the open lesson shows a planned hand-out brick in its place among the shown entries. The forecast view entry gets `plannedHomework: { path, title, dueDate }`, where `title` is the handout title (`homeworkHandoutTitle`) and `dueDate` is the open lesson's date + 7 days. A planned due brick is added, as a view-only marker, to the last lesson of the course that takes place on or before that due date (the `computedLesson` rule). It stands after the lesson's entries or shown entries, or in the week's Info when there is no lesson. Both bricks use the task brick's look, made pale and dashed like a shown entry, with the words that mark them as planned. They are not stored, not dragged, never held, not counted. On the students' page they are shown as the students see shown entries (`lesson-forecast` "Students see the forecast"), without a link.

### D4 Takeover creates the homework

`takeOver` (and the MCP path, D7): for each shown entry that is a planned homework, instead of inserting a page row:
1. `createColumn(db, course.id, { kind: "homework", date: due, name: "" })`. The name follows the handout (`name_from_handout`) and `due` is the lesson's date + 7 days. `assessment.due_follows = 1`.
2. `setHomeworkHandout(db, id, path)` and `setHomeworkVisibleFrom(db, id, lesson.date)`. Both run in the same transaction. Their own reconcile calls are suppressed by doing step 3 first, in the transaction, before any `reconcileCourseTasks`.
3. Insert the hand-out brick into that lesson at the entry's position, with `task_anchor = lesson.date` and `forecast_entry_id = lineageOf(entry)`. Reconcile then keeps it (anchor = hand-out day) and places the due brick by the normal rule.
4. The submission platform creates the assignment as for any new homework column, outside the transaction, after commit (as `createColumn`'s caller does today).

The default points are none (percent), as the column dialog's default. The weight is the default 100.

The answer of `takeOver` gains `homework: [{ id, name, dueDate }]`. The client shows a short notice ("HÜ <name> angelegt, Abgabe <date>").

### D5 Following due date

Migration `053-homework-due-follows.sql`: `ALTER TABLE assessment ADD COLUMN due_follows INTEGER NOT NULL DEFAULT 0`. Then `UPDATE assessment SET due_follows = 1 WHERE kind = 'homework' AND id IN (SELECT assessment_id FROM homework_handout WHERE path IS NOT NULL AND date(visible_from, '+7 days') = held_on)`.

`followDue(db, id)`: when `due_follows = 1` and the homework has a visible-from day, it sets `held_on = visible_from + 7 days`. It is called by `setHomeworkVisibleFrom`, by `setHomeworkHandout` (setting a path), and by the brick moves (D6).

`createColumn`/`updateColumn` for homework:
- `date` given → `due_follows = 0`.
- `date` missing on create with `visibleFrom` given → `due_follows = 1`, `date = visibleFrom + 7`.
- Neither → refused, as today (date required).
- `updateColumn` with `date: null` or `""` → `due_follows = 1` and follow now.

The gradebook dialog: for a homework the date field may be emptied. Empty means it follows. The placeholder shows the derived date and a help line says so (as D7 of handout-named-bricks did for names).

The submission assignment's deadline follows the column date by today's mechanism (`submission-platform`: "The assignment follows the column's name and date").

### D6 Moving bricks moves dates

After `movePlan`, `shiftPlan` and `setLessonPlan` (MCP), inside the same transaction, `followMovedBricks(db, course, before)` compares the task brick rows before and after:
- **Hand-out brick of a homework** whose lesson date changed: when the new date ≥ today and the handout is not yet visible (`visible_from > today`), it sets `visible_from = newDate` and `task_anchor = newDate`, then runs `followDue`. Otherwise only the position changes, as today. This keeps students from losing a handout they already have and keeps the past from being rewritten.
- **Due brick of a homework** moved by **drag or MCP** (`movePlan` kind `entry`, or `setLessonPlan` naming it in another lesson): sets `due_follows = 0`. The due date itself does not change, as today. A push or pull (`shiftPlan`, `movePlan` of lessons or weeks) does not pin.
- Projects: unchanged.

After that, `reconcileTasks` places a following due brick anew from its new date. A due brick pinned or moved by a shift stays where it stands.

*Undo:* `withPlanChange` also snapshots and restores, for the course's homework, `assessment.held_on`, `assessment.due_follows` and `homework_handout.visible_from`. It also deletes homework created inside the change (D4) when restoring. A restore is refused with `changed` when such a homework meanwhile has results, a note or a changed handout. The Classroom assignment of a deleted homework stays on the platform, as for a deleted column (`submission-platform`).

*Alternative:* treat the hand-out brick's lesson as the truth and derive visible-from on read. Rejected: `visible_from` is read by the handout gate, the gradebook, MCP and the platform, so storing keeps every reader as is.

### D7 MCP

- **`set_lesson_log`** (`setLessonPlan`): a page or text entry takes an optional `lessonPlanEntryId`. It must be an entry of the course's chosen lesson plan; otherwise it is refused and named. It is stored as `forecast_entry_id = lineageOf(entry)`. An entry `{ lessonPlanEntryId }` that names a planned homework (with or without its `path`) creates the homework as D4 and places its hand-out brick there. Sending it for a suppressed one is refused ("already handed out as <column>").
- **`get_lesson_log`**: a task brick carries `handoutPath` (a homework's path, a project's group 1 path) and `taskId`. A page entry whose path is the handout of a homework or a project handout of the course carries `coveredByTask: { taskId, kind, name }`. A shown lesson plan entry that is a planned homework carries `plannedHomework: { dueDate }`. Planned due bricks are listed per lesson as `plannedDue: [{ path, name, dueDate }]`.
- **`edit_lesson_plan`** (new, changes data): `{ lessonPlanId, operations: [...] }`, all or nothing. Operations:
  - `add { semester, lesson, position?, path | text, note? }`
  - `remove { entryId }`
  - `move { entryId, semester, lesson, position? }`
  - `note { entryId, note }` (note or text)
  - `addLesson { semester, position }`
  - `removeLesson { semester, lesson }`

  Lessons are 1-based numbers per semester. The functions behind them are the existing single-entry functions of the lesson plan page (`addForecastEntry`, `removeForecastEntry`, `moveForecast`, `updateForecastEntry`, `addForecastLesson`, `removeForecastLesson`) in one transaction, so every other entry keeps its id. Refusals are the page's. The answer is the lesson plan as `get_lesson_plan` reads it.
- **`set_lesson_plan`** description: a full write gives every entry a new id. Entries of lesson logs taken over from it stay. Texts taken over and pages taken over by id no longer cover anything, so the reached lesson can drop until the lesson log is taken over anew. Use `edit_lesson_plan` for small corrections.
- **`create_column`/`update_column`**: the descriptions say that `date` of a homework is its due date and `visibleFrom` its hand-out day. A homework may be created with `visibleFrom` and without `date` (D5). Setting `date` stops it from following, and `date: null` makes it follow again. The answer carries `dueFollows`. When the course is bound to a classroom and the homework's handout text has no `REPO_LINK` placeholder, the answer carries `warnings: ["handout does not use REPO_LINK"]` (the check lives with `homeworkVariablesFor`, which already parses the placeholders).

## Risks / Trade-offs

- [Undo of a takeover deletes a homework whose assignment already exists on Classroom 50] → the assignment remains, as after deleting a column. The next takeover creates a second assignment with a new slug. This is accepted and rare, and the notice says so.
- [The meaning of a brick move changes for every homework (**BREAKING**)] → limited to hand-out bricks of homework whose handout is not yet visible, and to targets of today or later. Due bricks keep their old meaning except for pinning. The lesson-log-tasks scenario "Checking the homework later" still holds.
- [Coverage by lineage changes `reached` for plans with taken-over pages] → it can only make coverage more precise. A page taken over by id still covers one entry, as by count. Plans written before (without lineage on pages) read the same.
- [A lesson plan with the same HW page twice, the first one meant as correction] → the first occurrence is taken as the hand-out. The teacher reorders the lesson plan (with `edit_lesson_plan` or on the page).
- [Planned due brick in a lesson that already shows lesson plan entries] → it is a view-only marker after them and does not make the lesson count as holding an entry.

## Migration Plan

Migration 053 only adds a column and sets it. No data is rewritten. Existing HW page entries in lesson logs (e.g. 5CHIF) stay as they are. Duplicates there were already removed by hand. Rollback: the column is ignored by older code.
