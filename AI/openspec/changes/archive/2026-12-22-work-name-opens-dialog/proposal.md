## Why

In a course's lesson log the dialog of a test, a homework or a project hangs only on the small icon of its brick. The name, where a teacher clicks to edit, is a plain link that leaves the page: a homework's leads to the gradebook, where its column still has to be found. Gerald asked on 2026-12-22 why he is sent away and wants the dialog on the planning page.

## What Changes

- **A click on the name opens the dialog.** On the teacher's lesson log the name of a created test, homework or project opens the dialog its icon opens: on the hand-out brick, on the due brick, which has no icon while the task has a hand-out day, on a test's sitting, on the line of a running project, and in a week's Info.
- **The page stays one step away.** The name remains a link. Ctrl or Cmd click, Shift click, the middle button and the browser's link menu open the gradebook, the project's page or the test's page as before.
- **The homework's dialog leads to the gradebook.** It gets "Open in the gradebook", as the dialogs of tests and projects already lead to their pages.
- **Nothing left to configure, nothing changes.** Where the lesson log offers no dialog - a sitting that has opened, a make-up, a homework past its due date, an ended project, a closed year - a click follows the link as today.

Not part of this change: the start page, the course page and the students' pages; planned work that is not created yet, whose name is no link to a page of its own; new fields in the dialog.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planned-assessments`: the name of created graded work opens its dialog in the lesson log, and a homework's dialog leads to its gradebook.
- `lesson-log-tasks`: what a click on a task brick's name does on the teacher's page.

## Impact

- `exam/client/plan.js`: the icon's opening of the dialog is shared with the names of task bricks, sittings, running projects and Info.
- `exam/client/held-controls.js`: `taskWords` and `runningLines` take what a click on the name does.
- `exam/client/planned.js`: the homework's link to the gradebook.
- `i18n/de.json`, `i18n/en.json`: one new label. No server change, no migration, no MCP change.
- Tests: the browser groups "curricula and lesson plans" and "graded work from planning". Docs: `docs-exam-module.md`.
