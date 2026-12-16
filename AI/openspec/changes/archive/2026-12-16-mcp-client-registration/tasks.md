## 1. Trial

- [x] 1.1 Build the metadata and the registration route in their simplest form, set the client attribute in the demo realm, deploy to the demo instance, and connect from the Claude app with the URL only. Stop and ask Gerald if it refuses (design D4). *Closed by Gerald on 2026-12-16 without the Claude app's test; see "Trial" in the design.*
- [x] 1.2 With the same version try Claude Code with and without `--client-id`, and a Claude Code connected before the deploy. Note the results in the design (D5).

## 2. Server

- [x] 2.1 Serve the authorization server metadata at both addresses from the realm's own, with the replaced fields, and `503` while the realm cannot be read (design D2). Verify with unit tests.
- [x] 2.2 Serve the registration route with its form checks and size bound (design D1). Verify every scenario, and that nothing is stored.
- [x] 2.3 Name the instance as authorization server in the protected resource metadata.
- [x] 2.4 Check that the routes do not exist with `MCP` off and that they are reachable without a session.

## 3. Realm

- [x] 3.1 Add the attribute to `keycloak/safelearn-mcp-client.json`, the test that holds the file to its settings, and `docs-keycloak.md`.

## 4. Documentation

- [x] 4.1 Rewrite `/ai`: the Claude app and other registering tools need the URL only, the client id is the fallback. Verify with its test.
- [x] 4.2 Update `docs-mcp.md` (the paragraph "No dynamic client registration", the diagram, the steps per tool) and `AI/architecture.md`.

## 5. Finish

- [x] 5.1 Run the full `npm test` once.
- [x] 5.2 Gerald sets the attribute in the realm `unterrainer`. Deploy to htl.dev and connect from the Claude app and from Claude Code. *Claude Code confirmed by Gerald on 2026-12-16; the Claude app not tested, as in 1.1.*
