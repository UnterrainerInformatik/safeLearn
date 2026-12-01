## 1. Keycloak and configuration

- [x] 1.0 Commit `keycloak/safelearn-mcp-client.json` as a partial import for both realms (D9) and a check that holds it to D2
- [x] 1.1 Create the public client `safelearn-mcp` in the demo realm (PKCE S256, redirect URIs per D2, `offline_access` default scope, Offline Session Idle 365 days, audience mapper, the role/group mappers of the `safeLearn` client); verify with a manual auth-code login that the token's `aud` holds `safelearn-mcp` and carries the same role claims as a browser token
- [x] 1.2 Same client in realm `unterrainer` (htl.dev); verify the same way with Gerald's account, and that a refresh with the offline token works without a browser
- [x] 1.3 Read `MCP`, `MCP_CLIENT_ID`, `MCP_RESOURCE_URL`, `SKILLS_DIR` at start-up; endpoint off with a log line naming any missing value or `AUTH=none`; unit test for each refusal case
- [x] 1.4 Add `@modelcontextprotocol/sdk` to `package.json`; verify `npm ci` and a bare server import succeed on Node 26

## 2. Endpoint, discovery and identity

- [x] 2.1 Serve the protected resource metadata at both `.well-known` paths (open, only with MCP on); test the document's `resource` and `authorization_servers`
- [x] 2.2 Bearer gate for `/mcp`: `401` + `WWW-Authenticate` with `resource_metadata`; introspection via `verifyCallerIdentity`, audience check, cache by token hash until `exp` capped at 60 s (D2); tests for missing, expired, foreign-audience and valid tokens, and for a session cookie without bearer
- [x] 2.3 Extend `resolveCallerRoles` to the full role set of a browser session (client roles, LDAP groups, normalized name, admin) and build the tool context `{ user, roles }` (D3); test that a demo teacher's MCP roles equal their browser roles
- [x] 2.4 Teacher/admin gate after verification: `403` with the teacher-only message for anyone else; test with a demo student
- [x] 2.5 Mount the stateless Streamable HTTP transport at `/mcp` ahead of `checkAuthenticated` (D1), server info and instructions (corpus rule, skill check, which tools write); test `initialize` and `tools/list` with a demo-teacher token
- [x] 2.6 `/ai` Markdown page (endpoint, client id, port 33418, `claude mcp add … --client-id safelearn-mcp --callback-port 33418`, `/mcp` → Authenticate, VS Code and Claude app steps, revocation); unauthenticated `GET /` sends `Link: </ai>; rel="help"` and, without `text/html` in `Accept`, a short Markdown pointer with `200` (D7); tests: browser `Accept` still redirects, plain fetch gets the pointer

## 3. Tools

- [x] 3.1 Error mapping from service status/field errors to `isError` results; unit test with a `409` and a field `400`
- [x] 3.2 Corpus tools `list_files`, `read_file` (filtered with `removeForbiddenContent`, path relative to `md/`), `search_corpus`; tests: hidden file refused, hidden block absent, no write path exists
- [x] 3.3 Extract the question import's check/import and format generation into functions shared by route and tool where they are inline; `get_question_format`, `list_categories`, `check_questions`, `import_questions`; verify the existing `question-import` checks still pass and an MCP import is all-or-nothing and marked unreviewed
- [x] 3.4 Extract where needed and add `list_courses`, `list_tests`, `get_test`, `create_test`; test that a test created through MCP looks the same in the browser as one created there
- [x] 3.5 `create_sitting`, `start_sitting`, `extend_sitting`, `end_sitting` (`destructiveHint`), `get_sitting_state`; test that a start through MCP reaches the live view's event stream and is recorded under the teacher
- [x] 3.6 `get_results` and `get_gradebook` read-only; test against a finished demo sitting
- [x] 3.7 Annotations on every tool (`readOnlyHint`/`destructiveHint`); a test lists all tools and asserts each carries one

## 4. Skills

- [x] 4.1 Create `skills/` in the repo and move the core skills from `htl-claude` (`.claude/skills/<name>/SKILL.md` plus `skills/<name>/` rules and assets): `generate-presentation`, `generate-exercise`, `generate-test`, `generate-shorttest`, `generate-homework`, `generate-handout`, `generate-online-test-questions`, `translate-material`; rewrite their paths to "the teacher's working folder" and let `generate-online-test-questions` use `get_question_format`; verify each folder has valid `SKILL.md` front matter
- [x] 4.1a Create the Nextcloud folder `secureLectures-skills` beside the `secureLectures` share and move the extensions there in the same layout: `check-da-aba`, `grade-da`, `grade-tests`, `download-classroom`; credentials per D8 (`env/<skill>.env-template`, values in `~/.config/safelearn/env/`), `check-da-aba` reading htl.dev through `read_file` instead of Claude's account; verify each has valid `SKILL.md` front matter and no credential
- [x] 4.1b Loader leaves out `*.env` files (hidden ones already); unit test with a real `.env` beside its template (D8)
- [x] 4.2 Skill loader over core + `SKILLS_DIR` (layout check, collision rule, re-read per listing), manifest with SHA-256 versions; unit tests for collision, missing `SKILL.md`, version change on file edit
- [x] 4.3 Prompts per skill and `skill://` resources; `list_skills` and `get_skill_bundle` incl. `.safelearn-skill.json`; test with a temporary extensions folder that an edit shows on the next listing without restart
- [x] 4.4 Instructions text for the on-connect comparison; manual check in Claude Code: a stale local copy gets replaced, an unchanged one is left

## 5. Deployment and docs

- [x] 5.1 `Dockerfile` copies `skills/`; `deploy/docker-compose.yml` and the pipeline carry the new env values (MCP off by default); extend `test/deployment-config.test.js` for the values and the read-only skills mount
- [x] 5.2 Update `AI/architecture.md` (routes, auth, component map) and add `docs-mcp.md` (developer view, setup per client, revocation, token trade-off)
- [x] 5.3 Switch on in the safeLearn demo deployment; end-to-end in Claude Code: "verbinde Dich mit <demo URL>" → browser login → list courses, import a question file, start and end a demo sitting
- [x] 5.4 secureLectures: `MCP=on`, `MCP_CLIENT_ID=safelearn-mcp`, `MCP_RESOURCE_URL=https://htl.dev/mcp`, the `secureLectures-skills` folder synced on babylon5 (find where the corpus share lands on the host and place it beside it, e.g. `/app/data/secure-lectures/skills`) and mounted read-only; check the deploy path filter covers the change and a run starts for HEAD; repeat 5.3's end-to-end against htl.dev
- [x] 5.5 Run the affected checks during the work, the full `npm test` once at the end
