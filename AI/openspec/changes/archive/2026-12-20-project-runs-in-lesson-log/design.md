## Context

Projects reach the lesson log as two stored task bricks (`plan_entry` rows with `task_id`/`task_role`, placed by `reconcileTasks`, movable by the teacher). `planOf` builds every lesson view from the stored rows plus the forecast ghosts; `unprepared(lesson)` judges a lesson view and is used by `nextLessonOf` (course page) and `exam/home.js` (start page). Task bricks explicitly do not make a lesson prepared, so the empty lessons of a running project are warned about.

## Goals / Non-Goals

**Goals:**
- Show a running project in every lesson between its two bricks, on teacher and student pages and in the MCP read.
- A lesson in which a project runs (bricks included) is not unprepared; a dead page there still is.
- Entries and forecast in those lessons stay untouched - content can be planned alongside.

**Non-Goals:**
- No change for homework.
- No new stored rows, no change to where bricks are placed or how they move.
- No change to the check-off logic (`stillToCheck`), the MCP write, or the forecast deviation.

## Decisions

### D1 - A derived field `running`, not an entry
Each lesson view gets `running: [{ taskId, name, dueDate, href }]`, computed in `planOf`. It stays out of `entries`, so drag & drop, held/continued marks, `stillToCheck`, `set_lesson_log` validation ("every task brick must stay in a lesson") and Undo snapshots see nothing new.
*Alternative:* a third task role `running` stored in `plan_entry` - rejected: dozens of rows per project, reconcile churn on every brick move, and the MCP write would have to carry them.

### D2 - The run is bounded by where the bricks stand
Lessons are ordered by `(date, start)`. For a project with a hand-out brick: the run is the set of lessons that take place strictly after the hand-out brick's lesson and strictly before the due brick's lesson. A brick in the week Info (no lesson) bounds by its date instead (handout: lessons on/after that day; due: lessons on/before the due date). No hand-out brick → no run. Because the bounds come from the stored placement (`model.rows`), a teacher's drag moves the run with it.
Ended project (`project_run.ended_at` set, i.e. not restarted): the run is cut after the Vienna day of `ended_at`. A not-started project with a planned start runs from its planned hand-out brick - teachers plan ahead, and the seven-day warning looks ahead too. A closed year needs no cut: nothing is warned there, and the run shown is the planned one.
`tasksOfCourse` additionally selects `r.ended_at` for projects.

### D3 - `unprepared` looks at `running` and project bricks
`unprepared(lesson)`: after the dead-page check (which keeps priority), a lesson with `running.length > 0` or a task entry with `taskKind === "project"` is prepared. Both callers (`nextLessonOf`, `home.js`) build their lesson views via `planOf`, so they get it for free; `home.js` must pass `running` through where it builds its own lesson objects.

### D4 - Rendering
The marker renders after the entries and the forecast ghosts, as a compact, non-draggable line in the brick style of a project but visually lighter (dashed border, no handle), with words ("Project running: Web Shop · due 18.01.2027"), never colour alone. Teacher: name links to `/exam/projects/:id`. Student (`studentPlan`): `href` from `viewer.handoutLinks` (the group handout while the project runs), else null; `handoutTasksOfPlan` also collects tasks from `running` so the links get resolved even in weeks without the hand-out brick.
Start page and course-page next-lesson tiles show the marker too, so the absence of a warning is explained.

### D5 - MCP
`get_lesson_log` answers per lesson `runningProjects: [{ name, dueDate }]` beside `entries`, and its description says they are not entries and are never sent back. `set_lesson_log` stays as it is.

## Risks / Trade-offs

- [Many projects in parallel make lessons tall] → one compact line each; acceptable, rarely more than two.
- [A project with a planned start that never starts hides warnings for weeks] → it is the teacher's own planning; the project page shows the state. Accepted.
- [Brick moved before the hand-out brick] → run is empty; nothing breaks.

## Open Questions

(none)
