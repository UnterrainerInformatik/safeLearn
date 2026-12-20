Source: AI/open-proposals.md — **HÜ- und Projekt-Bausteine: Name aus der Angabe, Bausteine sichtbar gekoppelt**

## Why

In the lesson log a homework's hand-out brick and its due brick both read the gradebook column's name. The handout page has a title of its own (`(01) CDI 1 (EXE)`), and teachers often give the column a different or no name, so the bricks cannot be matched to the handout or to each other: the due brick does not say when the task was handed out, and nothing links the two visually. Dropping the name is not an option - the gradebook header, the students' grade view, the submission platform and the MCP tools all need it, and a homework without a handout, a project with several group handouts and a test have no single title.

## What Changes

- **Name from the handout as the default (homework, project).** A homework's or project's name becomes optional in the column dialog and in the MCP tools. Left empty, the name follows the handout: a homework takes its handout page's name (material-names: `CDI 1` from `(01) CDI 1 (EXE)`), a project the part its group handouts' names have in common, otherwise the name of group 1's handout. When the handout changes, a following name changes with it; a name typed by hand stops following until the field is emptied again. Without a handout an empty name is the column's date, as today. Tests and the other kinds keep their rules unchanged.
- **Existing columns keep their names** and are treated as named by hand.
- **The two bricks are visibly coupled.** Pointing at or focusing a hand-out or due brick highlights its counterpart wherever it is shown on the page (a lesson or a week's Info), on the teacher's and the students' page.
- **The due brick says when the task was handed out:** "handed out <date>" beside its due date, from the task's hand-out day, when it has one.
- **The handout's title stands under the name when they differ:** both bricks show it in small text when the handout's title differs from the column's name; on the students' page only while the brick links to the handout.
- The start page's and course page's "next lesson" lines show the same "handed out" and title words as the bricks.
- The MCP gradebook read and the column tools say whether a name follows the handout.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `gradebook-sheet`: a homework or project column added or renamed with an empty name follows its handout's title (a homework's handout page, a project's group handouts), and changes with it.
- `lesson-log-tasks`: the due brick shows the hand-out date; both bricks show the handout's title when it differs from the name; the two are highlighted together.
- `mcp-gradebook-tools`: `create_column`/`update_column` take an empty name for homework and projects as "follow the handout"; the gradebook read says which names follow.

## Impact

- Database: one migration adding `assessment.name_from_handout` (0 for existing rows).
- Server: `exam/gradebook.js` (`createColumn`, `updateColumn`, column read), `exam/homework.js` (`setHomeworkHandout`), `exam/projects.js` (`setProjectHandouts`, `copyProject`), a shared helper for the derived title, `exam/plan.js` (task entries carry `handoutDay`, `handoutTitle`; student view carries `taskId`).
- Client: `exam/client/gradebook.js` (name field with the derived name as placeholder), `exam/client/held-controls.js` (`taskWords`), `exam/client/plan.js` (counterpart highlight), `exam/client/classes.js` (`plannedIn`), styles, i18n (de/en, BabelEdit).
- MCP: gradebook tool descriptions and answers.
- Submission platform: a name following the handout renames the assignment like a hand rename does today (matched by marker); no new behaviour.
