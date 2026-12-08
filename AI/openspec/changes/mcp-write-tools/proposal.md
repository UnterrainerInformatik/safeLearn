Source: AI/open-proposals.md

## Why

The MCP endpoint (`mcp-endpoint`, archived 2026-12-01) lets a teacher's LLM read the gradebook, import questions and run sittings, but it cannot write anything else. On 2026-12-08 a teacher graded the offline test "Quarkus REST Basics" of 4bhif WMC with Claude. Claude held the points and a feedback text for about 26 students and could not enter any of it. Everything had to be typed into the web sheet by hand: the scale, the column's maximum, the points, the notes and the release. The same gap shows up in the question pool (it cannot be listed, so test ids are guessed), in preparing a school year (years, classes, rosters, courses) and in the WebUntis photo import (a console script plus a manual upload). This change closes all four gaps in one go. Every new tool is an adapter over the browser's existing service functions.

The grading scale is also global today: one teacher moving a threshold moves the grades of every course in the instance. A tool that sets the scale would make that worse. So the scale becomes per course first, in the web UI as well.

## What Changes

**(1) Gradebook: a scale per course, and entering results**
- **BREAKING (data model, route)**: each course has its own grading scale. A migration copies the current global thresholds into every existing course. A new course starts from the instance default (88/75/63/50). `copyCourse` (school-year change) carries the predecessor's scale. `GET|PUT /exam/api/scale` becomes `GET|PUT /exam/api/courses/:id/scale`, class-scoped. The scale page `/exam/scale?course=<id>` edits that course's scale and names the course. Every grade computation (sheet, paper results, live view, grade after submission, paper correction) uses the scale of its course.
- New tools: `set_grade_scale`, `update_column`, `check_results` (read-only plan), `set_results` (all or nothing, points and note per student, idempotent, live views notified after commit), `release_test`. `get_gradebook` carries the course's scale.

**(2) School year, classes and courses**
- Read tools: `list_years`, `list_classes`, `get_class`, `get_course`, `search_directory`.
- Write tools: `create_year`, `update_year`, `set_current_year`, `delete_year`, `close_year`; `create_class`, `rename_class`, `delete_class`, `set_class_teachers`, `propose_next_classes`, `create_next_class`; `update_roster` (all or nothing), `refresh_names`; `create_course`, `update_course`, `delete_course`. Admin-only tools go through a new `asAdmin`, with the same check as `requireAdmin`.
- **BREAKING (rights)**: closing a school year becomes an admin's action, in the tool and in the browser route `POST /exam/api/years/:id/close` alike. The close button is shown to admins only.

**(3) Tests and question pool**
- Read tools: `list_questions`, `get_question` (the editor's fields as JSON, so it round-trips through `update_question`), `list_imports`, `preview_test` (text).
- Write tools: `update_question`, `set_question_state` (batch: retired, reviewed, category), `manage_category`, `delete_question`, `undo_import`; `update_test`, `copy_test`, `set_test_variables`, `delete_test`, `discard_test`; `update_sitting`, `delete_sitting`, `reschedule_sitting`.

**(4) Student photos from WebUntis**
- A new core skill `import-student-photos` (in `skills/`, distributed like the other core skills). It drives WebUntis through Claude in Chrome with a copy of `tools/webuntis-photos.js`, then imports the export over MCP.
- New tools: `begin_photo_import` (returns a one-time upload URL), `get_photo_import` (counts and ambiguous keys only), `confirm_photo_import`, `discard_photo_import`. The image bytes travel from disk straight to the new route `POST /exam/api/photo-imports/:token` and **never pass through tool arguments or results**. No tool result contains image data or names.

**Shared across all four**
- The server instructions name the destructive tools from their `destructiveHint` instead of the fixed "end_sitting cannot be undone". They also carry the new hints (scale per course, check before set, release shows results, admin tools, photos never as arguments). `/ai` gains the workflows "Ergebnisse eintragen", "Test zusammenstellen", "Schuljahr vorbereiten" and "Fotos importieren".
- `docs-mcp.md`: a row per new tool, with the browser route it is like, and an updated introduction.

## Capabilities

### New Capabilities
- `mcp-gradebook-tools`: entering scale, column settings, results and notes, and releasing a test over MCP; check-before-write and all-or-nothing batches.
- `mcp-school-year-tools`: years, classes, rosters, courses and the year change over MCP, including the admin-only tools.
- `mcp-pool-tools`: reading and editing the question pool, editing, copying and deleting tests, and changing sittings over MCP.
- `mcp-photo-import`: the photo import over MCP with its one-time upload URL, and the core skill `import-student-photos`.

### Modified Capabilities
- `gradebook`: "One global grading scale" becomes "Each course has its own grading scale" (migration, default, copy, route).
- `school-year-change`: closing a school year is an admin's action.
- `student-photos`: photos can also be imported over MCP through a one-time upload. The same matching applies and nothing is stored before confirmation.
- `mcp-endpoint`: the server instructions list the destructive tools from their annotations, plus the new workflow hints.
- `mcp-tools`: `get_gradebook` returns the course's scale. Annotations: destructive tools beyond `end_sitting`.
- `skill-distribution`: the core skills include the photo import.
- `deployment-surface`: the photo upload route is reachable without a browser session, authorized only by its one-time token.

## Impact

- **Code**: `exam/mcp-tools.js` (grows a lot; split into `exam/mcp-tools/*.js` per area), `exam/gate.js` (`asAdmin` counterpart), `exam/gradebook.js` (`readScale(db, courseId)`, `updateScale(db, courseId, …)`), every `readScale` caller (`gradebook.js`, `live.js`, `attempts.js`, `routes-paper.js`), `exam/classes.js` (`createCourse`/`copyCourse` with scale), `exam/routes-gradebook.js`, `exam/routes-classes.js` (close → admin), `exam/client/gradebook.js` (scale page per course), the year page (close button), a new `exam/photo-imports.js` + route, `exam/actions.js` (`setResultsAnnounced`), `middlewares/mcp/index.js` + `ai-page.js` (instructions, `/ai`), a new migration `030-course-scale.sql`.
- **Skills**: `skills/import-student-photos/` with a copy of `tools/webuntis-photos.js`.
- **Docs**: `docs-mcp.md`, `docs-exam-module.md` (scale per course), `tools/webuntis-photos.md`.
- **Tests**: `test/mcp-tools.test.js`, `test/mcp-endpoint.test.js`, `test/mcp-skills.test.js`, gradebook/exam checks for the per-course scale and the close right.
- **Deployment**: no new env values. secureLectures picks the change up through the usual merge.
- **Not in scope**: creating or deleting gradebook columns, semester overrides, paper-test correction, notes in online-test columns via the batch, attempts (release/delete), removing written questions, sitting attendance, the seating plan, retention/purging leavers, participant settings, photo deletion over MCP, importing single image files without an export.
