## MODIFIED Requirements

### Requirement: The MCP surface is part of the deployment's checked HTTP surface

When the deployment switches MCP on, exactly these paths SHALL be reachable without a browser session: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp`, `/ai`, `/mcp` (which answers only to a valid bearer token), and `POST /exam/api/photo-imports/<token>` (which answers only to a token handed out by `begin_photo_import`, unused and not expired, and otherwise as a path with nothing behind it). None of them SHALL reveal secrets, the corpus, or skill content to a caller without a valid token. A browser session cookie alone SHALL NOT authorize `/mcp`. The photo upload SHALL answer only with counts, never with names or image data.

#### Scenario: A session cookie on /mcp

- **WHEN** a request to `/mcp` carries a valid browser session but no bearer token
- **THEN** it receives the `401` challenge and nothing runs

#### Scenario: The open documents

- **WHEN** the metadata and `/ai` are fetched without sign-in
- **THEN** they contain the endpoint URL, the realm and the public client id, and no secret

#### Scenario: A guessed upload token

- **WHEN** a file is posted to `/exam/api/photo-imports/<token>` with a token no import holds
- **THEN** it is answered as not found and nothing is held
