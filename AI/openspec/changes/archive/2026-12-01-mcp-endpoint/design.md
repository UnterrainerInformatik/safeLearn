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
A bare address has to be enough, as with kanban (decided by Gerald): a teacher tells Claude Code "verbinde https://htl.dev" and nothing else. kanban gets there because its start is always a `200` page that names `/ai`; safeLearn's start redirects into the login server-side, which hides any hint. So an unauthenticated `GET /` is decided by the fetch metadata: a browser's navigation (`Sec-Fetch-Mode: navigate`, sent by every current browser, by no LLM tool) is redirected as before; every other request gets `200` with the **whole `/ai` guide** - as Markdown, or, when it accepts HTML (Claude Code's fetch does), as a small HTML page with the guide as text, `<link rel="alternate" href="/ai">` and a `<meta refresh>` into the login, so a browser without fetch metadata still lands at the login at once. Every unauthenticated answer carries `Link: </ai>; rel="help"`. One fetch of the address is enough; `/ai` stays the documented address.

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
