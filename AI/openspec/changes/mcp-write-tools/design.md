## Context

The exam module's MCP tools (`exam/mcp-tools.js`, about 300 lines) follow one pattern (mcp-endpoint D4). `tool(...)` builds a fresh request for each call. `asTeacher` applies the `requireTeacher` check and turns `Refusal`s into `ToolRefusal`s. `seen(req, kind, id)` applies the class scope, and effects go through `exam/actions.js`. All four parts of this change reuse that pattern and add roughly 45 tools. The browser routes and their service functions already exist for almost everything. Three things are genuinely new: the per-course scale, the batch semantics (check/plan, all or nothing), and the photo upload by token.

Relevant facts from the code:
- `grading_scale` (migration 001) is one table with grades 1 to 5. `readScale(db)` has callers in `gradebook.js` (5 places), `live.js` (3), `attempts.js` (1) and `routes-paper.js` (2). The client already calls the scale page as `/exam/scale?course=<id>`, but loads `GET /scale`.
- Migration 019 reads `grading_scale` in a one-time `UPDATE`. It is no view, and nothing needs rebuilding.
- `copyCourse(db, courseId, classId)` is the only place a course is copied (school-year change). `copyTest` copies tests only.
- The exam router hangs behind `checkAuthenticated` (`app.js:844`), so a route that needs no session must be registered before it.
- `matchPhotos(people, entries)` works on metadata alone, and `checkPhoto(bytes)` and `storePhoto(...)` take raw bytes. The export file (`safelearn-student-photos`, v1) holds `students[]` with metadata and image data.

## Goals / Non-Goals

**Goals:**
- Every new tool calls the same service function as its route. There is no second implementation of any rule.
- Batches are atomic, and the plan of `check_results` is guaranteed to match the result of `set_results`.
- Image bytes never pass through the model.

**Non-Goals:**
- New business rules beyond the per-course scale and `close_year` → admin.
- Its own UI for the batches. The browser stays as it is, apart from the scale page and the close button.
- Persistence of an unconfirmed photo import across a restart.

## Decisions

**D1 – Split the tools by area.** `exam/mcp-tools.js` becomes `exam/mcp-tools/index.js` (shared: `reads`/`writes`/`destroys`, `asTeacher`, the new `asAdmin`, `asPhotoAdmin`, `tool`, `seen`) plus `gradebook.js`, `school-year.js`, `pool.js` and `photos.js`. Each exports `xxxTools(db, helpers)`, and `examTools(db)` concatenates them. *Alternative:* one file. Rejected, because it would grow to about 1,500 lines.

**D2 – Admin and photo-admin checks as wrappers.** `asAdmin(req, fn)` = `asTeacher` + `actsAsAdmin(req)`, otherwise `ForbiddenError`. `asPhotoAdmin` additionally requires `holdsStudentImages(req)`. A tool definition carries `gate: "teacher" | "admin" | "photoAdmin"`, and `tool(...)` picks the wrapper. Tools whose route decides admin rights inside the service (`deleteTest { admin }`, `rescheduleSitting { admin }`) pass `admin: await actsAsAdmin(req)` like the route does.

**D3 – Scale as its own table `course_scale`.** Migration `030-course-scale.sql` adds `course_scale(course_id REFERENCES course ON DELETE CASCADE, grade, min_percent, PRIMARY KEY(course_id, grade))`. It fills the table from `grading_scale` for every course, then drops `grading_scale`. A new course gets 88/75/63/50/0 from a constant `defaultScale` in `gradebook.js`. `copyCourse` copies the rows. The closed-year triggers get a counterpart on `course_scale` (UPDATE refused in a closed year). *Alternatives:* four columns on `course` (rejected, because grade 5 = 0 would be implicit and every `SELECT * FROM course` would change), or keep `grading_scale` as the instance default (rejected, because the spec states 88/75/63/50 for new courses and a hidden second scale invites confusion).

**D4 – `readScale(db, courseId)` everywhere, no fallback.** Every caller knows its course: through the column (`gradebook.js`), the test (`live.js`, `attempts.js`, `routes-paper.js`) or the course directly. A missing `courseId` raises an exception rather than falling back to some default, so a forgotten caller shows up in the checks. `updateScale(db, courseId, thresholds)` keeps the existing validation.

**D5 – Scale route and page.** The route `GET|PUT /exam/api/courses/:id/scale` uses `seen(req, "course", id)`. The old route `/scale` is dropped (no external callers, and the client is in this repo). The page `/exam/scale?course=<id>` stays and loads the course's scale. Its heading names class and subject. A page without `course` shows "not found". *Alternative:* move it into the course's config sheet. Deferred, because the page with the grade colours (spec `gradebook`) exists and only needs a context.

**D6 – Check and enter share one code path.** `applyResults(db, column, entries, { dryRun })` validates all entries first, collects `problems` (`results[i].field`), and in `inTransaction` calls `setResult`/`deleteResult`/`setNote`/`deleteNote` per entry while building the plan (before/after, grade on `readScale(db, column.courseId)`, note state). With `dryRun` the transaction is rolled back with an internal marker exception. `check_results` = dry run + `notInBatch` from the roster. `set_results` = real run, then `notifyColumnResult` per student once the commit is done (new `setResultsAnnounced` in `actions.js`). Problems raise an `InvalidInputError` with all lines, so nothing is written. This guarantees that the plan and the effect cannot diverge. Limit: 200 entries.

**D7 – Notes in the batch use the existing key.** `setNote(db, courseId, String(columnId), username, text)` is the same key the sheet uses for a manual column. Notes for online-test columns (`test-<id>`) stay out of scope.

**D8 – `close_year` and the route.** `routes-classes.js`: `api("post", "/years/:id/close", …)` → `adminApi`. The year page renders the close button only if `me.admin`. Tool: `gate: "admin"`, `destroys`.

**D9 – Photo import held in memory, upload outside the session.** `exam/photo-imports.js` keeps a `Map<token, { importId, owner, expiresAt, state }>`. The token is 32 random bytes in base64url, and `importId` is an incrementing number. `begin_photo_import` creates the entry. The route `POST /exam/api/photo-imports/:token` is registered in `app.js` **before** `checkAuthenticated`, with `express.json({ limit: "20mb" })` (export JSON). It is answered as 404 if the token is unknown, used or expired, and 413 above the limit. For each `students[]` entry it decodes the image and runs `checkPhoto` (failures → `failed`), then runs `matchPhotos` once on the metadata. It holds the bytes per key and answers with counts only. `get_photo_import`/`confirm_photo_import`/`discard_photo_import` check `owner === identityOf(req).username`, so a different person gets 404. Confirm runs in `inTransaction` with `storePhoto(...)` for the matches and the choices, then deletes the entry. A timer every minute sweeps out expired entries. *Alternatives:* a temp table (rejected, because photos of minors would end up in the DB and its backups before confirmation), or base64 in tool arguments (rejected, because of PII sent to the provider and the token cost).

**D10 – Instructions from the annotations.** `middlewares/mcp/index.js` additionally collects `destructiveTools = tools.filter(t => t.annotations?.destructiveHint)`. `ai-page.js` writes "These cannot be undone: …" instead of the fixed `end_sitting` sentence, followed by the fixed hints from spec `mcp-endpoint`. `/ai` gets four short workflow paragraphs.

**D12 – Questions round-trip as the editor's JSON, not the import format.** `get_question` answers the editor's fields - texts as stored, cleaned HTML, image links as they are, answers with `correct`, `version` - and `update_question` merges the fields given onto them and calls `saveQuestion`, the editor's save with its version check. *Alternative:* the import format (Markdown). Rejected (Gerald, 2026-12-08): questions are stored as HTML and there is no way back to Markdown, the import format holds no images, and a question written in the editor may hold HTML it cannot express - a round trip would work only for some questions.

**D11 – The skill keeps a verbatim copy of the export script.** `skills/import-student-photos/webuntis-photos.js` is byte-identical to `tools/webuntis-photos.js`, and `test/mcp-skills.test.js` compares them. *Alternative:* a symlink. Rejected, because skill bundles are distributed as files and symlinks break on Windows (see the plugin experience).

## Risks / Trade-offs

- [A `readScale` caller is forgotten] → D4 makes a missing `courseId` raise, and the existing gradebook/live/paper checks run with two courses on different scales.
- [`dropping grading_scale` breaks an old migration on re-run] → Migrations only run forward, and 019 has already run on every instance. In a fresh DB, 019 runs before 030.
- [The photo import is lost on restart] → It only costs a new upload, and the skill reports the 404 and starts again.
- [An in-memory import with several app instances] → safeLearn runs as one process (sessions are in memory too, spec `deployment-surface`).
- [About 45 tools bloat the tool list for clients] → The tools are kept short and described precisely. If that turns out to be a problem in practice, a later change can introduce tool groups.
- [`close_year` → admin takes a right away from teachers] → Gerald decided this on 2026-12-08. On both instances, admins are the ones who close years.
