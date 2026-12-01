## Why

Teachers already let Claude write safeLearn material, but only stand-alone: the skills live in a separate repo (`htl-claude`), copies of the format rules drift from what the server accepts, and everything that lives in the server (question pool, tests, sittings, results) is out of reach, because the model can only produce files a teacher then uploads or clicks through. An MCP endpoint on the instance itself closes that gap: a teacher tells Claude Code "verbinde Dich mit https://htl.dev", signs in in the browser as on the web page, and Claude works against that instance with that teacher's rights. The same instance also hands out the skills, so they always match the server they talk to.

The pattern has just been proven on `kanban.elite-zettl.at` (Streamable HTTP at `/mcp`, protected resource metadata pointing at Keycloak, a pre-registered public client with a fixed loopback port, an open `/ai` page an LLM reads to set itself up); this change brings it to safeLearn.

## What Changes

- **MCP endpoint `/mcp`** (Streamable HTTP), switched on per instance (`MCP=on`), only with `AUTH=keycloak`. Unauthenticated calls get `401` with a `WWW-Authenticate` pointing at `/.well-known/oauth-protected-resource/mcp`, which names the instance's Keycloak realm as authorization server. Claude Code (and VS Code, the Claude app) then open the browser for the ordinary Keycloak login; no password ever reaches the client or the MCP layer.
- **Bearer identity for MCP**: each call's token is introspected (as the directory search already does), must be issued for the MCP client's audience, and resolves to the same roles a browser session of that person would have. The foundation admits only sessions acting as a teacher (or admin); students get a refusal.
- **Self-setup page `/ai`** (open, plain text/Markdown) and a pointer to it from the unauthenticated start of the instance, so "verbinde Dich mit https://htl.dev" or "Lies htl.dev/ai und verbinde Dich" is enough: the page gives the exact `claude mcp add …` line (URL, client id, callback port) and the sign-in step.
- **A first set of tools** over the existing services (no new business logic, the same checks as the browser routes):
  - corpus, read-only: list, read and search the Markdown files the teacher may see; **the server never writes the `md/` corpus** - Claude writes presentations locally into the teacher's Nextcloud-synced folder, as today;
  - question pool: fetch the import format, check and import a question file, list categories;
  - tests: list courses and tests, create a test, create/start/end/extend a sitting, read its live state, read results and the gradebook.
- **Skill distribution** from the instance:
  - **core skills** (`generate-presentation`, `generate-online-test-questions`, `generate-test`, `generate-shorttest`, `generate-exercise`, `generate-handout`, `translate-material`, …: everything that targets safeLearn itself) move from `htl-claude` into the safeLearn repo and ship with the image, so a skill always matches the server version;
  - **instance extensions** (secureLectures: `check-da-aba` (ABA portal), `grade-da`, `grade-tests`, `download-classroom`: school-specific inputs and portals) live in a Nextcloud folder of their own beside the instance's corpus share, mounted read-only for the server;
  - both are served as MCP prompts (always current, nothing to install) and as a versioned bundle a client installs locally; the server instructions tell the client to compare versions on connect and update stale copies.
- `htl-claude` keeps the teachers' project folders and stand-alone use, but takes its safeLearn skills from the instance instead of holding its own copies (follow-up in that repo, not part of this change's code).

## Capabilities

### New Capabilities
- `mcp-endpoint`: the `/mcp` transport, its switch, OAuth discovery (protected resource metadata, `401` challenge), bearer verification and audience, role resolution for MCP calls, the teacher-only gate, the server instructions and the `/ai` self-setup page.
- `mcp-tools`: the tools of the foundation (corpus read/search, question import, tests and sittings, results), their arguments, results and error shape, and the rule that every tool goes through the same checks as its browser route.
- `skill-distribution`: where core skills and instance extensions live, how they are served (prompts, bundle, manifest with versions) and how a client keeps its local copies current.

### Modified Capabilities
- `deployment-surface`: new open routes (`/.well-known/oauth-protected-resource…`, `/ai`), the bearer-gated `/mcp`, the `MCP` switch and its client/resource settings, and the read-only skills mount of an instance.

## Impact

- **Code**: new `middlewares/mcp/` (transport, auth, tools, skills), registration in `app.js` ahead of `checkAuthenticated` like the directory search; reuse of `verifyCallerIdentity`/`deriveRoles` (`middlewares/directory-service.js`, `keycloak-middleware.js`), the corpus maps in `obsidian.js`, and the exam module's services (question import, tests, sittings, gradebook) through their existing functions.
- **Dependencies**: `@modelcontextprotocol/sdk` (Streamable HTTP server).
- **Keycloak** (per realm, data, no code): a public client `safelearn-mcp` with PKCE, `offline_access` as default scope (a connection lasts months), redirect URIs `http://localhost:33418/*`, `http://127.0.0.1:33418/*`, the Claude app callbacks, and an audience mapper; in `unterrainer` (secureLectures, htl.dev) and the demo realm (safeLearn).
- **Deployment**: new env values (`MCP`, `MCP_CLIENT_ID`, `MCP_RESOURCE_URL`), a read-only skills mount in secureLectures' `docker-compose.yml`; the secureLectures deploy path filter must cover the change.
- **Content**: a new `skills/` tree in the safeLearn repo; a new Nextcloud folder `secureLectures-skills` beside the `secureLectures` share (which is the corpus itself) holds secureLectures' extensions.
- **Tests**: unit tests for the gate and the tools; a browser-free end-to-end check of discovery, `401`, and a tool call with a demo-account token.
- **Not in scope**: writing the `md/` corpus from the server; student-facing tools; dynamic client registration; follow-up tools (question editor, seating, photos, grading DA/tests) - each a later change.
