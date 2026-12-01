# MCP Endpoint

An instance can serve a [Model Context Protocol](https://modelcontextprotocol.io) server at `/mcp` (Streamable
HTTP). A teacher tells an LLM tool such as Claude Code "verbinde Dich mit https://htl.dev", signs in in the browser
with the instance's usual login, and from then on the tool works against that instance with exactly that teacher's
rights: it reads the course material the teacher may see, imports questions into the pool, creates tests and runs
sittings, reads results and the gradebook, and gets the safeLearn skills that match the server's version.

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
    S-->>C: resource .../mcp, authorization_servers [realm]
    C->>K: discovery, then open the authorization URL (client safelearn-mcp, PKCE, loopback port 33418)
    B->>K: the instance's usual login
    K-->>C: code -> access token + offline refresh token (audience safelearn-mcp)
    C->>S: POST /mcp initialize (Bearer access token)
    S->>K: introspection (as the confidential client safeLearn), cached up to 60 s
    S-->>C: capabilities, instructions
    C->>S: tools/list, tools/call, prompts/list ...
```

- **Discovery.** `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp` serve the
  same protected resource metadata (RFC 9728): `resource` is `MCP_RESOURCE_URL`, the only authorization server is the
  instance's realm. Keycloak ignores the RFC 8707 `resource` parameter clients send; the token names the MCP client
  through the client's audience mapper instead, which is what the endpoint checks.
- **No dynamic client registration.** Every client uses the pre-registered public client; its id travels in the
  `claude mcp add` line `/ai` spells out. Keycloak matches the loopback port literally, so Claude Code is told to
  use port 33418.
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
| `get_question_format`, `list_categories` | no | `GET /exam/pool/import/format`, `GET /exam/api/pool/categories` |
| `check_questions` | no | `POST /exam/api/pool/imports/check` |
| `import_questions` | yes | `POST /exam/api/pool/imports` - all or nothing, marked not reviewed, recorded under the teacher |
| `list_courses`, `list_tests`, `get_test` | no | `GET /exam/api/tests`, `GET /exam/api/tests/:id` |
| `create_test` | yes | `POST /exam/api/courses/:id/tests`, `…/offline-tests` |
| `create_sitting`, `start_sitting`, `extend_sitting` | yes | `POST /exam/api/tests/:id/sittings`, `…/sittings/:id/start`, `…/extend`, `…/extend-start`, `…/extend-writing` |
| `end_sitting` | yes, destructive | `POST /exam/api/sittings/:id/end` |
| `get_sitting_state` | no | `GET /exam/api/sittings/:id/live` |
| `get_results`, `get_gradebook` | no | the test's sittings and board-solution shares, the column evaluation; `GET /exam/api/courses/:id/gradebook` |
| `list_skills`, `get_skill_bundle` | no | see below |

Every tool carries `readOnlyHint` and `destructiveHint`. A call the route would answer with `400`, `403`, `404`,
`409` or `422` comes back as a tool result with `isError: true`: the message, then one `field: message` (or
`line N: message`) line per problem. Nothing has changed and the session stays usable.

**The corpus is never written by the server.** There is no tool for it. The client writes new or corrected files
into the teacher's local copy - for secureLectures the local copy of the Nextcloud share - and the instance picks
them up through the sync as always.

## Skills

The instance is the source of the Claude skills that target it.

- **Core skills** live in the repository's `skills/` (moved from `htl-claude`) and ship with the image, so a skill
  always matches the server it describes: `generate-presentation`, `generate-exercise`, `generate-test`,
  `generate-shorttest`, `generate-homework`, `generate-handout`, `generate-online-test-questions`,
  `translate-material`.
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
without the origin file, and offer - not force - new ones.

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

- **Claude Code:** `claude mcp add --transport http --scope user <name> https://htl.dev/mcp --client-id safelearn-mcp --callback-port 33418`,
  then `/mcp` → the server → `Authenticate`.
- **VS Code (Copilot):** add an `http` server with the URL; when asked for a client id, `safelearn-mcp`, no secret.
- **Claude app:** `Settings` → `Connectors` → `Add custom connector`, the URL, and under `Advanced settings` the
  client id `safelearn-mcp` without a secret.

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

- `test/mcp-endpoint.test.js` - the switch, metadata, gate, cache, roles, teachers only, the protocol, prompts and
  resources, `/ai`.
- `test/mcp-tools.test.js` - the error shape, the corpus tools, the exam tools against a fresh database, annotations.
- `test/mcp-skills.test.js` - the core skills' layout, the loader's rules, versions, bundles.
- `test/mcp-instance.test.js` - a running instance with `MCP=on`: redirect and pointer at `/`, the open documents,
  a session cookie and a foreign token refused, `skills/` never rendered.
- `test/deployment-config.test.js` - the three values and the read-only skills mount reach the container.
