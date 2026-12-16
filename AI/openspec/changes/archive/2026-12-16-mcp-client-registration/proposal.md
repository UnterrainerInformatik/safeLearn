## Why

A teacher who connects an LLM tool to an instance is asked for an OAuth client id. On 2026-12-16 a colleague stopped at that field in the Claude app. The id (`safelearn-mcp`) is the same for everyone and no secret; a tool asks for it only because neither safeLearn nor the realm hands it out. Keycloak's own registration is closed on purpose: it would create a client per tool.

## What Changes

- **The instance answers a tool's registration with the client id it already has.** A new open route `POST /mcp-oauth/register` returns `MCP_CLIENT_ID` as a public client. Nothing is created and nothing is stored, in safeLearn or in Keycloak.
- **The instance publishes the authorization server metadata that names this route.** The protected resource metadata names the instance as authorization server. The instance's metadata points sign-in, token and revocation at the realm, unchanged.
- **The Claude app needs the URL only.** `Add custom connector`, `https://htl.dev/mcp`, sign in. The same holds for every tool that supports dynamic registration and whose callback the realm's client allows.
- **`/ai` and the docs** drop the client id from the steps that no longer need it, and keep it as the fallback.
- Tools already connected with the client id keep working.

Not changed: who may use the endpoint, the token checks, the callback addresses the realm accepts, the realm's own registration policy.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-endpoint`: the discovery names the instance as authorization server; new requirement on registration; `/ai` names the steps without a client id.

## Impact

- `middlewares/mcp/index.js` (metadata, registration route), `config.js`, `ai-page.js`.
- `keycloak/safelearn-mcp-client.json` and the client in every realm with MCP (demo realm, `unterrainer`): one attribute, see design D3. **Changed by Gerald**, or by the bot account with temporary rights.
- `docs-mcp.md`, `docs-keycloak.md`, `test/mcp-endpoint.test.js`, `test/mcp-instance.test.js`.
- No new environment variable, no database change.
