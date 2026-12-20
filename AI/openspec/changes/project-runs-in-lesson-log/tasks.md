## 1. Server

- [x] 1.1 `tasksOfCourse` in `exam/plan.js` also returns a project's `endedAt` (Vienna day of `project_run.ended_at`, null when running or not started)
- [x] 1.2 `planOf` computes `running` per lesson view (design D1, D2): bounds from the placed hand-out/due bricks in `model.rows`, Info bricks bounded by their dates, cut after the ended day, cancelled lessons skipped, projects only; unit tests for the scenarios of "A project is shown in every lesson of its run" (between the bricks, a moved due brick, ended early and restarted, holidays, homework, no hand-out brick, several projects)
- [x] 1.3 `unprepared` (design D3): a running project or a project brick makes a lesson prepared, a dead page still warns; unit tests for "A project runs", "Only a project's due brick", "A dead page while a project runs", and the homework due brick still warning
- [x] 1.4 `exam/home.js` and `nextLessonOf` pass `running` through on their lesson objects; unit test that the start page's unprepared count leaves a project lesson out
- [x] 1.5 `studentPlan` copies `running` with `href` from `viewer.handoutLinks`; `handoutTasksOfPlan` collects tasks from `running` too; unit test for a student with and without a running group handout

## 2. MCP

- [x] 2.1 `get_lesson_log` in `exam/mcp-tools/planning.js` answers `runningProjects: [{ name, dueDate }]` per lesson and says in its description that they are no entries and are never sent back (design D5); extend `test/mcp-tools.test.js` with "A running project in the answer"

## 3. Client

- [x] 3.1 `exam/client/plan.js`: render the running marker after entries and forecast, not draggable, no handle, words "Project running: <name> · due <date>" in the reader's locale, link to the project page (teacher) or the group handout (student)
- [x] 3.2 Start page and course-page next-lesson tiles in `exam/client/classes.js` show the marker
- [x] 3.3 CSS: lighter project brick look (dashed border), fits 390 px, not told by colour alone; check in Chromium and headless Firefox
- [x] 3.4 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit format) for the marker

## 4. Browser checks and docs

- [x] 4.1 `test/exam-lesson-log-tasks.test.js`: marker in the lessons between the bricks on teacher and student page, content alongside, gone after moving the due brick before it
- [x] 4.2 `test/exam-home.test.js` / forecast group: a lesson in which a project runs carries no warning
- [x] 4.3 Update `test/coverage-map.json` if files change, and `AI/architecture.md` (lesson log / warnings)
- [x] 4.4 Ask Gerald before the full `npm test` ([[test-runs-targeted-first]], state in `test-full-run-state`); otherwise run unit tests and the touched groups
