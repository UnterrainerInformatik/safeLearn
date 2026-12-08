## 1. Tool skeleton

- [x] 1.1 Split `exam/mcp-tools.js` into `exam/mcp-tools/index.js` plus one area file each (D1); move the existing tools unchanged and update the `examTools` import in `middlewares/mcp/`
- [x] 1.2 `asAdmin` and `asPhotoAdmin` next to `asTeacher`, `gate` in the tool definition (D2)
- [x] 1.3 Targeted run of `test/mcp-tools.test.js`: everything still green after the split

## 2. Scale per course

- [x] 2.1 Migration `030-course-scale.sql`: table `course_scale`, fill from `grading_scale` for every course, closed-year trigger, drop `grading_scale` (D3)
- [x] 2.2 `gradebook.js`: `defaultScale`, `readScale(db, courseId)` (throws without a course), `updateScale(db, courseId, thresholds)` (D4)
- [x] 2.3 Switch all callers to the course: `gradebook.js`, `live.js`, `attempts.js`, `routes-paper.js`
- [x] 2.4 `createCourse` writes `defaultScale`, `copyCourse` copies the course's scale
- [x] 2.5 Route `GET|PUT /exam/api/courses/:id/scale` with `seen`, drop `/scale` (D5)
- [x] 2.6 Scale page `/exam/scale?course=<id>`: load the course's scale, name the course in the heading, "not found" without a course; i18n in de/en (BabelEdit format)
- [x] 2.7 `gradebookView` returns the course's scale
- [x] 2.8 Checks: migration copies the global scale; two courses on different scales (sheet, live view, grade after submission, paper correction); year change copies the scale; closed year refuses a scale change; `test/exam-foundation.test.js` reads `course_scale`
- [x] 2.9 Update `docs-exam-module.md` (scale per course)

## 3. Gradebook tools

- [x] 3.1 `set_grade_scale` (writes)
- [x] 3.2 `update_column` over `updateColumn` (writes)
- [x] 3.3 `applyResults(db, column, entries, { dryRun })` with collected `results[i].field` problems, plan, rollback for dry run, limit of 200 (D6, D7)
- [x] 3.4 `setResultsAnnounced` in `actions.js` (notify after commit); have the single-result route use it too
- [x] 3.5 `check_results` (reads, with `notInBatch`) and `set_results` (writes, `idempotentHint: true`)
- [x] 3.6 `release_test` over `setRelease`, online test → 409 (writes)
- [x] 3.7 Checks per spec `mcp-gradebook-tools` in `test/mcp-tools.test.js` (anna/ben, offline test; listen for `result` events)

## 4. School year, class and course tools

- [x] 4.1 `close_year`: route → `adminApi`, close button only for admins, i18n if needed (D8)
- [x] 4.2 Read tools: `list_years`, `list_classes`, `get_class`, `get_course`, `search_directory`
- [x] 4.3 Year tools: `create_year`, `update_year` (name only), `set_current_year`, `delete_year` (destroys), `close_year` (admin, destroys)
- [x] 4.4 Class tools (admin): `create_class`, `rename_class`, `delete_class` (destroys), `set_class_teachers`, `propose_next_classes`, `create_next_class`
- [x] 4.5 `update_roster` (all or nothing in `inTransaction`), `refresh_names`
- [x] 4.6 Course tools: `create_course`, `update_course`, `delete_course` (destroys)
- [x] 4.7 Checks per spec `mcp-school-year-tools` and `school-year-change` (teacher → 403 on route and tool, no button; admin closes, then `create_course` is refused)

## 5. Pool, test and sitting tools

- [x] 5.1 Read tools: `list_questions`, `get_question` (editor JSON, D12), `list_imports`, `preview_test` (text)
- [x] 5.2 Pool: `update_question`, `set_question_state` (batch, all or nothing), `manage_category`, `delete_question` (destroys), `undo_import` (destroys)
- [x] 5.3 Tests: `update_test`, `copy_test`, `set_test_variables`, `delete_test` (destroys, `admin` as in the route), `discard_test` (destroys)
- [x] 5.4 Sittings: `update_sitting`, `delete_sitting` (destroys), `reschedule_sitting` (destroys, effects through `actions.js`)
- [x] 5.5 Checks per spec `mcp-pool-tools` (round trip, 409 for a written test, 404 for a foreign course, wrong count, 403 on reschedule)

## 6. Photo import

- [x] 6.1 `exam/photo-imports.js`: in-memory store with token, owner, expiry, single use, sweep timer (D9)
- [x] 6.2 Upload route `POST /exam/api/photo-imports/:token` in `app.js` before `checkAuthenticated`: parse JSON up to 20 MB, `checkPhoto` per image, `matchPhotos`, answer with counts only
- [x] 6.3 Tools `begin_photo_import`, `get_photo_import`, `confirm_photo_import`, `discard_photo_import` (photoAdmin)
- [x] 6.4 Core skill `skills/import-student-photos/` (SKILL.md with the workflow, verbatim copy of `tools/webuntis-photos.js`) (D11)
- [x] 6.5 Extend `tools/webuntis-photos.md` with a pointer to the skill
- [x] 6.6 Checks per spec `mcp-photo-import`, `student-photos`, `deployment-surface` (403 without admin or role, used or expired token, oversized photo → failed, confirm stores exactly the matches plus choices, second confirm → 404, no result contains names or images); `test/mcp-skills.test.js`: the copy matches the original, the skill is listed

## 7. Instructions, `/ai` and docs

- [x] 7.1 `middlewares/mcp/index.js` + `ai-page.js`: destructive list from `destructiveHint`, new hints (D10)
- [x] 7.2 `/ai`: workflows "Ergebnisse eintragen", "Test zusammenstellen", "Schuljahr vorbereiten", "Fotos importieren"
- [x] 7.3 `docs-mcp.md`: one row per new tool with "Like", introduction, core skill list
- [x] 7.4 `test/mcp-endpoint.test.js`: instructions name every destructive tool and carry the new hints; "every tool": annotations correct

## 8. Wrap-up

- [x] 8.1 Update `AI/architecture.md` (tools, scale per course, photo upload)
- [x] 8.2 Remove the four entries (Gradebook + 3× MCP, including the MCP comment) from `AI/open-proposals.md`
- [x] 8.3 Run the full `npm test` once at the end
