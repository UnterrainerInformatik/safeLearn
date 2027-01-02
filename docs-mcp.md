# MCP Endpoint

An instance can serve a [Model Context Protocol](https://modelcontextprotocol.io) server at `/mcp` (Streamable
HTTP). A teacher tells an LLM tool such as Claude Code "verbinde Dich mit https://htl.dev", signs in in the browser
with the instance's usual login, and from then on the tool works against that instance with exactly that teacher's
rights: it reads the course material the teacher may see, works with the question pool, puts tests together and
runs sittings, enters results into the gradebook and releases them, and gets the safeLearn skills that match the
server's version. An admin also prepares a school year - classes, rosters, teachers, courses - and closes it; a
teacher holding `student-images` imports the photos of their own classes' students from WebUntis (an admin with the
role: of every student), the file going straight from disk to the instance.

This document is the developer and operator view. The page an LLM reads to set itself up is the instance's own
`/ai`.

## Switching it on

| Variable | Meaning |
| --- | --- |
| `MCP` | `on` serves the endpoint. Anything else, including empty, leaves the instance without it: `/mcp`, `/ai` and the metadata are answered like any path the instance does not serve. |
| `MCP_CLIENT_ID` | The public Keycloak client whose tokens the endpoint accepts, e.g. `safelearn-mcp` (see [Keycloak](docs-keycloak.md#mcp-client)). |
| `MCP_RESOURCE_URL` | The endpoint's public URL, e.g. `https://htl.dev/mcp`. |
| `SKILLS_DIR` | Where the instance's own skills are read. Default `/app/skills-instance`. |

The endpoint needs Keycloak: with `AUTH=none`, or without `MCP_CLIENT_ID` or `MCP_RESOURCE_URL`, it stays off and
the start-up log names the reason. In a deployment the three `MCP*` values are repository variables written into
`deploy/.env` and passed on by `deploy/docker-compose.yml`; `SKILLS_HOST_DIR` names the host folder the compose file
mounts read-only at `/app/skills-instance` (unset, an empty `./skills-instance` beside the compose file, and only the
core skills are offered).

## What a client sees

```mermaid
sequenceDiagram
    participant C as MCP client (Claude Code, VS Code, Claude app)
    participant B as Browser
    participant S as safeLearn /mcp
    participant K as Keycloak realm
    C->>S: POST /mcp initialize (no token)
    S-->>C: 401, WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"
    C->>S: GET /.well-known/oauth-protected-resource/mcp
    S-->>C: resource .../mcp, authorization_servers [instance]
    C->>S: GET /.well-known/oauth-authorization-server
    S-->>C: the realm's sign-in and token endpoints, registration_endpoint .../mcp-oauth/register
    C->>S: POST /mcp-oauth/register (its callbacks)
    S-->>C: 201, client_id safelearn-mcp, no secret
    C->>K: open the authorization URL (client safelearn-mcp, PKCE, loopback port 33418)
    B->>K: the instance's usual login
    K-->>C: code -> access token + offline refresh token (audience safelearn-mcp)
    C->>S: POST /mcp initialize (Bearer access token)
    S->>K: introspection (as the confidential client safeLearn), cached up to 60 s
    S-->>C: capabilities, instructions
    C->>S: tools/list, tools/call, prompts/list ...
```

- **Discovery.** `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp` serve the
  same protected resource metadata (RFC 9728): `resource` is `MCP_RESOURCE_URL`, the only authorization server is the
  instance itself. Keycloak ignores the RFC 8707 `resource` parameter clients send; the token names the MCP client
  through the client's audience mapper instead, which is what the endpoint checks.
- **Authorization server metadata.** `/.well-known/oauth-authorization-server` and `/.well-known/openid-configuration`
  serve the realm's own metadata with the instance as `issuer`, its own `registration_endpoint` and `none` as the only
  token endpoint authentication; sign-in, token and revocation stay the realm's URLs, so no password, code or token
  passes through safeLearn. While the realm cannot be read the answer is `503`.
- **Registration hands out the existing client.** `POST /mcp-oauth/register` (RFC 7591, `middlewares/mcp/registration.js`)
  answers every well-formed registration with `MCP_CLIENT_ID`, without a secret. Nothing is created or stored, in
  safeLearn or in Keycloak, whose own registration stays closed. A body that is no JSON object or larger than 16 KB, or
  one without `redirect_uris`, gets `400`. Which callbacks are accepted is decided by the realm's client at sign-in, so
  a new tool needs its callback added there. Keycloak matches the loopback port literally, so Claude Code is told to
  use port 33418.
- **The issuer.** Keycloak adds `iss=<realm>` to the answer of a sign-in, while a tool knows the instance as issuer; one
  that compares the two (RFC 9207) refuses. The client therefore leaves `iss` out, with a setting that Keycloak 27
  removes - see [Keycloak](docs-keycloak.md#mcp-client) before upgrading.
- **The gate.** A token is accepted while Keycloak's introspection says it is active, it has not expired, and its
  `aud` names `MCP_CLIENT_ID` - a token another application of the same realm was issued is refused with `401`. A
  browser session cookie is never looked at. Introspection results are kept by the token's SHA-256 until the token
  expires, never longer than a minute, so a revoked session stops working within that minute.
- **Roles.** A verified token's claims become a request-like object (`middlewares/mcp/auth.js` `mcpRequestFor`) that
  the permission code reads like a browser session: client roles, directory groups from the `ldap` claim, the
  display name, admin - by the same function (`fullRoleSet`). The teacher view is fixed; there is no student view on
  this path. A verified caller who acts as neither teacher nor admin gets `403` and the message that the endpoint is
  for teachers.
- **Stateless.** Each request gets a fresh `McpServer` and transport; no `Mcp-Session-Id` is kept, so a redeploy
  loses nothing. Methods other than `POST` answer `405`.
- **`/ai` and the start.** `/ai` is open Markdown with everything a client needs, and "verbinde https://htl.dev" is
  enough: an unauthenticated `GET /` that is not a browser's navigation (`Sec-Fetch-Mode: navigate`) gets the whole
  guide with `200` - Markdown, or for a request accepting HTML a small page with the guide and a refresh into the
  login. Browsers are redirected as before; every unauthenticated answer carries `Link: </ai>; rel="help"`.

## Tools

Every tool is an adapter over what the browser route calls - the same service function, the same teacher gate,
the same class scope (a record of a class the teacher is not entered in is one there is none of), the same effects
(live views, the students' streams). Where a route held logic inline, it was extracted into a function both share
(`exam/actions.js`). Exam tools exist only while the exam module is on.

| Tool | Changes data | Like |
| --- | --- | --- |
| `list_files`, `read_file`, `search_corpus` | no | the navigation tree, an embed's reading of a note, `GET /search`. `read_file` returns frontmatter properties and the text without hidden blocks and `%%` comments; `variant` (`practice`/`exam`) is the exam-variant switch |
| `check_references` | no | `GET /admin/api/references`, the page **References**: wiki links that are ambiguous or dead as of the last scan, and - with the exam module - the stored handout paths of the teacher's classes that name no page, with the pages of the same file name. A dead link carries `suggestions`, up to five pages whose name or title reads like it; they are guesses. An LLM calls it after it moved or added files, and repairs links in the teacher's local copy |
| `correct_handout_path` | yes | `PUT /exam/api/references/handout` - the button "Use this page" of the page **References**: stores a page of the same file name in place of a stored handout path that names none, in every state of a test |
| `get_question_format`, `list_categories` | no | `GET /exam/pool/import/format`, `GET /exam/api/pool/categories` |
| `check_questions` | no | `POST /exam/api/pool/imports/check` |
| `import_questions` | yes | `POST /exam/api/pool/imports` - all or nothing, marked not reviewed, recorded under the teacher |
| `get_question` | no | `GET /exam/api/pool/questions/:id` - the editor's fields as JSON (texts as stored HTML), its `version`, the tests not yet begun in the teacher's classes |
| `update_question` | yes | `PUT /exam/api/pool/questions/:id` - the editor's save: the version named, fields left out kept, a save is a review, tests not yet begun follow |
| `list_questions`, `list_imports` | no | `GET /exam/api/pool/questions` (plus a type filter), in the order of the category tree from top to bottom, `GET /exam/api/pool/imports` |
| `set_question_state` | yes | `POST /exam/api/pool/questions/:id/retire`, `…/revive`, `…/reviewed`, `…/category` - for a list of questions, all or nothing |
| `manage_category` | yes | `POST /exam/api/pool/categories`, `PUT …/:id`, `DELETE …/:id` |
| `delete_question` | yes, destructive | `DELETE /exam/api/pool/questions/:id` - `tests` confirms how many tests not yet begun lose it |
| `undo_import` | yes, destructive | `DELETE /exam/api/pool/imports/:id` |
| `list_courses`, `list_tests`, `get_test` | no | `GET /exam/api/tests`, `GET /exam/api/tests/:id` - per question of a written test its `attempts`, `changedInPool` and earlier `versions` |
| `preview_test` | no | the test preview, as text: the questions in order, correct answers marked |
| `create_test` | yes | `POST /exam/api/courses/:id/tests`, `…/offline-tests` - an offline test with `handoutA` and no `name` is named by its handouts and follows them (`nameFromHandout`) |
| `update_test`, `copy_test`, `set_test_variables` | yes | `PUT /exam/api/tests/:id`, `POST …/:id/copy`, `PUT …/:id/variables` - a `name` given to an offline test stops it following its handouts, an empty one makes it follow again |
| `delete_test` | yes, destructive | `DELETE /exam/api/tests/:id` - a written test only for an admin |
| `discard_test` | yes, destructive | `POST /exam/api/tests/:id/discard` - `attempts` confirms how many results go |
| `correct_test_question` | yes | `POST /exam/api/tests/:id/questions/:testQuestion/correction` - takes a pool correction over into a written test as a new version for the attempts still to come; `treatment` (`graded`, `corrected`, `credited`) and `earlierWeight` for the earlier version, `weight` for the new one; every attempt is graded again |
| `set_question_version` | yes | `PUT /exam/api/tests/:id/questions/:testQuestion/version` - an earlier version's `treatment` and `weight` (0-10) |
| `create_sitting`, `start_sitting`, `extend_sitting`, `update_sitting` | yes | `POST /exam/api/tests/:id/sittings`, `…/sittings/:id/start`, `…/extend`, `…/extend-start`, `…/extend-writing`, `PUT …/sittings/:id` |
| `end_sitting`, `delete_sitting` | yes, destructive | `POST /exam/api/sittings/:id/end`, `DELETE …/sittings/:id` |
| `reschedule_sitting` | yes, destructive | `POST /exam/api/sittings/:id/reschedule` - deletes the attempts, an admin's once there are any |
| `get_sitting_state` | no | `GET /exam/api/sittings/:id/live` - a writing participant with `count`, `closed` and `later` (questions of the test, closed, waiting for later), `reopened`, what a teacher opened again (with the earlier submission and its points, if there was one), and `reopenable`, whether a question can still be opened again; opening a question again is done in the live view only |
| `get_results`, `get_gradebook` | no | the test's sittings and board-solution shares, the column evaluation; `GET /exam/api/courses/:id/gradebook` - with the curriculum's `legalCompetences` and `legalCoverage` (per legal competence `all`, `some`, `none` or `empty`, for the course and per student; derived, never a grade); a homework column carries its `handout` (path, `resolves`, `visibleFrom`, `served`, `variables` with `auto`/`missing`, `missing`, `classReadable`) |
| `set_grade_scale` | yes | `PUT /exam/api/courses/:id/scale` - the course's own scale; every column's grades follow |
| `create_column` | yes | `POST /exam/api/courses/:id/assessments` - any hand-entered kind (test, short test, presentation, project, a project's `+`/`-` column, participation, homework, and the three exams `determinationexam`, `requestexam` and `teacherexam`, which take `mode` - `counts` or `replaces` - and `categories`, the categories covered, counting with all of them when left out); tests come from `create_test`; a homework also takes `handout` (corpus path), `visibleFrom` and `variables`, set with the column so a refused one creates nothing; every kind but a project's `+`/`-` column takes `competences`, ids of the course's curriculum the column assesses by its own tick |
| `update_column` | yes | `PUT /exam/api/assessments/:id`, `PUT /exam/api/columns/:id/handout`, `PUT /exam/api/tests/:id/competences` - `competences` replaces the column's own ticks, also those of an online test's column (`test-<id>`), never what comes from the curriculum; a homework's `handout` (null removes it, the file stays), `visibleFrom` and `variables` with the rest in one step; `CLASS`, `DATE`, `DUE_DATE` and, while the homework has an assignment, `REPO_LINK` refused; these arguments on another kind `400` |
| `delete_column` | yes, destructive | `DELETE /exam/api/assessments/:id` - `results` and `notes` confirm what goes, a project's counting its `+`/`-` columns; an offline test's column is refused |
| `check_results` | no | the plan of `set_results` without writing: before and after per student, notes, problems by `results[i].field`; an entry of an exam takes `competences`, what this student was examined in |
| `set_results` | yes (idempotent) | `PUT /exam/api/assessments/:id/results/:username` for up to 200 students at once, all or nothing; the students' streams are told |
| `release_column` | yes | `PUT`/`DELETE /exam/api/assessments/:id/release` - shows a test, short test or homework column's results and notes to the students; other kinds `409` |
| `release_test` | yes | `PUT`/`DELETE /exam/api/tests/:id/release` - the same for an offline test's column, by the test |
| `get_project` | no | `GET /exam/api/projects/:id` - a project's handouts (one group each), its variables with `CLASS`, `DATE` and `DUE_DATE` filled by the module, its run and its groups by username; another kind of column `409` |
| `set_project_handouts` | yes | `POST`/`PUT`/`DELETE /exam/api/projects/:id/handouts…` - the handouts as an ordered list of 1-10 corpus paths, all or nothing; position N keeps group N, students of a removed group go to group 1; a file the class can read already is named in `classReadable` |
| `set_project_groups` | yes | `PUT /exam/api/projects/:id/groups`, `POST …/groups/distribute` - `groups` (group number → usernames, all or nothing, those not named keep theirs) or `distribute: "even"` |
| `set_project_variables`, `set_project_planned_start` | yes | `PUT /exam/api/projects/:id/variables`, `PUT …/planned-start` - `CLASS`, `DATE` and `DUE_DATE` are refused; the planned start only fills `DATE` until the first start |
| `start_project`, `end_project` | yes | `POST /exam/api/projects/:id/start`, `…/end` - start refused without a handout, with one not found or a value missing; the students see their group's handout from the start until the end |
| `copy_project` | yes | `POST /exam/api/projects/:id/copy` - a new, not started project in a course weighing projects (another class or the same), with the handouts in order and the set values; no groups, `+`/`-` columns or results |
| `list_years`, `list_classes`, `get_class`, `get_course`, `search_directory` | no | `GET /exam/api/years`, `…/years/:id/classes`, `…/classes/:id` (no photos), `…/courses/:id`, `…/directory/…` |
| `create_year`, `update_year`, `set_current_year` | yes | `POST /exam/api/years`, `PUT …/:id` (the name), `PUT …/:id/dates` (`update_year` with `startsOn`, `summerStartsOn`, `endsOn`; semester moves need `confirm`), `POST …/:id/current` |
| `delete_year` | yes, destructive | `DELETE /exam/api/years/:id` |
| `close_year` | yes, destructive, admin | `POST /exam/api/years/:id/close` |
| `create_class`, `rename_class`, `set_class_teachers`, `propose_next_classes`, `create_next_class` | yes, admin | the class routes of the school-year page |
| `delete_class` | yes, destructive, admin | `DELETE /exam/api/classes/:id` |
| `update_roster`, `refresh_names` | yes, admin | `POST /exam/api/classes/:id/roster`, `DELETE …/roster/:username`, `POST …/names` - only students the directory holds |
| `create_course`, `update_course` | yes | `POST /exam/api/classes/:id/courses`, `PUT /exam/api/courses/:id`; `lessons` as `PUT …/:id/lessons` |
| `delete_course` | yes, destructive | `DELETE /exam/api/courses/:id` |
| `get_calendar` | no | `GET /exam/api/calendar?year=\|class=\|course=` - the time off a level sees, each entry with its level and `name`, and its `events` (level, dates, kind, name); for a class or course also the dated lessons from `from` to `to` (default today and the 27 days after, at most 366 days) with `cancelled` and `cancelledBy` |
| `set_time_off` | yes | `PUT /exam/api/calendar?…` - marks a range off or clears it on one level (`yearId` an admin's), periods on a single date only, `kind` other than `free` on the school's level only; the same call twice changes nothing; answers the level's entries |
| `set_event` | yes | `PUT /exam/api/calendar/events?…` - marks a range of whole days with a kind of event (`matura-written`, `matura-oral`, `grade-deadline` on a single date, `other`) or clears that kind in it on one level (`yearId` an admin's); time off and other kinds stay; the same call twice changes nothing; answers the level's events |
| `fill_holidays` | yes, admin | `POST /exam/api/years/:id/holidays` - sets the federal state (`region`) and fills in the year's public holidays and school holidays |
| `list_curricula`, `get_curriculum` | no | `GET /exam/api/curricula`, `GET /exam/api/curricula/:id?line=` - `list_curricula` with the number of `lines`, the `defaultLine`, the number of competences of that line and of legal competences; `get_curriculum` shows one line (German *Vorlage*) and names it in `line` - the one of `lineId`, the line or the own planning of the class `classId`, else the default line -: the `legalCompetences` (name, `description` = the regulation's sentence, `subjectMatter`, `source`, `semester`), the line's competences each with its `legalId` and `label` (`1.2`), per block what it `covers`, and each item's ticks in that line, an online test's derived ones apart; a presentation carries `testRequired`, `questions`, `category`, `expectedCategory` and `testHint`, the curriculum `testSlidesWithoutQuestions` `get_curriculum` carries per block `offered`, `used` and, for the line shown, `left`, `taken` and `place`, and `missing`, the competences of that line no used block covers |
| `set_curriculum` | yes; the frame an admin's | the curriculum's page as a whole: creates one, or replaces a curriculum's name, `fullName`, blocks and items; all or nothing. The lines, their competences, links and ticks stay as they are; a block that goes takes its links with it. A teacher who is no admin changes the items of an existing curriculum alone: a call that changes a name or a block's title, grade, semester, number or order is refused (403) and names each part. A presentation's item takes `testRequired` (left out: the mark stays as it is). For the names alone: `rename_curriculum` Each block takes `offered`: a teacher adds, changes and removes offered blocks with it, an admin also the school's standard |
| `set_planned_setup` | yes | `PUT /exam/api/curricula/:id/planned` - the settings of one planned piece of graded work for every class: a page by `path` or an online test by `setupId`; only what is sent changes |
| `set_legal_competences` | yes (idempotent), admin | the curriculum's legal competences as a whole, in order: `id` keeps one, an entry without `id` adds one, and one that is left out is removed - its competences and their ticks stay, without a legal competence; all or nothing |
| `set_competences` | yes, destructive; the line's owners, an admin, or for a class who teaches the subject there | the competences of one line (`lineId`) or of one class's own planning (`classId` with `curriculumId`) as a whole, in order: `id` keeps one, an entry without `id` adds one, and one that is left out is removed from the line with its links and its ticks on pages and online tests (`removed` with `pageTicks` and `columnTicks`; the gradebook's ticks go only when no other line holds it); `legalId` names a competence's legal competence, `null` none, left out keeps it; the answer carries the `line`, each `label` and, for a class, `cutLoose`; all or nothing. A write for a class that follows a line cuts it loose: it is planned for itself from then on |
| `set_block_competences` | yes (idempotent); as `set_competences` | `PUT /exam/api/curricula/:id/covers` - replaces the competences one block covers in a line (`lineId`) or in a class's own planning (`classId`); a block of another curriculum and a competence the line does not hold are refused; answers the links and the number of `ticks` that went with a removed link |
| `set_competence_ticks` | yes (idempotent); as `set_competences` | `PUT /exam/api/curricula/:id/ticks` for many items at once, in a line (`lineId`) or a class's own planning (`classId` with `curriculumId`): per page (`path`) or online test (`title`) the full list of its own competences; a competence none of the item's blocks covers in the line is refused with the blocks; all or nothing |
| `delete_curriculum` | yes, destructive, admin | `DELETE /exam/api/curricula/:id` - the courses that used it have none afterwards |
| `rename_curriculum` | yes (idempotent), admin | a curriculum's `name`, `fullName` or both, and nothing else of it |
| `list_lines` | no | `GET /exam/api/curricula/:id/lines` - the lines (German *Vorlage*) of one curriculum or of all: `id`, name, curriculum, owners, `copiedFrom`, `default`, the numbers of its competences and of the blocks it places elsewhere than the school, and the classes that follow it in the caller's scope; a class's own copy is not listed |
| `create_line` | yes | `POST /exam/api/curricula/:id/lines` - a line with a `name`, empty or with `copyOf` a copy of a line of the same curriculum; the caller becomes its owner. `regulationId` names the regulation it belongs to, needed where the curriculum holds several; a copy into another one puts each competence under the counterpart of its legal competence and names in `unlinked` what has none |
| `update_line` | yes (idempotent); the line's owners, an admin | `PATCH /exam/api/lines/:id` - its `name`, its `owners` as a whole, or both; a refusal names the owners; only an admin leaves a line without an owner |
| `delete_line` | yes, destructive; the line's owners, an admin | `DELETE /exam/api/lines/:id` - refused for the default line and for a line a class follows, naming the classes |
| `set_default_line` | yes (idempotent), admin | `PUT /exam/api/curricula/:id/default-line` - the line every class follows that chose none, per regulation of the curriculum; `lineId: null` for none, with `regulationId` where the curriculum holds several |
| `get_lesson_log` | no | `GET /exam/api/courses/:id/plan` - a course's lesson log (*Lehrstoff*) for its year or the weeks from `from` to `to` |
| `set_lesson_log` | yes | the lesson log's page: writes the entries of the lessons named and the notes of the weeks named; all or nothing |
| `list_programmes`, `get_programme` | no | `GET /exam/api/programmes`, `GET /exam/api/programmes/:id` - the study programmes, one with its subjects (each a curriculum with the weekly lessons of the grades 1 to 5) and its classes of the current year in the caller's scope |
| `set_programme` | yes (idempotent), admin | `POST /exam/api/programmes`, `PUT /exam/api/programmes/:id` - a programme as a whole: name, `code`, `source` and every subject in the order of the table of lessons; all or nothing. `tableId` names the table of lessons where the programme holds several |
| `start_regulation` | yes, admin | `POST /exam/api/regulations` - starts a regulation (German *Verordnung*) for the classes that start grade 1 in `year` or later: a copy of the newest table of lessons of `programmeId`, of the newest legal competences of each of `curriculumIds`, or both, all or nothing. Without `confirm` it stores nothing and answers what it would create, which other programmes hold a curriculum, and the classes it concerns (`withoutLine`, `keepLine`) |
| `update_regulation` | yes (idempotent), admin | `PATCH /exam/api/regulations/:id`, `PATCH /exam/api/programme-tables/:id` - the starting year of one regulation (`regulationId`) or table (`tableId`), between its neighbours'; without `confirm` only the classes it changes something for |
| `delete_regulation` | yes, destructive, admin | `DELETE` on the same two - refused for a first one and for a regulation a line belongs to, naming the lines and classes; without `confirm` only what would go |
| `delete_programme` | yes, destructive, admin | `DELETE /exam/api/programmes/:id` - no curriculum is deleted |
| `get_class_curriculum` | no | `GET /exam/api/programmes/:id/board`, `GET /exam/api/programmes/:id/lines/:line/board`, `GET /exam/api/classes/:id/curriculum?date=` - the board of a programme (`programmeId`: the school's standard), of a line (`lineId`) or of a class (`classId`): every block with where it stands and where the school has it (`label` as `5 WS`), per subject its lines and, for a class, `follows` (the line, or `own` with `since` and `copiedFrom` for a class planned for itself) and the `proposed` lines, the needs and which stand before what they need, for a class what is held and assessed by `date`, and what the caller may change; with `curriculumId` also that subject's legal competences and the competences of the layer shown (none for the school's standard) Per subject also `left`, the blocks the layer leaves out, and `offers`, the offered blocks it does not take; `unusedNeeds`, the needs for a block the layer does not use; with `curriculumId` the `missing` competences |
| `set_class_block` | yes (idempotent) | `PUT /exam/api/classes/:id/curriculum/blocks/:block` - places a block for one class in a `grade` and `semester`, or with `school: true` returns it to the school's place; cuts a class that follows a line loose (`cutLoose`); an admin's, or a teacher's who teaches the subject in that class |
| `set_line_block` | yes (idempotent); the line's owners, an admin | `PUT /exam/api/programmes/:id/lines/:line/blocks/:block`, `PUT .../blocks/:block/use` - the same for a line, for every class that follows it. Both tools take `use`: `true` takes an offered block (in `grade` and `semester`, else where it is meant for) and teaches a block left out again, `false` gives an offered block back and leaves a block of the school's standard out; the answer says `used`, the competences `missing` by it and the needs it leaves open (`openNeeds`) |
| `set_line_pages` | yes (idempotent); the line's owners, an admin | `PUT /exam/api/curriculum-blocks/:id/use`, `PUT /exam/api/programmes/:id/lines/:line/blocks/:block/pages` - what a line uses of the pages and online tests of one block: `items` (`{ path }` or `{ setupId }`, 1 to 200) and `use` - `true` takes an offer and uses a page left out again, `false` gives an offer back and leaves a page of the standard out; all or nothing, a page the block does not hold is refused and named; the answer says per item `offered`, `used` and `reason` |
| `set_class_pages` | yes (idempotent) | `PUT /exam/api/classes/:id/curriculum/blocks/:block/pages` - the same for one class; cuts a class that follows a line loose (`cutLoose`); an admin's, or a teacher's who teaches the subject in that class |
| `create_block` | yes | `POST /exam/api/curricula/:id/blocks` with `offered` - adds an offered block (German *Angebot*) to a curriculum, meant for a `grade` and `semester`; every teacher |
| `update_block` | yes, destructive with `offered` and `confirm`; an offered block every teacher, the school's standard and `offered` an admin | `PATCH /exam/api/curriculum-blocks/:id`, `PUT .../move`, `PUT .../offered` - a block's `title`, `grade` and `semester`; `offered: false` makes an offered block one of the school's standard, `offered: true` the reverse, which answers without `confirm` the lines and classes that would stop teaching it (`stops`) and changes nothing |
| `delete_block` | yes, destructive; every teacher | `DELETE /exam/api/curriculum-blocks/:id` - removes an offered block; refused while a line or a class takes it, naming them, and for a block of the school's standard |
| `set_class_line` | yes, destructive with `confirm` | `PUT /exam/api/classes/:id/curriculum/subjects/:curriculum/line` - lets a class follow a line of one curriculum. With `from` (a day) from that day on: the line followed so far stays for the time before, as it stood, nothing is lost and nothing is confirmed; the answer holds the class's stretches and the counts of the comparison. Without `from` for the whole stretch that holds today: for a class planned for itself it answers, without `confirm`, what the class would lose and changes nothing, and with `confirm` drops the class's copy; the same right as `set_class_block` |
| `compare_class_line` | no | `GET /exam/api/classes/:id/curriculum/subjects/:curriculum/comparison?line=&from=` - the comparison of a takeover: per legal competence what the class had and what the line expects (`assessed`, `ahead`, `open`), and the blocks open, held already and not taught by the line; for a line and a day before a change, or without them for the class's last change; for every teacher who sees the class |
| `check_competence_floor` | no | `GET /exam/api/programmes/:id/coverage` for a programme; for one curriculum the same derivation (`floorOfCurriculum`) - what is below the floor "at least one competence per legal competence": per teachers' line and per class planned for itself `withoutCompetence` and `notCarried` (with the competences and the unused blocks that cover them, `left` or `notTaken`); with `programmeId` also `outside` per legal competence and `summary`; exactly one of `programmeId` and `curriculumId`; for every teacher |
| `check_coverage_forecast` | no | `GET /exam/api/programmes/:id/coverage` (`forecast`) for a programme, `GET /exam/api/classes/:id/coverage-forecast` for one class - what a class of the current school year covers by its end: per subject `legal` with `state` (`covered`, `toAssess`, `noForecast`, `notTaught`), `notAssessed` and, not taught any more, `blocks` with `reason` and `later`; `courses` with `lessonPlan` and `lessonsLeft`; `earlier` and `unknownGrades`; exactly one of `programmeId` (with `summary`) and `classId` (with `curriculumId` for one subject); for every teacher, for the classes they see |
| `move_class_line_change` | yes | `PUT /exam/api/classes/:id/curriculum/subjects/:curriculum/line/from` - moves the day of the last change of a class's line, within the limits a change has; the same right as `set_class_line` |
| `take_back_class_line_change` | yes, destructive | `DELETE /exam/api/classes/:id/curriculum/subjects/:curriculum/line/change` - takes the last change of a class's line back; when the class was planned for itself since, it answers without `confirm` what goes and changes nothing; cannot be undone |
| `set_block_needs` | yes (idempotent), admin | `PUT /exam/api/curriculum-blocks/:id/needs` - the blocks a block needs, as a whole; a circle is refused and named |
| `set_done_earlier` | yes | `PUT /exam/api/courses/:id/plan/done-earlier` - marks pages and online tests of the course's curriculum, or all of a block, as done earlier in this course, or unmarks them |
| `set_not_done` | yes | `PUT /exam/api/courses/:id/plan/not-done` - marks pages and online tests of the course's curriculum as not done, on purpose, in this course, or unmarks them; the class keeps following its line |
| `shift_lesson_log` | yes | `PUT /exam/api/courses/:id/plan/shift` - push or pull from a lesson on, in its column or across all |
| `list_lesson_plans` | no | the lesson plans (*Stoffplanung*) of one curriculum or of all: id, name, curriculum, lessons a week, lessons per semester and the courses of the current year that chose each, in the caller's scope |
| `get_lesson_plan` | no | `GET /exam/api/forecasts/:id` - one lesson plan by `lessonPlanId`: name, curriculum, lessons a week and both semesters' lessons with their entries |
| `set_lesson_plan` | yes | the lesson plan's page as a whole: by `lessonPlanId` replaces lessons a week, both semesters' lessons and, when sent, the name; with `curriculumId` and `name` creates one; all or nothing |
| `create_assignment` | yes, only with a submission platform | `POST /exam/api/assessments/:id/assignment`, `…/assignment/retry` - creates the missing assignment of a homework, project or offline test column (optional `template`), or sends a failed or out-of-date one again; a created one `409` |
| `set_assignment_closed` | yes, only with a platform that closes assignments | `PUT /exam/api/assessments/:id/assignment/window` - closes (`closed: true`) or reopens a column's assignment for new acceptances, as the teacher's switch; a platform failure leaves it out of date (`stale`) with the reason, never refuses; no assignment or a closed year `409` |
| `retry_project_teams` | yes, only with a platform that keeps teams | `POST /exam/api/projects/:id/teams/retry` - sends a project's failed or out-of-date group assignments again, then brings its group teams in line with its groups; no group assignment `409` |
| `sync_roster` | yes, only with a platform that syncs rosters | `POST /exam/api/courses/:id/submission/roster/plan`, `…/roster/apply` - without `apply` the plan of a bound course (lines grouped as link, invite, fillIn, accepted, resend, needsYou, left, and a `planId` for 15 minutes), with `apply`, `planId`, `untick` (line ids) and `picks` (`{ lineId: username }` for needsYou rows) it applies it; never removes a row, member or invitation; an unknown or expired plan `409` |
| `begin_photo_import`, `get_photo_import`, `confirm_photo_import`, `discard_photo_import` | yes (`get_…`: no), teacher with `student-images`: the own classes, an admin every class | the photo import page, see below |
| `get_conventions` | no | the instance's conventions for teaching material, see below |
| `list_skills`, `get_skill_bundle` | no | see below |

The server instructions name every tool marked destructive as one that cannot be undone - taken from the
annotations, so a new tool is named without a list to keep - and add the working rules: check results before
entering them, a course's scale moves all its grades, a release shows results to students, class tools are an
admin's, photos never travel in tool arguments, and `get_calendar` is read before a date for a test is proposed.
They tell the client to call `get_conventions` before it writes or looks for teaching material.

**The photo import** never passes an image through a tool. `begin_photo_import` returns a one-time upload URL
(`POST /exam/api/photo-imports/<token>`, valid 15 minutes, bound to the teacher who started it). The client sends the
WebUntis export file there straight from disk; the route is mounted ahead of every browser session and authorized by
the token alone, reads up to 20 MB, checks each photo as the page does and matches the names once. The import is
held in memory - nothing is stored, and it is gone after a restart - until `confirm_photo_import` stores the matched
photos plus the ambiguous ones chosen, in one transaction. Every answer gives counts per class and, for ambiguous
photos, candidate usernames; never a name or an image. An import started by a teacher who is no admin matches only
the students of that teacher's classes (on a roster of a class they are entered in), so photos of other classes count
as unmatched; `confirm_photo_import` asks the caller's classes again and is refused with `403`, storing nothing, when a
photo to be stored is no longer within them.

Every tool carries `readOnlyHint` and `destructiveHint`. A call the route would answer with `400`, `403`, `404`,
`409` or `422` comes back as a tool result with `isError: true`: the message, then one `field: message` (or
`line N: message`) line per problem. Nothing has changed and the session stays usable.

**A course's lessons** (`docs-exam-module.md`, A Course's Timetable): `get_course` returns `lessons`, each with
`weekday` (1 Monday to 5 Friday), `period`, its clock times `start` and `end`, the teacher, `mine`, `label` (the
display name, or `null`) and `title` (the name to show). `update_course` takes `lessons` and replaces the calling
teacher's own as a whole; an empty list removes them, leaving it out changes none, and one invalid lesson refuses
the call. Without `SCHOOL_PERIODS` the list is empty and entering a lesson is refused.

**The school calendar** (`docs-exam-module.md`, The School Calendar): `get_calendar` takes exactly one of `yearId`,
`classId`, `courseId`. Its `entries` are what that level sees - the school's, a class's, and for a class also its
courses' - each with `level`, `fromDate`, `toDate`, `fromPeriod`/`toPeriod` (null at an open end, both null for whole
days), `kind` (`holiday`, `vacation`, `free`), `code` for a filled-in holiday, `label` and `name`, the label or else the
holiday's name in the caller's language. For a class or a course it adds `lessons`: one per date, period, course and
teacher, with the clock times and `cancelled`, `cancelledBy` naming the entry that wins (the lowest level). The core
skills `generate-test` and `generate-shorttest` read it before they propose a date. `set_time_off` is the browser's
one write: `from`, `to`, optional `fromPeriod`/`toPeriod`, `off`, `label` and `kind` (`holiday`, `vacation`, `free`;
`free` without one, and the only one a class or a course takes); a class or course the caller does not see is not
found, the school's level of a teacher who is no admin `403`, a closed year `409`, a range outside the year, periods
over two days or a kind other than `free` below the school `400`. An admin enters a school-autonomous day as `vacation`. Its `events` are what the level sees of the events (`calendar-events`): each with `level`,
`fromDate`, `toDate`, `kind` (`matura-written`, `matura-oral`, `grade-deadline`, `other`) and `name`, the name it was
given or else its kind's in the caller's language. `set_event` marks or clears one kind of event: `from`, `to`, `kind`,
`on` and `label`, with the rights and refusals of `set_time_off`; a grade deadline over more than one date is `400`. A
level holds one event per kind and day. An event cancels no lesson; an assistant points out a test it proposes after
the grade deadline of its semester.

**What an assistant wrote is marked.** What `set_curriculum`, `set_planned_setup`, `set_lesson_plan`,
`edit_lesson_plan` and `set_lesson_log` add or change is kept with the user, the time and that it came through a tool. On
its page every teacher, the one in whose name it was written included, sees it as **New** or **Changed** since their last
visit, "by an assistant". Entries sent again with the same content stay unmarked, so replacing a whole record marks only
what differs. No tool answers these marks, and reading a record over MCP is no visit.

**Names.** The tools carry the names a teacher sees: a **curriculum** (*Lehrplan*), its **lesson plan** (*Stoffplanung*,
the expected course of the year, which the code and the routes call the forecast) and a course's **lesson log**
(*Lehrstoff*, its dated lessons, which the routes call the plan). *Breaking since planning-names-and-tabs:* the course's
tools were `get_lesson_plan`, `set_lesson_plan` and `shift_lesson_plan` and are now `get_lesson_log`, `set_lesson_log`
and `shift_lesson_log`; the curriculum's were `get_forecast` and `set_forecast` and are now `get_lesson_plan` and
`set_lesson_plan`. There are no aliases. `get_forecast` and `set_forecast` are unknown tools now, and a call of
`get_lesson_plan` or `set_lesson_plan` with a course's arguments (`courseId`) is refused for the missing `curriculumId`
before anything is read or written. Answers name the forecast's fields `lessonPlan…`; `update_course.forecast` is
`showLessonPlan`, `curriculum.hasForecast` is `hasLessonPlan`. A client lists the tools on every connect, so only skills
stored with it carry old names; the core skill `generate-forecast` became `generate-lesson-plan`.

*Breaking again since several-lesson-plans:* a curriculum holds any number of named lesson plans, and a course chooses
one. `get_lesson_plan` takes `lessonPlanId` instead of `curriculumId`; `set_lesson_plan` takes `lessonPlanId` (overwrite)
or `curriculumId` with `name` (create), and refuses `curriculumId` alone, both ids, or neither, changing nothing. The new
`list_lesson_plans` lists them. `update_course` takes `lessonPlanId` (`null` for none) instead of `showLessonPlan`;
`get_course` returns `lessonPlan` (`{ id, name }` or `null`) instead of `showLessonPlan`, and `curriculum.lessonPlans`
(`[{ id, name }]`) instead of `curriculum.hasLessonPlan`. Copying, renaming and deleting a lesson plan are done on its
page; over MCP a copy is `get_lesson_plan` followed by `set_lesson_plan` with `curriculumId` and a new `name`.

**Test slides** (`docs-exam-module.md`, Curricula): a presentation (`PRES`) marked `testRequired` stays a page item and
learning content; `set_curriculum` writes the mark with the item (`true` or `false`; on any other kind `true` is refused at
its item) and leaves it alone where the field is missing. Reading, a presentation carries `testRequired`, `questions` (the
usable questions of its pool category), `category` (`{ id, path }` or null) and `expectedCategory` (where the category
would be), and - while it is no test slide and the curriculum has competences - `testHint`, the ids of the competences a
test of it would assess that nothing assesses yet. `get_lesson_plan` carries the same on presentation entries. In
`get_lesson_log` a presentation's entry carries `slide`: these fields with `error` (required, no questions, and the course
weighs online tests), `test` (`{ id, kind, name, href }` once the course has the slide's test), `offer` (`onlinetest`,
`shorttest` or `test` on a held entry while the page's button is offered) and `unweighed`; the test's sitting carries
`slidePath`. No tool creates the test: it is the teacher's button on the held presentation.

**Done earlier** (`docs-exam-module.md`, The Lesson Log): `get_lesson_log` carries `doneEarlier`, what the course did before
this school year - `pages` (paths) and `onlineTests` (`setupId`, `title`), those of its curriculum in its order.
`set_done_earlier` takes `courseId`, `done` (true marks, false unmarks) and either `blockId` - every page and online test
the block holds now - or `items`, each `{ path }` or `{ setupId }`; all or nothing, and it answers `doneEarlier` as it is
afterwards. It is refused in a closed year, for a course without a curriculum, for what is no page or online test of it,
and for graded work the course has created already. What is done earlier is left out of the `lessonPlan` entries a lesson
shows, and `get_gradebook` tells a competence only such items would assess in `missing.coveredEarlier` instead of
`missing.notAssessed`; a legal competence's coverage names those it rests on as `earlier`.

**Not done, on purpose** (`docs-exam-module.md`, The Lesson Log): `get_lesson_log` carries `notDone`, shaped as
`doneEarlier`: what this course leaves out on purpose. `set_not_done` takes `courseId`, `items` (each `{ path }` or
`{ setupId }`; it takes no block) and `done`; all or nothing, and it answers `notDone` and `doneEarlier` as they are
afterwards. A page carries one of the two marks: setting one takes the other away, in `set_not_done` and in
`set_done_earlier`. It is refused in a closed year, for a course without a curriculum, for what is no page or online test
of the blocks the course is shown, for graded work the course has created already, and for a page the course's line does
not use (`unusedItems`), naming the page and the reason. Unlike `set_class_pages` it does not cut the class loose from its
line. What is not done is planned as what is done earlier - left out of the `lessonPlan` entries a lesson shows, no graded
work, no test of a test slide - but says nothing of the class: `get_class_curriculum` counts such a page on neither side
of a block's `held` and names it in the block's `notDone` (`path` or `setupId`, `title`, `year`), `compare_class_line`
lists it in `blocks.notDone` (per block `items`) and counts it in `counts.notDone`, it makes no block open, and
`get_gradebook` tells no competence as covered earlier because of it. A lesson that holds the page as held wins over the
mark. `get_lesson_log` also carries `takenOffers`: the offers of the course's blocks its line takes (`blockId`, `block`,
`path` or `setupId`, `name`, `offered: true`, `used: true`) - they count as any page and are the optional part of their
block.

**Assessed earlier** (`docs-exam-module.md`, The Gradebook): results of earlier school years count. `get_gradebook`
tells in `missing.assessedEarlier` the competences the course owes that no column of it assesses and that a column of the
same class assessed in an earlier school year, each with `id`, `year` and `class`: they are not among
`missing.notAssessed`, and only the students without a result of their own are missing them. `missing.studentsEarlier`
names per student what they are assessed in by a result of an earlier school year and not in the course - by their
username, whatever class the result was made in -, with `year` and `class` and no value, points or note. A legal
competence's coverage names the competences that count so as `earlierYear`. With `students: false` the answer holds the
course's part alone; a closed school year tells none of it.

**A class's line holds from a day** (`docs-exam-module.md`, The Curriculum Board): `get_class_curriculum` carries per
subject `follows.history`, the class's stretches (`from`, `until`, the line or `own`, `copiedFrom`, `ended` with
`copiedAt`). For a class with more than one stretch it also carries `earlierSemesters` (the semesters an earlier line
draws), blocks with `ofLine` where such a line drew them, `changes` (the days) and `open`, the blocks today's line
teaches before the change that the class has not held. `compare_class_line` answers the comparison of a takeover,
`set_class_line` with `from` makes the change, `move_class_line_change` and `take_back_class_line_change` correct the last
one. A write into a semester of an earlier line (`set_class_block`, `set_block_competences` with `classId`) is refused
with the day that stretch ended. Every day is written `YYYY-MM-DD`.

**The floor** (`legal-competence-floor`, `docs-exam-module.md`, Coverage): in every line each legal competence needs at
least one competence, and a block the line uses has to cover one of them. `check_competence_floor` answers what is below
it for a study programme (`programmeId`: every subject in the order of the table of lessons, with `summary` and `outside`
per legal competence) or for one curriculum (`curriculumId`). Each teachers' line (`id`, `name`, `owners`, `default`,
`classes`, `followed`) and each class planned for itself today (`classId`, `name`, `lineId`, `copiedFrom`) carries
`withoutCompetence` and `notCarried`; under `notCarried` each competence names the blocks that cover it and are not used
(`left`, `notTaken`), or none. One carried competence is enough. Both lists empty means the line meets the floor: that is
how an assistant knows it is done after `set_legal_competences`, `set_competences` and `set_block_competences`. Nothing is
refused below the floor, nothing is stored, and the tool says nothing of what a class has held or assessed.

**The coverage forecast** (`coverage-forecast`, `docs-exam-module.md`, Coverage): `check_coverage_forecast` answers, as
seen from today and up to the end of the current school year, which legal competences a class covers. The first state that
holds: `covered` (one of its competences assessed with a result, or covered earlier), `toAssess` (something held, or
planned in a coming lesson), `noForecast` (a course chose no lesson plan, or the instance has no periods) and `notTaught`
(none of these). Only `notTaught` is a warning; it names per block the reason `noRoom` (with `semesters`), `over`,
`notDone` or `notPlanned`. A class the caller does not see is refused as one that does not exist, a class of another
school year with the reason. Nothing is stored and nothing is changed.

**Offers among the pages of a block** (`block-page-offers`): within a block a page or an online test is part of the
standard or an offer. `get_curriculum` carries on each `offered` and `used` - whether the line shown counts it; without a
line, what the school's standard uses - and, when it is not used, `reason` (`left`: a page of the standard the line leaves
out, `notTaken`: an offer it does not take). `get_class_curriculum` with `curriculumId` carries the same as `pages` on
each block of that subject (`path` or `setupId`, `name`, `offered`, `used`, `reason`), and its `held` counts only the
pages the layer uses, as `compare_class_line` does for the compared line. `get_lesson_log` lists `unusedItems`, the pages
and online tests of the course's blocks its line does not use (`blockId`, `block`, `path` or `setupId`, `name`, `offered`,
`used: false`, `reason`): they are not among what is not planned yet, create no graded work and ask for no test.
`set_curriculum` takes `offered` per page and online test, from every teacher: left out, an item of a page the block
holds already stays what it is, and a new one is part of the standard; a line's choice stays for a page the block still
holds. An offer counts for a course only once the line its class follows takes it: `set_line_pages` (the line's owners,
an admin) and `set_class_pages` (which cuts a class loose that still follows a line) take and leave pages; nothing is
removed by either.

**Grades** (`docs-exam-module.md`, Curricula): a curriculum is one subject over all its grades, 1 to 9. Every block of
`get_curriculum` and `set_curriculum` carries a `grade` beside its `semester`; `set_curriculum` refuses a block without
one and keeps a block's id under its title, so a course keeps what it took in. A legal competence carries the regulation's
`grade` (required in `set_legal_competences`) and, where the school teaches it elsewhere, `taughtGrade` and
`taughtSemester` (null: as the regulation; `taughtGrade: null` takes the assignment back). Its `number` is a string by
grade, `5.1`. A competence carries its own `grade` (null: it follows its legal competence; required for one without a legal
competence), the `taughtGrade` that results, the `requiredGrade` of the regulation and `shift` (`forward`, `back` or null);
its `label` (`5.1.3`, without a legal competence `4.–.1`) never changes with an assignment. At most 24 legal competences
stand in a grade of the regulation, and at most 24 competences are taught in a grade. `list_curricula` names each
curriculum's `grades`; `get_curriculum` with `grade` answers one grade as its page shows it - its blocks, its lesson plans,
the competences taught in it and every other one a block of that grade covers, in the line shown. A lesson plan belongs to a grade: `set_lesson_plan` takes
`grade` when it creates one, `list_lesson_plans` and `get_lesson_plan` name it, and it changes only while no course uses
the plan. A course works on the grade of its class, the leading digit of the class's name (`get_course` `grade`, null
without one): `curriculum.lessonPlans` are those of its grade, `update_course` refuses a lesson plan of another grade, and
the gradebook's `missing.notAssessed` and `legalCoverage` are limited to the competences the course owes.
A block counts for a course once the course's class teaches it in the course's grade: where the line (German *Vorlage*)
the class follows places it (`set_line_block`), or, for a class planned for itself, where `set_class_block` sets it for
the class over all its school years; there is no taking in for one course. The competences a course owes are those the
blocks it is taught cover in that line (`set_block_competences`); a class that follows no line owes none. `get_lesson_log` names the course's `grade`,
the blocks its class moved into that grade as `movedIn` and those of the grade it teaches elsewhere as `moved` (each with
`blockId`, `title`, `grade`, `semester` and `school`, the school's place), and `classBoard`, the class's board, or null for
a class without a study programme; a lesson plan's entry of a block the class has in another grade carries `otherBlock`
and no `planned`. A semester is told as `4 SS` or `5 WS`, never as `4.1`.

**Curricula and lesson logs** (`docs-exam-module.md`, Curricula and The Lesson Log): `get_curriculum` returns
the `blocks` in order, each with `grade`, `semester`, `title` and `items` - a page (`path`, `name`, `materialKind`, `note`, `dead`),
a `text` or a divider - and `usedBy`. `set_curriculum` sends the whole curriculum; to transfer a Markdown curriculum the
client reads it, maps every linked page to its corpus path and sends the blocks in order. A refusal names every refused
part, nothing is stored. `get_lesson_log` returns `columns`, `weeks` (Monday, `notes`, `tasks` - homework and project bricks that found no
lesson -, sittings outside the lessons with `movable`, and per column the dated lesson with `cancelled`, `cancelledBy`,
its sittings and `entries`; a page or text entry carries `held`, `continued`, `reachedTo` ("up to") and `continuedFrom`
("from"), an entry of `kind` `task` is a homework's or project's hand-out or due brick with
`role`, `taskKind`, `taskId`, `name` and `dueDate`, placed by the server), `orphans`,
`curriculum`, `infoPage` and `next`. `set_lesson_log` gives each lesson named by `date` and `period` exactly the `entries`
sent (a page by `path` with an optional `note`, a `text`, or a task brick as `{ task, role }`), a page or text optionally
with `held`, `continued`, `reachedTo` and `continuedFrom` (held only in a lesson on or before today; a lesson-level `held`
is refused with a pointer to the entries: held is a mark of an entry, and held entries stay put when the log is shifted); a
brick is never made or removed this way, only moved: one standing in a lesson named has to be named again there or in
another named lesson, and a call that leaves one out or names an unknown one stores nothing; each week named by its Monday gets the
`notes` sent; nothing else changes. `shift_lesson_log` takes `date`, `period`, `direction` (`push`, `pull`) and `scope`
(`column`, `all`). Both change dates as moving a brick on the page does: a task brick moved onto a lesson of another date, today
or later, sets the due date or the hand-out day (a project's planned start), the hand-out day is always the
date of the lesson its brick stands in, dates that would cross move along by about 7 days - the hand-out onto a lesson that
takes place, today or later and before the due date -, a move without such a lesson is refused with the task's name, and the
deadline on the submission platform follows. Their `moved` names each homework and project whose dates changed, `{ id, kind,
name, visibleFrom, dueDate }`, `visibleFrom` null without a hand-out day. `update_course` takes `curriculumId` and `infoPage` (a corpus path, `null` removes it), and `get_course`
returns them with `nextLesson`. Without `SCHOOL_PERIODS` there are no lesson logs; `get_lesson_log` says so.

**Lesson plans** (`docs-exam-module.md`, The Lesson Plan): a curriculum holds any number of them, each named uniquely
within it. `list_lesson_plans` (optionally `curriculumId`) returns each with `id`, `name`, `curriculum`, `perWeek`,
`lessons` (`first`, `second`) and `courses`. `get_lesson_plan` (`lessonPlanId`) returns `name`, `curriculum`, `perWeek`
and `semesters`, each with its `lessons` in order (`id`, `number`, `entries` - a page with `path`, `name`,
`materialKind`, `note`, `dead`, or a `text`, each with `originId`, the entry of another lesson plan it was copied from).
`set_lesson_plan` takes `lessonPlanId` or `curriculumId` with `name`, optionally `name` to rename, `lessonsPerWeek` (1 to
10), and `firstSemester` and `secondSemester`, each a list of `{ entries }` (an empty list is a free lesson); it
replaces both, all or nothing, the refusal naming each part (`firstSemester[3].entries[0]`, `name`). Entries a lesson log
took over from the old lesson plan stay. `update_course` takes `lessonPlanId` (one of the course's curriculum's, `null`
for none; another curriculum's is refused, and a new `curriculumId` clears it unless `lessonPlanId` names one of the new
curriculum's); `get_course` returns `lessonPlan` and `curriculum.lessonPlans`, and `get_curriculum` its `lessonPlans` with
their courses. For a course that chose a lesson plan, `get_lesson_log` returns `usesLessonPlan` and `lessonPlan`, per open
lesson the `lessonPlan` entries it shows (with `lessonPlanEntryId`) and `lessonPlanLesson` (`semester`, `number`); an
entry of the lesson log taken over from a lesson plan carries `lessonPlanEntryId`, the entry it came from or, for a copy,
its original, so it counts in every copy. And `deviation` (`semester`, `tookPlace`,
`reached`, `behind` - negative when ahead -, `unfit`, and `semesters`). The core skill `generate-lesson-plan` derives a
lesson plan from the curriculum, the length of a lesson and the pace of earlier years' lesson logs, asks whether to create
a new one or overwrite which, shows it as a table and writes it with `set_lesson_plan`.

**Graded work from planning** (`docs-exam-module.md`, Graded work from planning): in `get_curriculum`, `get_lesson_plan` and
the curriculum's items a page of kind HW, STST, MTST or PROJ and an online test (`kind` `onlinetest`, `title`, `setupId`)
carry `graded` (the type), `setup` (`template`, `durationMinutes`, `lengthDays`, an online test's `units`) and `readiness`
(`ready`, `open` with the `key` of each missing thing). `set_curriculum` takes an online test as `{ kind: "onlinetest", title,
categoryIds }` and any of them with `setup`; settings not sent stay. `set_planned_setup` changes one item, `newPath`
its file. A lesson plan entry is an online test by `itemId` (or `setupId`). In `get_lesson_log` a lesson plan entry or a waiting
entry (`kind` `planned`, `waiting` the reason) carries `planned` (`kind`, `title`, `readiness`, an online test's `units` as
`[{ categoryId, name, questions }]`); a created one's task brick or sitting carries `graded` and `readiness`. `set_lesson_log`
with a `lessonPlanEntryId` creates it and answers `homework`, `created` and `waiting`; `{ waitingEntryId }` keeps a
waiting entry of a lesson written anew. For an online test with `questions-missing` the client asks the teacher for the scope
before it writes questions (skill `generate-online-test-questions`).

*Worked example: moving a Markdown table of lessons over.* A class file holds the year as a table (`| KW | Datum | Thema |`)
and the subject's curriculum as a list of links. The client reads both with `read_file`, finds each linked page's corpus
path with `search_corpus`, and shows the teacher the curriculum it will write; after they agree, one `set_curriculum`
creates it. It then reads the course's lesson log with `get_lesson_log` (columns, dated lessons, cancelled ones), maps each
row of the table to the lesson of that date and column, shows the mapping, and writes it with one `set_lesson_log` -
the entries of lessons already taught with `held: true`. A refused part names the row to fix; nothing was stored. Finally
`update_course` sets `curriculumId` and the `infoPage` the class file's remaining text was moved into, and
`check_references` finds links that still point at the old file.

**The submission platform** (`docs-exam-module.md`, Submission Platform) adds to the tools only while the instance
has one. `update_course` takes `binding` (`{ org, classroom }`, checked against GitHub first; `null` unbinds) and
`get_course` returns it; `create_column` (homework, project) and `create_test` (offline) take `assignment` (default
on in a bound course) and `template`; `copy_test` and `copy_project` take `assignment` for the target course; their
results, `get_gradebook`, `get_test` and `get_project` carry the column's `assignment` (state, slug, accept link,
reason of a failure) and, with a platform that closes assignments, its `window` (`closed`, `since`, `by` - `auto` for
the server -, `byServer`, `dirty`); `delete_column` and `delete_test` name the `assignmentSlug` that stays in
Classroom 50. Without a platform none of these arguments exists - a call naming one is refused as unknown - and no
result carries the field; without the close capability there is no `window` and no `set_assignment_closed`.
With a platform that keeps teams (Classroom 50), a project's assignment can be one for groups: `create_column`
takes `assignmentKind` (`individual`, `team` - one link, one team per project group -, `team_per_group` - one
assignment per handout), `create_assignment` takes `kind` and, for `team_per_group`, `templates` (a template per
handout number); `set_project_handouts` creates each added handout's assignment in `team_per_group` and names the
`assignmentSlugs` of removed ones that stay; `get_project` carries the assignment's `kind`, its `groups` (each
handout's own assignment and link) and `teams` - per group the team (slug, state, error, `members`, `notManaged`,
`drift`), `onTeam` (username and login) and `waiting` (usernames without a linked account) - and
`retry_project_teams` repeats a failed sync. Without the teams capability none of these arguments exists and no
result carries `teams`.
The token never appears in a tool's answer or error.

**The corpus is never written by the server.** There is no tool for it. The client writes new or corrected files
into the teacher's local copy - for secureLectures the local copy of the Nextcloud share - and the instance picks
them up through the sync as always.

## Skills

The instance is the source of the Claude skills that target it.

- **Core skills** live in the repository's `skills/` (moved from `htl-claude`) and ship with the image, so a skill
  always matches the server it describes: `generate-presentation`, `generate-exercise`, `generate-test`,
  `generate-shorttest`, `generate-homework`, `generate-handout`, `generate-online-test-questions`,
  `translate-material`, `generate-lesson-plan` (a curriculum's lesson plan from the pace of earlier years, written with
  `set_lesson_plan`), `maintain-material` (repairing links and stored paths, renaming a page with its links, taking over
  finished material), `import-student-photos` (the photo import above; it carries a copy of
  `tools/webuntis-photos.js`, which `test/mcp-skills.test.js` keeps identical).
- **Instance extensions** live in a folder the deployment mounts read-only at `SKILLS_DIR`, apart from the corpus so
  no skill is ever rendered as a page. A shared catalogue a skill keeps up to date (`check-da-aba`'s
  `ABA-Regelkatalog.md`) is edited in that share, never in an installed copy, which the next update replaces. secureLectures keeps `check-da-aba`, `grade-da`, `grade-tests` and
  `download-classroom` in a Nextcloud folder `secureLectures-skills` beside its `secureLectures` share.

A skill is a folder in the Agent Skills layout: `SKILL.md` with `name` (equal to the folder name) and `description`
front matter, plus any files. A folder without a valid `SKILL.md` is skipped, and an extension named like a core
skill is skipped in favour of the core skill; both are logged once. The folders are re-read on every listing, so an
edit to an extension shows without a restart.

They go out three ways: as MCP prompts (the current `SKILL.md`), their files as resources
`skill://<core|instance>/<name>/<path>`, and as installable copies - `list_skills` answers the manifest
`{ name, set, description, version }` with `version` the SHA-256 over the skill's sorted file paths and contents,
and `get_skill_bundle` answers every file (text as `utf8`, anything else as `base64`) plus `.safelearn-skill.json`
naming the instance and version. The server instructions tell the client to compare its `~/.claude/skills/` with the
manifest on connect: replace a copy of this instance whose version differs, leave an equal one, never touch a folder
without the origin file, and offer - not force - new ones. A copy of this instance whose name the manifest no longer
lists, because the skill was renamed or retired (`generate-forecast`), is named to the teacher with an offer to delete
it, never deleted unasked.

### The instance's conventions

Where teaching material lies, how files are named and how the question pool is laid out belongs to the instance, not
to the core skills. An instance states it in one optional file, `CONVENTIONS.md`, directly in its skills folder
(`SKILLS_DIR`). The tool `get_conventions` answers `{ instance, conventions }` with the text as it is at that moment,
so an edit shows on the next call. Without the file - or when it is empty or cannot be read, which the log names
once - `conventions` is `null` and a `note` says that the skills' defaults apply. The file is never offered as a
skill, a prompt or a resource.

The reader is an LLM, so the file is prose with tables and examples. The core skills refer to these headings; a
missing one means the skill's default for that part:

| Heading | States |
| --- | --- |
| `## Material` | folder, name pattern, the kinds with their codes, numbering |
| `## Class issues` | the dated files for one class |
| `## Code` | where starter code and final code go |
| `## Question pool` | a unit's category path, the number of questions per unit |
| `## Working files` | where input and intermediate files lie |

Every core skill that writes or looks for material carries the same section "Where files go", which
`test/mcp-skills.test.js` keeps identical: read the conventions, let them win over the skill's default folders and
names, show the teacher the full target path before writing. For a page's default name - `(<position>) <Title> (<KIND>).md`,
see [Names of Pages and Folders](docs-material-names.md) - and for what happens to existing links when a file name is
already taken, it points at the one text `skills/generate-presentation/names-and-links.md`. The check and build scripts accept a file of any name
in any folder; what they need (class, date, group, number) comes from an option, the document itself, or the
default name.

The core skills' `.md` files are never served as pages: the `.md` handler leaves `skills/` to the catch-all.

**Skills carry no credentials** (the server hands every file to every teacher, and an extension folder is a
share). A skill that needs a login ships only `env/<skill>.env-template`; the values live on the teacher's computer
in `~/.config/safelearn/env/<skill>.env` (mode 600), indexed by `~/.config/safelearn/env/ENV.md` - the same layout
`js-cms-gui-v2` uses in `ai/env/`. On first use the skill copies the template, adds the row to `ENV.md` and asks the
teacher to fill in the values; it never takes a password in chat. The loader never offers a `*.env` file or a hidden
file, so a credential dropped into a skill folder by mistake stays on the instance. The instance's own pages need
no login at all: a skill reads them through `read_file` (`check-da-aba` reads htl.dev's `Thesis - Info` that way).

## Setting up a client

`/ai` holds the exact steps; in short:

- **Claude Code:** `claude mcp add --transport http --scope user <name> https://htl.dev/mcp --callback-port 33418`,
  then `/mcp` → the server → `Authenticate`.
- **VS Code (Copilot):** add an `http` server with the URL.
- **Claude app:** `Settings` → `Connectors` → `Add custom connector`, the URL, nothing else.

A tool that asks for a client id gets `safelearn-mcp` without a secret (Claude Code: `--client-id safelearn-mcp`). Tools
set up that way before the instance offered registration keep working, at most after one new sign-in.

## How long a connection lasts, and ending it

The client's refresh token is an offline token (`offline_access` is a default scope of `safelearn-mcp`) that expires
only after 365 days without use. A teacher who uses the tools at least once a year never signs in again.

- **The teacher:** the realm's account console → `Applications` → `safelearn-mcp` → `Remove access`. The next call is
  answered with `401`, within the minute the endpoint may still hold the introspection.
- **An admin:** `Users` → the user → `Sessions` → sign out the offline session.
- **The client only:** Claude Code `/mcp` → the server → `Clear authentication`; this forgets the token locally but
  does not end it at the instance.

**Tokens in the vendor's cloud.** With the Claude app, the offline token is held by Anthropic's servers, not on the
teacher's computer, for up to 365 days without use; whoever holds it can act as that teacher. This is the same
trade-off accepted for the kanban board; a teacher who stops using the connector removes its access as above.

## Keycloak

The client is committed as a partial import, [`keycloak/safelearn-mcp-client.json`](keycloak/safelearn-mcp-client.json), the same for every realm; [Keycloak](docs-keycloak.md#mcp-client) says how to import it.

## Checks

- `test/mcp-endpoint.test.js` - the switch, metadata, registration, gate, cache, roles, teachers only, the protocol, prompts and
  resources, `/ai`.
- `test/mcp-tools.test.js` - the error shape, the corpus tools, the exam tools against a fresh database, annotations.
- `test/mcp-skills.test.js` - the core skills' layout, their shared section "Where files go", their scripts on files
  of any name, the loader's rules, the instance's conventions, versions, bundles.
- `test/mcp-instance.test.js` - a running instance with `MCP=on`: redirect and pointer at `/`, the open documents,
  a session cookie and a foreign token refused, `skills/` never rendered.
- `test/deployment-config.test.js` - the three values and the read-only skills mount reach the container.
