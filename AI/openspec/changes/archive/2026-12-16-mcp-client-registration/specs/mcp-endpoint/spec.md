## ADDED Requirements

### Requirement: A tool gets the client id without the user typing it

The instance SHALL publish, without sign-in, authorization server metadata that names a registration endpoint of its own and, for sign-in and tokens, the endpoints of its Keycloak realm. The registration endpoint SHALL answer a well-formed registration with the instance's configured public client id and without a secret. It SHALL create no client and store nothing. A malformed registration SHALL be refused with `400`. Which callback addresses are accepted SHALL remain the decision of the realm's client. Where the MCP endpoint is off, these addresses SHALL be answered as any other path the instance does not serve.

#### Scenario: The Claude app

- **WHEN** a teacher adds a custom connector with the endpoint's URL and nothing else
- **THEN** the app opens the instance's usual login, and after it the connector shows the teacher's tools

#### Scenario: Two tools register

- **WHEN** two tools register one after the other
- **THEN** both receive the same client id, and the realm holds no new client

#### Scenario: A callback the realm does not list

- **WHEN** a tool registers with a callback the realm's client does not allow and then starts the sign-in
- **THEN** Keycloak refuses the sign-in, and no code is sent to that address

#### Scenario: Without an identity

- **WHEN** a registered tool calls `/mcp` without a token
- **THEN** it is answered with `401`, as before

### Requirement: A tool set up with the client id keeps working

A tool that was connected with the client id entered by hand SHALL keep working after the instance offers registration, at most after one new sign-in. `/ai` SHALL keep naming the client id for tools that do not register themselves.

#### Scenario: Connected before

- **WHEN** Claude Code was added with `--client-id` and signed in before the change is deployed
- **THEN** its next call succeeds, or asks once for a sign-in and succeeds after it

## MODIFIED Requirements

### Requirement: A call without a valid token is challenged toward the instance's login

A request to `/mcp` without a bearer token, or with one that is not currently valid, SHALL be answered with `401` and a `WWW-Authenticate: Bearer` header whose `resource_metadata` names the instance's protected resource metadata. That document SHALL be served without sign-in at `/.well-known/oauth-protected-resource/mcp` and at `/.well-known/oauth-protected-resource`, and SHALL name the endpoint's public URL as `resource` and the instance itself as its only authorization server, whose metadata leads sign-in and tokens to the instance's Keycloak realm.

#### Scenario: First contact from Claude Code

- **WHEN** an MCP client posts `initialize` to `/mcp` without a token
- **THEN** it receives `401` with the metadata URL, reads the metadata, finds the instance as authorization server, and from its metadata the realm's sign-in

#### Scenario: An expired token

- **WHEN** a client calls with an access token that has expired
- **THEN** it receives `401` with the same challenge and no tool runs
