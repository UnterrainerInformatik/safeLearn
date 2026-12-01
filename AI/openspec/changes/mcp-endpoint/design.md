## Context

safeLearn is one Express process (`app.js`) behind Keycloak (`middlewares/keycloak-middleware.js`, browser sessions via `openid-client`/Passport). One route already accepts bearer tokens instead of a session: `GET /api/admin/directory/search`, registered ahead of `checkAuthenticated`, verifying the caller with Keycloak introspection under the `safeLearn` confidential client (`verifyCallerIdentity`, `resolveCallerRoles` in `middlewares/directory-service.js`). The Obsidian plugin obtains those tokens through a browser login against a public client configured per vault (`plugin-directory-auth`).

The exam module (`exam/`, SQLite) holds question pool, import, tests, sittings, results and gradebook, each with routes under `/exam/api/…` gated to a session acting as a teacher. The Markdown corpus is mounted read-only in secureLectures (`/app/data/secure-lectures/md:/app/md:ro`) and edited through the Nextcloud on babylon5.

The stand-alone skills live in `HTL-LEO-WMC/htl-claude`: workflows in `.claude/skills/<name>/SKILL.md`, shared rules in `skills/<name>/`, per-teacher project folders `<kürzel>/<name>/`. `generate-online-test-questions` already fetches `question-import-format.md` from the server by hand.

The reference implementation is `kanban.elite-zettl.at` (`~/source/cms/java/kanban`, `docs/mcp.md`): Streamable HTTP at `/mcp`, `401` + protected resource metadata (RFC 9728) pointing at the Keycloak realm, pre-registered public client `cms-kanban` with PKCE and fixed loopback port 33418 (Keycloak matches the port literally), an audience mapper because Keycloak ignores RFC 8707 `resource`, no DCR, open `/ai` page for "Lies … und verbinde dich". Checked end to end with Claude Code, VS Code and the Claude app.

## Goals / Non-Goals

**Goals:**
- "verbinde Dich mit https://htl.dev" in Claude Code is enough to get to the browser login; afterwards Claude acts as that teacher.
- Same rights through MCP as in the browser, enforced by the same code paths.
- One source for the skills that target safeLearn, versioned with the server; instance extensions maintained in the instance's share.

**Non-Goals:**
- Writing the `md/` corpus from the server (decided: the client writes locally into the Nextcloud-synced folder).
- Student-facing MCP use.
- Dynamic client registration or Client ID Metadata Documents.
- Tools beyond the foundation set (question editor, seating, photos, attempt corrections, DA/test grading against submissions).

## Decisions

### D1 Transport: official SDK, stateless Streamable HTTP inside the Express app
`@modelcontextprotocol/sdk` `StreamableHTTPServerTransport` mounted at `/mcp` in `app.js` before `checkAuthenticated`, like the directory search. Stateless mode (a fresh server per request, no `Mcp-Session-Id` state held) because sessions are in a `MemoryStore` anyway and nothing in the tools needs server-side conversation state; it also survives restarts on redeploy.
*Alternative*: a separate MCP process calling the REST routes - rejected, it duplicates auth and doubles the deployment.

### D2 Auth: pre-registered public client per realm, introspection, audience check
Exactly the kanban pattern. A public client `safelearn-mcp` in each realm (`unterrainer` for htl.dev, the demo realm for safeLearn), standard flow + PKCE S256, redirect URIs `http://localhost:33418/*`, `http://127.0.0.1:33418/*`, `https://claude.ai/api/mcp/auth_callback`, `https://claude.com/api/mcp/auth_callback`, `https://vscode.dev/redirect`, `offline_access` as a default scope with client `Offline Session Idle` of 365 days (a connection lasts as long as it is used at least once a year, as with kanban; decided by Gerald), an audience mapper adding `safelearn-mcp` to `aud`, and the client roles/LDAP group mappers the `safeLearn` client already carries so role resolution sees the same claims. The endpoint verifies with the existing introspection (`safeLearn` confidential client), then requires `aud ∋ MCP_CLIENT_ID`. Introspection results are cached by token hash until `exp`, capped at 60 s, so a revoked session ends within a minute.
The realm's DCR endpoint exists but anonymous registration is blocked by Keycloak's default trusted-hosts policy; opening it would let anyone register clients, so no DCR. The client id therefore travels in the `claude mcp add` line (`--client-id safelearn-mcp --callback-port 33418`), which `/ai` spells out.
*Alternative*: safeLearn as its own OAuth authorization server proxying to Keycloak (with DCR) so even the client id is unnecessary - rejected for now: a token store, signing keys and a second login surface for little gain over one copy-paste line. Recorded as an option if the `/ai` route proves insufficient.

### D3 Roles: the session-free variant of the existing resolution
`resolveCallerRoles` already turns introspected claims into roles for the directory search; it becomes the single function for MCP too, extended to produce the full role set `hasRoles` uses (client roles, LDAP groups, the normalized name, admin). Tools get a request-like context `{ user, roles }` so existing service functions that expect `req.user` are called unchanged. No student view exists on this path.

### D4 Tools are adapters over services, not over HTTP
Each tool calls the function behind the browser route (exam services, `obsidian.js` maps and `removeForbiddenContent`, the corpus search, the import's check/import functions). Where a route holds logic inline, the logic is first extracted into a function the route and the tool share - that refactor is part of this change and keeps both paths identical. Errors map from the services' status/field shape to `isError` results (as kanban does).
Foundation tools (names final in implementation):
- read: `list_files`, `read_file`, `search_corpus`, `get_question_format`, `list_categories`, `list_courses`, `list_tests`, `get_test`, `get_sitting_state`, `get_results`, `get_gradebook`, `list_skills`;
- write: `check_questions`, `import_questions`, `create_test`, `create_sitting`, `start_sitting`, `extend_sitting`, `end_sitting`.
Annotations: `readOnlyHint` on reads, `destructiveHint` on `end_sitting`.

### D5 Corpus stays client-written
`read_file` returns the filtered source and the file's path relative to `md/`. The instructions tell the client that the teacher's local copy (secureLectures: the Nextcloud sync folder) is where edits go, and to ask the teacher for that folder once. The server's watcher then picks the synced file up and live-reloads, as today.

### D6 Skills: two roots, three ways out
- Core: `skills/<name>/` in the safeLearn repo (Agent Skills layout: `SKILL.md` + files; the rules from `htl-claude/skills/<name>/` move in beside it), baked into the image.
- Extensions: `SKILLS_DIR` (default `/app/skills-instance`), mounted read-only; in secureLectures from `/app/data/secure-lectures/skills` (a Nextcloud folder `secureLectures-skills` of its own: the `secureLectures` share is the corpus itself, so the skills cannot sit inside it without being rendered). Re-read on each listing (it is small), so edits need no restart.
- Out: (1) MCP prompts `<name>` with the `SKILL.md` body, files as resources `skill://<set>/<name>/<path>`; (2) `list_skills` → manifest `{ name, set, description, version }` with `version` = SHA-256 over the sorted file paths and contents; (3) `get_skill_bundle(name)` → all files as text/base64 entries the client writes to `~/.claude/skills/<name>/`, plus a `.safelearn-skill.json` with instance URL and version. The instructions tell the client to run the manifest comparison on connect.
Skills that refer to per-teacher folders (`<kürzel>/<skill>/`) keep working locally; the core skills are edited to ask for the teacher's working folder instead of assuming the `htl-claude` layout.
*Alternative*: keep `htl-claude` as source and pull it into the server - rejected (decided by Gerald): a skill must match the server version it describes.

### D7 Discovery for "verbinde Dich mit https://htl.dev"
`/ai` is open Markdown (endpoint, client id, port, the `claude mcp add` line, `/mcp` → Authenticate, VS Code and Claude app steps). For the bare address: an unauthenticated `GET /` currently redirects to the login; it additionally sends `Link: </ai>; rel="help"` and, for a request whose `Accept` does not prefer `text/html`, a short Markdown body pointing to `/ai` with `200` instead of the redirect. Browsers (which send `Accept: text/html…`) keep the redirect unchanged. Claude Code's fetch reads the body; if a tool does not surface it, "Lies htl.dev/ai und verbinde Dich" is the documented fallback.

### D8 Credentials of skills: templates travel, values stay on the teacher's machine
A skill never carries a credential: the server hands its files to every teacher, and an extension's folder is a Nextcloud share. A skill that needs one ships `env/<skill>.env-template` (the keys, with comments, no values); the real file lives on the teacher's computer at `~/.config/safelearn/env/<skill>.env` (mode 600, never printed, never in the working folder or a share), indexed by `~/.config/safelearn/env/ENV.md` - one row per file: what it gives access to, its variables, which skill reads it. The layout is the one `js-cms-gui-v2` uses in `ai/env/` (decided by Gerald). On first use the skill copies the template, adds the row and asks the teacher to fill the values in; it never takes a password in chat. The loader never offers a file named `*.env` or a dotfile, so a real credential dropped into a skill folder by mistake does not leave the instance.
A login to the instance itself is never needed: a skill reads the instance's pages through the MCP tools (`check-da-aba` reads htl.dev's `Thesis - Info` with `read_file` instead of logging in with Claude's own account).
*Alternative*: credentials in the working folder or in the skill folder - rejected, both are synced or distributed.

### D9 Keycloak client as a realm import
The `safelearn-mcp` client is committed as a partial-import file (`keycloak/safelearn-mcp-client.json`), the same for both realms, imported in the admin console (`Realm settings` → `Action` → `Partial import`). A check keeps it in line with D2 (public, PKCE S256, the redirect URIs, `offline_access` default, 365 days offline idle, the audience mapper, the `ldap` claim in access token and introspection).

## Risks / Trade-offs

- [Introspection per call adds latency] → cache by token hash until `exp`, max 60 s.
- [Tokens of the Claude app are held by Anthropic] → same accepted trade-off as kanban; documented on `/ai`; revocation via the account console. The offline refresh token lives up to 365 days without use; a teacher who stops using it revokes it in the account console (`Applications` → `safelearn-mcp` → `Remove access`), an admin under the user's sessions.
- [Write tools act on real exams] → no tool that corrects or deletes written attempts; `end_sitting` marked destructive; every action recorded under the teacher as in the browser.
- [Service refactors behind routes may change browser behavior] → extraction only, covered by the existing content/browser checks plus tests per extracted function.
- [Fixed port 33418 already taken locally by kanban's Claude Code callback?] → Claude Code binds the port only during a login, so two servers on the same port do not clash unless both log in at the same moment.
- [Extension skills are content edited in a share] → only teachers get them, the server never executes them; a broken one is skipped with a log line.

## Migration Plan

1. Keycloak: create `safelearn-mcp` in the demo realm and in `unterrainer` (via the admin console or the directory-service client, which holds `manage-clients`); export into the repo's realm import data where one exists.
2. safeLearn: ship with `MCP` off by default; switch on in the safeLearn demo deploy, verify, then in secureLectures (`MCP=on`, `MCP_CLIENT_ID`, `MCP_RESOURCE_URL=https://htl.dev/mcp`, skills mount), merge per the sync order, confirm a deploy run starts for HEAD.
3. Move the core skills from `htl-claude` into `skills/`; then, in `htl-claude`, replace them by a note pointing to the instance (follow-up there).
Rollback: `MCP` off; the rest of the instance is untouched.

## Resolved Questions

- Instance extensions of secureLectures: `check-da-aba` (the ABA-portal tooling), `grade-da`, `grade-tests`, `download-classroom`. No LDAP tooling.
- Connections last months: offline tokens, 365 days idle (D2).
