## 1. Spike: what `gh teacher assignment add` writes (D3)

- [ ] 1.1 With Gerald's `gh teacher` login, create an individual assignment without template and one with a private org template in a throwaway classroom using `-v`, diff the commits in `<org>/classroom50`, and note every API call besides the `assignments.json` write
- [ ] 1.2 Record the findings in design.md (D3): `schema` value, `due`/`due_meta` format, `feedback_pr` default, template grant, the `active: false` refusal, and whether the accept link works for an unlisted entry; delete the throwaway assignments afterwards

## 2. Data and configuration

- [ ] 2.1 Add `exam/migrations/035-submission-platform.sql`: `course_platform` and `submission_assignment` as in D5, cascading from `course`/`assessment`, with closed-year triggers
- [ ] 2.2 Migration test: existing courses unbound, existing columns without an assignment, closed-year writes refused; year change, `copyCourse` and `createNextClass` leave the new course unbound
- [ ] 2.3 Add `SUBMISSION_PLATFORM` and `CLASSROOM50_TOKEN` to `.env.template` with a comment on the token's rights and expiry, and document them in `docs-exam-module.md`

## 3. Platform seam and Classroom 50 adapter

- [ ] 3.1 New `exam/submission-platform/index.js`: read the configuration once, `platform()` returning `null` or the adapter (D1), token redaction for every error and log line (D4)
- [ ] 3.2 New `exam/submission-platform/github.js`: minimal GitHub REST client over the global `fetch` with timeout, default branch lookup, Contents `GET`/`PUT` with `sha` and up to five retries on `409`/`422`, `403`/`429` with `retry-after` treated as retryable, writes serialised per classroom
- [ ] 3.3 New `exam/submission-platform/classroom50.js`: `checkBinding` (classroom exists, readable, `active` not false), `upsertAssignment` (keeps foreign entries and fields, refuses an unknown `schema`, writes only the managed fields, `description` marker `safeLearn #<id>`, adopts a marked entry first, side effects from 1.2), `acceptLink` from `classroom.json`'s `secret`
- [ ] 3.4 Slug derivation and reservation (D7): umlauts, `ß`, diacritics, runs of other characters, length cut for the repository name, fallback `<kind>-<id>`, uniqueness case-insensitive including `renamed_from`
- [ ] 3.5 Unit tests against a fake GitHub (in-process HTTP stub, no network): binding check incl. not found/inactive/401, create with and without template, template not marked refused, slug cases from the spec, concurrent write ⇒ both entries kept, foreign fields untouched after rename and redate, unknown `schema` refused, adoption after a lost response, token never in an error or log

## 4. Assignment service and hooks

- [ ] 4.1 New `exam/submissions.js`: bind/unbind a course (check through the adapter), create the assignment of a column (pending → created/failed, D6), update on rename/redate (stale → created), retry from any state, read state for a column; all refused in a closed year
- [ ] 4.2 Hook creation of homework and project columns in `exam/gradebook.js` and of offline tests in `exam/tests.js`: option (default on in a bound course) and template, platform call after the DB commit
- [ ] 4.3 Hook rename and date change of a column in `exam/gradebook.js` (and the offline test's name where it renames the column)
- [ ] 4.4 Delete: confirmation data carries the slug; the record goes with the column (cascade), nothing is sent to the platform
- [ ] 4.5 Copy of a project (`exam/projects.js`) and of an offline test (`test-copy`): option for a new assignment in the target, ticked when the target is bound, with the source's template
- [ ] 4.6 `REPO_LINK` as conditional auto variable in `exam/tests.js` and `exam/projects.js` (D8): read-only, always filled, teacher value kept and used again without assignment
- [ ] 4.7 Service tests: failure keeps the column, retry creates exactly one assignment, rename/redate update name and due, `REPO_LINK` filled/fallback, copy creates a second assignment and leaves the source, unbound course offers nothing, no platform ⇒ every path behaves as before

## 5. Routes

- [ ] 5.1 New `exam/routes-submission.js`: course binding (get/set/remove), create the missing assignment of a column, retry, read a column's assignment; through `classScope`/`visibleRecord`, refused for students and teachers in student view; absent without a platform
- [ ] 5.2 Extend the creation routes of columns and offline tests with the option and template, and the column/test/project read data with the assignment's state, slug, link and error
- [ ] 5.3 `/exam/my`: homework section data (D9): active rosters, `held_on >= today` in the instance's time zone, assignment created or stale, ordered by due date
- [ ] 5.4 Route tests: rights, refusals, absent without a platform, homework section boundaries (due today shown, yesterday not, left student not, no assignment not)

## 6. Client

- [ ] 6.1 Course settings: binding fields (org, classroom), save with check and the platform's refusal shown, remove; hidden without a platform
- [ ] 6.2 Creation dialogs of homework, project and offline test: "Create assignment in Classroom 50" ticked in a bound course, template field; hidden in an unbound course or without a platform
- [ ] 6.3 Column dialog, offline test page and project page: assignment state (created/out of date/failed with reason), link with copy button, "Create assignment" and "Retry" buttons; `REPO_LINK` read-only in the variables block while an assignment exists
- [ ] 6.4 Delete confirmation names the slug that stays in Classroom 50
- [ ] 6.5 Copy dialogs of project and offline test: the option for the target course
- [ ] 6.6 `/exam/my`: homework section after the open tests, with course, name, due date and accept link; the Exams button not marked
- [ ] 6.7 i18n keys under `exam.submission.*` in `i18n/de.json` and `i18n/en.json` (same keys, BabelEdit format)

## 7. MCP

- [ ] 7.1 `update_course` and `get_course`: binding (`mcp-school-year-tools`)
- [ ] 7.2 `create_column` for homework/project and `create_test` for an offline test: option and template; results and `get_gradebook`/`get_test`/`get_project` carry state, slug and link (`mcp-gradebook-tools`, `submission-platform`)
- [ ] 7.3 New tool to create the missing assignment of a column or retry a failed one; delete tools name the slug that stays
- [ ] 7.4 Without a platform: arguments refused as unknown, result fields absent
- [ ] 7.5 MCP tests against the fake GitHub; list the changes on `/ai` (`middlewares/mcp/ai-page.js`) and in `docs-mcp.md`

## 8. Verification, docs and rollout

- [ ] 8.1 Browser check with the fake GitHub configured for the test server: bind a demo course, create a homework and a project with assignment, the project's printed handout shows the accept link in `REPO_LINK`, a demo student sees the homework on `/exam/my`, rename updates the fake's `assignments.json`
- [ ] 8.2 Update `docs-exam-module.md` and `AI/architecture.md` (component map, outbound calls, secrets, permissions)
- [ ] 8.3 Run the full `npm test` once at the end
- [ ] 8.4 Rollout with Gerald (design, Migration Plan): bot token or PAT into safeLearn's secrets, bind one course, create one homework, a student accepts; then secureLectures with its own secret and deploy config
