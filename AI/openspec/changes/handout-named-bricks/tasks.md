## 1. Server: names that follow the handout

- [ ] 1.1 Migration `exam/migrations/052-name-from-handout.sql`: `assessment.name_from_handout INTEGER NOT NULL DEFAULT 0` (design D1)
- [ ] 1.2 `exam/handout-title.js` with `homeworkHandoutTitle`, `projectHandoutTitle` and `followHandout` (design D2); unit tests: `(01) CDI 1 (EXE)` → `CDI 1`, common word prefix `Web Shop A`/`Web Shop B` → `Web Shop`, trailing separators trimmed, nothing in common → group 1, one handout, no handout → null, cut to 100 characters
- [ ] 1.3 `createColumn`/`updateColumn` in `exam/gradebook.js`: for homework and project, empty name → flag 1 and the handout's title (or the date), typed name → flag 0, name left out → unchanged; other kinds untouched; the column read answers `nameFromHandout` for homework and project. Unit tests for the scenarios of "A homework's or project's name follows its handout unless typed" (named by its handout, handout changes, typed name stays and empties back, test keeps its rules)
- [ ] 1.4 Call `followHandout` after every write of a handout path: `setHomeworkHandout` (set, change, remove keeps the name), `addProjectHandout`, `replaceProjectHandout`, `removeProjectHandout`, `orderProjectHandouts`, `moveProjectHandout`, `setProjectHandouts`, and the path corrections in `exam/references.js`; unit tests for a homework and for a project with group handouts, and for reordering changing group 1
- [ ] 1.5 `copyProject` carries the flag per design D3; unit test for a copy with the same and with another name

## 2. Server: what the bricks carry

- [ ] 2.1 `tasksOfCourse` adds `handoutTitle` (homework: its handout's title; project: D2's title of its handouts) (design D4); `entryView`, the unplaced Info list and the running list carry `handoutDay` and `handoutTitle`
- [ ] 2.2 `studentPlan`: task entries and Info tasks carry `taskId` and `handoutDay`, and `handoutTitle` only while `href` is set; unit test with a served and an unserved handout
- [ ] 2.3 `exam/home.js` / next-lesson objects pass the new fields through

## 3. MCP

- [ ] 3.1 `exam/mcp-tools/gradebook.js`: `create_column`/`update_column` descriptions say that an empty name of a homework or project follows the handout and a given name stops it; the gradebook read and returned columns carry `nameFromHandout`; `exam/mcp-tools/projects.js` (and the homework handout tool, if one sets the path) answer the renamed column. Extend `test/mcp-tools.test.js` with "Creating a homework without a name" and "Naming it"

## 4. Client

- [ ] 4.1 Column dialog in `exam/client/gradebook.js` (design D7): for homework and project with `nameFromHandout` the name field stays empty with the name as placeholder; a help line that an empty name follows the handout; an empty save follows again
- [ ] 4.2 `exam/client/held-controls.js`: a shared `taskParts(task)` used by `taskWords` and by `plannedIn` in `exam/client/classes.js` (design D5): "handed out <date>" on the due brick, the handout's title in small text when it differs from the name; i18n `exam.plan.handedOutOn` in `de.json` and `en.json` (BabelEdit format)
- [ ] 4.3 Counterpart highlight in `exam/client/plan.js` (design D6): `data-task-id` on task bricks (lesson and Info), delegated pointer/focus listeners toggling `is-partner`, none during a drag; CSS outline with light and dark values in the exam stylesheet; check `test/exam-brick-contrast.test.js` and `test/exam-css.test.js` still pass

## 5. Verification and docs

- [ ] 5.1 Browser tests in `test/exam-lesson-log-tasks.test.js`: the due brick reads the hand-out date; a differing title stands below the name on both bricks and is missing on the students' page before the handout is visible; hovering and focusing a brick highlights only its partner
- [ ] 5.2 Browser test in `test/exam-gradebook.test.js` (or the homework group): adding a homework without a name and choosing a handout renames the column; typing a name stops it
- [ ] 5.3 Update `test/coverage-map.json` for new and changed files, and `AI/architecture.md` (gradebook names, lesson log bricks)
- [ ] 5.4 Ask Gerald before the full `npm test` ([[test-runs-targeted-first]], state in `test-full-run-state`); otherwise run unit tests and the touched groups; additionally measure the highlight in Firefox headless ([[gerald-uses-firefox]])
