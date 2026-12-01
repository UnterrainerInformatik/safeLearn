## ADDED Requirements

### Requirement: The MCP surface is part of the deployment's checked HTTP surface

When the deployment switches MCP on, exactly these paths SHALL be reachable without a browser session: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp`, `/ai`, and `/mcp` (which answers only to a valid bearer token). None of them SHALL reveal secrets, the corpus, or skill content to a caller without a valid token. A browser session cookie alone SHALL NOT authorize `/mcp`.

#### Scenario: A session cookie on /mcp

- **WHEN** a request to `/mcp` carries a valid browser session but no bearer token
- **THEN** it receives the `401` challenge and nothing runs

#### Scenario: The open documents

- **WHEN** the metadata and `/ai` are fetched without sign-in
- **THEN** they contain the endpoint URL, the realm and the public client id, and no secret

### Requirement: The deployment configures the MCP endpoint by environment

The deployment SHALL state `MCP` (`on` or off), the public client id the endpoint accepts (`MCP_CLIENT_ID`) and the endpoint's public URL (`MCP_RESOURCE_URL`). With `MCP=on` and either of the other two missing, the endpoint SHALL stay off and the start-up log SHALL name the missing value. An instance with instance-specific skills SHALL mount their folder read-only; the application SHALL never write into it.

#### Scenario: Missing client id

- **WHEN** an instance starts with `MCP=on` and no `MCP_CLIENT_ID`
- **THEN** `/mcp` is not served and the log names `MCP_CLIENT_ID`

#### Scenario: secureLectures

- **WHEN** secureLectures is deployed
- **THEN** its compose file states the three values and mounts its skills folder read-only
