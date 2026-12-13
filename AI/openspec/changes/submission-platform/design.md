## Context

See proposal.md for why. The facts this design rests on come from the Classroom 50 sources (foundation50/classroom50, `gh teacher` v1.59) and its wiki, read on 2026-12-13:

- Classroom 50 has no server and no API of its own. Its state is files in `<org>/classroom50/<classroom>/`: `classroom.json` (`name`, `short_name`, `term`, `org`, `secret` (optional), `active`, …), `assignments.json` (`{ "schema": …, "assignments": [entry, …] }`), `roster.csv`, `teams.json`, `scores.json`. The web app and the CLI write these files through the GitHub REST API, each write a single commit with an optimistic retry loop.
- An assignment entry has `slug`, `name`, `mode` and `autograder` as required fields, plus many optional ones (`template`, `due`, `due_meta`, `available_from`, `locked`, `closed`, `feedback_pr`, `tests`, …). Unknown fields are preserved (`Extra`). Without `available_from` an assignment is unlisted, reachable by its link only.
- Accept link (`web/src/util/acceptLink.ts`): `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, plus `?k=<secret>` when `classroom.json` has a `secret`.
- The student's repository is created when the student accepts, with the student's own token. Nothing on the teacher's side has to be triggered.

In safeLearn, offline tests (`test.assessment_id`), projects and homework are all rows of `assessment` in a course. Handout variables are filled by `autoVariables` in `exam/tests.js` (`CLASS`, `DATE`) and `projectAutoVariables` in `exam/projects.js` (`CLASS`, `DATE`, `DUE_DATE`). The server makes outbound HTTP calls today only to Keycloak (`middlewares/directory-service.js`), with the global `fetch`. Secrets come from `.env` (`SESSION_SECRET`, `DIRECTORY_SERVICE_CLIENT_SECRET`).

## Goals / Non-Goals

**Goals:**
- One seam (`exam/submission-platform/`) that every later platform feature (roster sync, lock, groups, listing for download) plugs into, and that a second product can implement.
- The server writes Classroom 50 exactly as the CLI would, so the web app, the CLI and safeLearn can edit the same classroom side by side.
- `npm test` never needs network access or a real token.

**Non-Goals:**
- Group or team assignments, a separate assignment per handout, roster sync, invitations, locking and downloading. Each of these is its own backlog entry.
- Managing autograders, tests, runtimes or Pages of an assignment. The teacher keeps doing that in Classroom 50, and the server preserves it.
- One token per teacher or per org.

## Decisions

### D1 — Platform interface with capabilities, Classroom 50 as the only adapter

`exam/submission-platform/index.js` reads the configuration and exports `platform()`: either `null` or an object `{ id, label, capabilities: Set, checkBinding(binding), upsertAssignment(binding, spec), acceptLink(binding, slug) }`. `spec` is `{ slug?, name, due, template }`. When `slug` is missing, the adapter derives and reserves one and returns it. Later changes add capabilities (`roster`, `lock`, `groups`, `listSubmissions`) and their methods, and the UI and MCP offer an action only when `capabilities` has it. A binding is an opaque, platform-defined JSON object stored with the course: for Classroom 50, `{ org, classroom }`. That way a later platform needs no migration for its own binding fields.

*Alternative*: hard-wire Classroom 50 into gradebook and tests. That would be simpler today, but the user explicitly asked for an abstraction, and the later entries would scatter Classroom 50 calls across the module.

### D2 — GitHub REST directly, not `gh` on the server

The adapter uses the Contents API: `GET /repos/{org}/classroom50/contents/{classroom}/assignments.json` returns the content and its blob `sha`. The adapter edits the parsed JSON and sends `PUT` with that `sha` and a commit message `safeLearn: <action> <slug>`. On `409`/`422` (stale `sha`) it reads again and reapplies, up to five attempts, the same loop the CLI uses. The default branch comes from `GET /repos/{org}/classroom50`. Every write keeps entries and fields the module does not manage byte-for-byte as parsed: only `name`, `due` and `due_meta` of the module's own entry change on an update. Only the global `fetch` is used, with a timeout. There is no new dependency.

*Alternative*: shell out to `gh teacher assignment add`. That means a binary plus a login in the container, output parsing, and a version to keep in step. It is also no more faithful, since the CLI does the same Contents API calls.

### D3 — First task is a spike against a real classroom

`gh teacher assignment add` may do more than write the entry. Its help names granting the classroom team read access on a private org template, and `classroom.json`'s `active` flag refusing writes. Before writing the adapter, the implementer creates one assignment with the CLI in a throwaway classroom (`-v` shows every API call), diffs the commit, and records every side effect in this design. The adapter then reproduces exactly those that apply to an individual assignment with or without template (as known today: the template grant and the refusal of an inactive classroom). This settles the exact `due`/`due_meta` format, the `schema` value and the default for `feedback_pr`, so the adapter matches the CLI's writes rather than guessing them.

**Findings (2026-12-13).** The spike ran read-only. It used the `gh teacher` sources (`cli/gh-teacher/internal/assignmentcmd/assignment.go`, `reuse.go`, `internal/assignment/assignments_json.go`, `internal/configrepo/team.go`, `cli/shared/contract/contract.go`, `web/src/util/acceptLink.ts` in foundation50/classroom50) and the live `assignments.json`/`classroom.json` of `2627-WMC` (3bhif, 4ahif, 4ihif, 5ahif). No throwaway classroom was created, and nothing was written to a real org. The source answers every question the `-v` run would have answered, and the live files show what the web app writes. Findings:

- `schema` is `classroom50/assignments/v1`. The CLI refuses every other value and does not write. The file is encoded with two spaces and a trailing newline, with HTML escaping off. Known entry fields come in struct order (`slug, name, description, template, due, due_meta, …, grading, …, renamed_from`), followed by unknown fields sorted by name.
- `due` is UTC RFC 3339 without fractions (`2026-11-16T22:59:00Z`). For a zone-less input, `due_meta` is `{ input: "2026-11-16T23:59:00", zone: "Europe/Vienna", offset: "+01:00", source: "auto-detected" }`, exactly as found in 4ihif.
- `feedback_pr`: the CLI defaults to `true`. Every live entry in the school's classrooms is web-made with "no autograding": `feedback_pr: false`, `grading: { mode: "off" }`, plus `no_autograder: true` with a template or `empty_repo: true` without one. The adapter writes that shape, because the module grades in safeLearn. This settles the open question against the CLI default.
- Template grant: only for a **private template inside the org** and only while the entry is not locked. It is `PUT /orgs/{org}/teams/{team}/repos/{owner}/{repo}` with `permission: pull`, after a `GET` on the same path (204 means it is already granted). The grant goes to the classroom's student team (`classroom.json` → `team.slug`), then to the `hta` and `ta` staff teams when their slug is the canonical `classroom50-<classroom>-<role>`. Staff failures are only warnings. A private template outside the org is refused. A repository that is not marked as a template, or that has no commits, is refused.
- `active: false` in `classroom.json` refuses every new assignment. A missing `active` reads as active.
- Unlisted: the entry has no `available_from`, so it is reachable by its link only ("omit it to keep invite-link only"). The accept link works for an unlisted entry. Only `locked` blocks accepting.
- Slugs: a new slug must fit `100 − 39 − 2 − len(classroom)`. It is unique case-insensitively, including every `renamed_from`. The suffix rule is `-2`, `-3`, ….
- Commits carry the prefix `[Classroom 50] `. The CLI writes through the Git Data API (tree + commit + ref). A Contents `PUT` with the blob `sha` is an equivalent single commit. The adapter uses it with the same retry on a stale `sha`.
- There is no other side effect for an individual assignment. Autograder probes apply only to a non-default autograder or declarative tests, which the module never writes.

### D4 — One instance-wide token, from the environment

`SUBMISSION_PLATFORM=classroom50` and `CLASSROOM50_TOKEN=<token>` go in `.env`, as decided on 2026-12-13. The token belongs to a bot account that owns every Classroom 50 org (or a fine-grained PAT with Contents R/W and Administration R/W on those orgs, for the template grant). Without the variables, `platform()` returns `null`, and every UI part, route and tool argument of this change is absent. The token is read once at start-up and lives only in the adapter's closure. Errors pass through a function that replaces the token with `***` before anything is logged or returned.

*Alternative*: a token per teacher, stored encrypted in the DB. That needs a key, a UI and a rotation story. It was not chosen.

### D5 — Data model

Migration `035-submission-platform.sql`:

- `course_platform (course_id PK → course ON DELETE CASCADE, platform TEXT, binding TEXT JSON, updated_at)`.
- `submission_assignment (assessment_id PK → assessment ON DELETE CASCADE, platform TEXT, binding TEXT JSON (copied from the course at creation), slug TEXT NULL, template TEXT NULL, state TEXT CHECK IN ('pending','created','stale','failed'), error TEXT NULL, accept_link TEXT NULL, created_at, updated_at)`.

Both tables get the closed-year triggers every table with a path to `school_year` carries. The binding is copied into the assignment because the course's binding may change later, while an existing assignment stays where it was created. Neither table is touched by the year change, `copyCourse` or `createNextClass`, so a new course starts unbound. `accept_link` is stored, not recomputed: the classroom's `secret` is read once at creation and on every update, so a rotated secret heals with the next update or retry.

### D6 — Flow: write locally first, then the platform, never in one transaction

Creating a column (in `exam/gradebook.js` or `exam/tests.js` for offline tests) commits as today, inserts `submission_assignment` with `state='pending'` in the same DB transaction, and only then calls the platform. The call happens outside the transaction because SQLite must not stay locked across a network call. The result sets `created` (slug, link) or `failed` (error). Renaming or redating a column sets `stale` if the row is `created`, then calls `upsertAssignment` with the stored slug and sets `created` again on success. A retry runs the same code from whatever state the row is in. Because the slug is stored the moment the platform accepts it, and an upsert with a known slug replaces that entry, neither a retry nor a crash between commit and response can create a second assignment. One gap remains: a crash after GitHub committed but before the slug was stored. Before reserving a new slug, the adapter therefore looks for an entry whose `name` equals the column's name and that carries the module's marker in `description` (`safeLearn #<assessment_id>`), and adopts it.

### D7 — Slug

The rules are in the spec. The fallback is `<kind>-<assessment_id>`. GitHub repository names allow 100 characters, so the slug is cut to `100 - len(classroom) - 2 - 39` characters, 39 being GitHub's longest username, and must still match `^[a-z0-9][a-z0-9-]{1,99}$`. Uniqueness is checked against the freshly read `assignments.json`, case ignored, and also against `renamed_from` values.

### D8 — `REPO_LINK` as a conditional auto variable

`autoVariables` and `projectAutoVariables` become functions of the record: `REPO_LINK` joins the list only while the column's `submission_assignment` is `created` or `stale` with an `accept_link`. The stored teacher value in `test_variable`/`project_variable` is never deleted, which gives the "comes back" behaviour for free. The name `REPO_LINK` was chosen because the existing handouts already use it for exactly this link. A different name would make every handout need editing.

### D9 — Homework on `/exam/my`

This goes in the same query family that lists running projects for the student (`routes-attempts.js`). It selects homework `assessment` rows of the student's active rosters with `held_on >= today` (instance TZ) and a `submission_assignment` in state `created`/`stale`. It is rendered as a section after the open tests, using the projects section's markup and CSS conventions (`exam-ui-conventions`).

### D10 — Where UI and MCP live

Per the instance's UI-vs-MCP rule, binding, creating and retrying are things a teacher does without an LLM, so they get UI (course settings, creation dialogs, column dialog, test and project page) and MCP. Reading the link is also exposed over MCP, because an LLM writing a handout or a mail needs it. Platform routes live in a new `exam/routes-submission.js`, authorized through `classScope`/`visibleRecord` like every other course route.

## Risks / Trade-offs

- [The Classroom 50 file format changes] → The adapter keeps unknown fields, writes only `name`/`due`/`due_meta`/`template`/`mode`/`autograder` on its own entries, and refuses to write when `schema` is a version it does not know, marking the assignment `failed` with that reason instead of corrupting the file.
- [One bot token owns every org: a leak exposes all of them] → The token stays in env only and is never logged or returned. A fine-grained PAT limited to the Classroom 50 orgs is preferred, with an expiry of one year at most, matching the org per school year. Rotation means one env change and a redeploy.
- [The CLI's side effects are missed] → D3's spike comes before the adapter. Gaps found later surface as students who cannot accept, so the first real assignment of each kind is checked by hand.
- [GitHub's secondary rate limits when many columns are created or redated at once] → Writes are serialised per classroom inside the process, and a `403`/`429` with `retry-after` is treated as a retryable failure (`failed`, retry button).
- [Two safeLearn instances bound to the same classroom] → This is allowed. Slug reservation reads the file and the `sha` check protects concurrent writes. The description marker carries the assessment id but not the instance, so D6's adoption could cross instances. It is accepted because it requires the same name and the same assessment id.

## Migration Plan

1. Deploy with the migration and without the env variables. Nothing changes for anyone.
2. Create the bot account or PAT, add `SUBMISSION_PLATFORM` and `CLASSROOM50_TOKEN` to safeLearn's secrets and redeploy. Bind one course and create one homework. Check in Classroom 50 that a student can accept.
3. Do the same for secureLectures with its own secret and deploy config.

Rollback means removing the env variables. Stored assignments stay in the DB, `REPO_LINK` falls back to the teacher's value, and nothing in Classroom 50 is touched.

## Open Questions

- The exact `due_meta` shape and `schema` string. D3's spike settles them without changing specs or tasks.
- Whether `feedback_pr` should be on by default for module-created assignments, which is the CLI's default. Assumed: the same as the CLI's default.
